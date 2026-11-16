import { createHash, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

/**
 * Protects the internal `/v1/admin/*` surface with a single shared token
 * (`OAM_ADMIN_TOKEN`), sent as `Authorization: Bearer <token>`.
 *
 * Without a configured token the admin surface is closed, never open: an
 * installation that forgot the variable must not expose its import controls.
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.OAM_ADMIN_TOKEN?.trim();
    if (!expected) {
      throw new ServiceUnavailableException(
        'The admin API is disabled: set OAM_ADMIN_TOKEN to enable it.',
      );
    }

    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    const presented = header?.startsWith('Bearer ')
      ? header.slice(7).trim()
      : '';
    if (!presented || !sameSecret(presented, expected)) {
      throw new UnauthorizedException('Invalid or missing admin token.');
    }
    return true;
  }
}

function sameSecret(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a).digest();
  const digestB = createHash('sha256').update(b).digest();
  return timingSafeEqual(digestA, digestB);
}
