import { createHash, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { redactUrl } from '../utils/redact-url.util';

const MIN_PROD_ADMIN_TOKEN_LENGTH = 32;

/**
 * Protects the internal `/v1/admin/*` surface with a single shared token
 * (`OAM_ADMIN_TOKEN`), sent as `Authorization: Bearer <token>`.
 *
 * Without a configured token (or with a weak token in production) the admin
 * surface stays closed, never open.
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  private readonly logger = new Logger(AdminTokenGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.OAM_ADMIN_TOKEN?.trim();
    if (!expected) {
      throw new ServiceUnavailableException(
        'The admin API is disabled: set OAM_ADMIN_TOKEN to enable it.',
      );
    }

    const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
    if (isProd && expected.length < MIN_PROD_ADMIN_TOKEN_LENGTH) {
      this.logger.error(
        `Refusing admin access: OAM_ADMIN_TOKEN must be at least ${MIN_PROD_ADMIN_TOKEN_LENGTH} characters in production.`,
      );
      throw new ServiceUnavailableException(
        `The admin API is disabled: OAM_ADMIN_TOKEN must be at least ${MIN_PROD_ADMIN_TOKEN_LENGTH} characters in production.`,
      );
    }

    const req = context
      .switchToHttp()
      .getRequest<Request & { requestId?: string }>();
    const auditTarget = `${req.method} ${redactUrl(req.originalUrl || req.url)}`;
    const actorIp = req.ip ?? 'unknown';
    const requestId = req.requestId ?? 'unknown';

    if (!hasAdminToken(req)) {
      this.logger.warn(
        `[${requestId}] Admin auth failed from ${actorIp} on ${auditTarget}`,
      );
      throw new UnauthorizedException('Invalid or missing admin token.');
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      this.logger.log(
        `[${requestId}] Admin audit: ${actorIp} -> ${auditTarget}`,
      );
    }
    return true;
  }
}

/** Whether the request carries the configured `OAM_ADMIN_TOKEN`. */
export function hasAdminToken(req: Pick<Request, 'headers'>): boolean {
  const expected = process.env.OAM_ADMIN_TOKEN?.trim();
  const header = req.headers.authorization;
  const presented = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  return !!expected && !!presented && sameSecret(presented, expected);
}

function sameSecret(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a).digest();
  const digestB = createHash('sha256').update(b).digest();
  return timingSafeEqual(digestA, digestB);
}
