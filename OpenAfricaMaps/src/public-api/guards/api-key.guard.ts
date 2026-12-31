import { createHash, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiKeyKind } from '@prisma/client';
import type { Response } from 'express';
import { ApiKeysService } from '../../console/api-keys.service';
import { RateLimitService } from '../rate-limit.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { PublicRequest } from './public-request.types';
import { clientIp, extractApiKeyWithSource } from './api-key-extract';
import { readEnvApiKeys } from './env-api-keys';
import {
  ENDPOINT_SCOPE_KEY,
  type ApiKeyScope,
} from '../decorators/endpoint-scope.decorator';
import { RATE_LIMIT_COST_KEY } from '../decorators/rate-limit-cost.decorator';
import { parseRateLimit } from '../../settings/rate-limit-setting';
import { setting } from '../../settings/runtime-settings';

export type { PublicApiContext, PublicRequest } from './public-request.types';

const BROWSER_QUERY_KEY_SCOPES: ReadonlySet<ApiKeyScope> = new Set([
  'tiles',
  'styles',
  'offline',
]);

interface ConfiguredKey {
  readonly dbKeyId?: string;
  /** Absent for the keys of `OAM_API_KEYS`, which are all secret. */
  readonly kind?: ApiKeyKind;
  readonly secretDigest: Buffer;
  /** `null` means unrestricted (all scopes allowed). */
  readonly scopes: ReadonlySet<ApiKeyScope> | null;
  readonly allowedOrigins: readonly string[];
  readonly rpm: number | null;
  readonly dailyQuota?: number | null;
  readonly todayUnits?: number;
}

/**
 * Access control for the public API:
 *
 * - `OAM_API_KEYS`: secret keys with full access, read once at startup.
 * - `ApiKeysService` (PostgreSQL `api_keys`): keys created with the admin API
 *   (`/v1/admin/console/keys`), which can be limited to scopes, sites or quotas.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly envKeys: readonly ConfiguredKey[];

  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly reflector: Reflector,
    @Optional() private readonly dbKeys?: ApiKeysService,
  ) {
    // Refuse to start with a limit that cannot be read.
    parseRateLimit(process.env.OAM_RATE_LIMIT_PER_MINUTE);
    this.envKeys = readEnvApiKeys(process.env).map((key) => ({
      secretDigest: digest(key),
      scopes: null,
      allowedOrigins: [],
      rpm: null,
    }));
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PublicRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const requiredScope = this.reflector.getAllAndOverride<ApiKeyScope>(
      ENDPOINT_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const rateLimitCost =
      this.reflector.getAllAndOverride<number>(RATE_LIMIT_COST_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 1;

    const extracted = extractApiKeyWithSource(req);
    const presented = extracted?.key ?? null;
    const dbLoaded = this.dbKeys ? await this.dbKeys.getActiveKeys() : [];
    const keys: ConfiguredKey[] = [...this.envKeys, ...dbLoaded];

    const authMode = process.env.OAM_AUTH_MODE?.trim().toLowerCase();
    const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
    if (keys.length === 0 && isProd && authMode !== 'open') {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'API authentication is required in production: configure API keys or explicitly set OAM_AUTH_MODE=open.',
      );
    }

    const keyRequired = keys.length > 0;

    if (keyRequired && !presented) {
      throw PublicApiError.unauthorized(
        PublicErrorCode.MISSING_API_KEY,
        'Missing API key. Send "Authorization: Bearer <key>".',
      );
    }

    if (
      keyRequired &&
      extracted?.source === 'query' &&
      (!requiredScope || !BROWSER_QUERY_KEY_SCOPES.has(requiredScope))
    ) {
      throw PublicApiError.forbidden(
        PublicErrorCode.FORBIDDEN,
        'Query parameter "key" is only allowed for browser-loaded scopes (tiles, styles, offline); send "Authorization: Bearer <key>".',
      );
    }

    const matchedKey = presented ? this.findKey(presented, keys) : null;
    if (keyRequired && presented && !matchedKey) {
      throw PublicApiError.unauthorized(
        PublicErrorCode.INVALID_API_KEY,
        'Invalid API key.',
      );
    }

    if (matchedKey) {
      if (
        requiredScope &&
        matchedKey.scopes !== null &&
        !matchedKey.scopes.has(requiredScope)
      ) {
        throw PublicApiError.forbidden(
          PublicErrorCode.FORBIDDEN,
          `API key is missing required scope "${requiredScope}".`,
        );
      }
      if (matchedKey.allowedOrigins.length > 0) {
        const originHost = extractOriginHost(req);
        if (
          !originHost ||
          !matchesAnyOrigin(originHost, matchedKey.allowedOrigins)
        ) {
          throw PublicApiError.forbidden(
            PublicErrorCode.FORBIDDEN,
            'Request origin is not authorized for this API key.',
          );
        }
      }
      if (matchedKey.dailyQuota != null) {
        const ttl = secondsUntilUtcMidnight();
        const withinQuota =
          matchedKey.dbKeyId && this.dbKeys?.consumeDailyQuota
            ? await this.dbKeys.consumeDailyQuota(
                matchedKey.dbKeyId,
                matchedKey.dailyQuota,
                rateLimitCost,
                matchedKey.todayUnits ?? 0,
                ttl,
              )
            : (matchedKey.todayUnits ?? 0) < matchedKey.dailyQuota;
        if (!withinQuota) {
          throw PublicApiError.tooManyRequests(
            PublicErrorCode.RATE_LIMIT_EXCEEDED,
            `Daily quota exceeded (${matchedKey.dailyQuota} units/day).`,
            ttl,
          );
        }
      }
    }

    const keyAccepted = presented !== null && matchedKey !== null;
    const callerId = keyAccepted
      ? `key:${digest(presented).toString('hex').slice(0, 8)}`
      : `ip:${clientIp(req)}`;

    const effectiveLimit =
      matchedKey?.rpm ?? parseRateLimit(setting('OAM_RATE_LIMIT_PER_MINUTE'));
    await this.enforceRateLimit(res, callerId, effectiveLimit, rateLimitCost);

    if (matchedKey?.dbKeyId && this.dbKeys) {
      this.dbKeys.recordUsageAsync(
        matchedKey.dbKeyId,
        rateLimitCost,
        false,
        requiredScope ?? 'other',
      );
    }

    req.apiContext = {
      requestId: req.requestId ?? 'unknown',
      callerId,
      presentedKey: keyAccepted ? presented : null,
      addressKey:
        keyAccepted &&
        (matchedKey.kind === ApiKeyKind.PUBLIC || extracted?.source === 'query')
          ? presented
          : null,
    };
    return true;
  }

  private findKey(
    presented: string,
    keys: ConfiguredKey[],
  ): ConfiguredKey | null {
    const candidate = digest(presented);
    let match: ConfiguredKey | null = null;
    // Compare all configured digests without short-circuiting.
    for (const known of keys) {
      if (timingSafeEqual(candidate, known.secretDigest)) match = known;
    }
    return match;
  }

  private async enforceRateLimit(
    res: Response,
    callerId: string,
    limit: number,
    cost: number,
  ): Promise<void> {
    if (limit === 0) return;
    const result = await this.rateLimit.consume(callerId, limit, cost);
    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(result.resetAt));
    if (!result.allowed) {
      throw PublicApiError.tooManyRequests(
        PublicErrorCode.RATE_LIMIT_EXCEEDED,
        `Rate limit exceeded (${result.limit} requests per minute). Retry in ${result.retryAfterSeconds} s.`,
        result.retryAfterSeconds,
      );
    }
  }
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function extractOriginHost(req: PublicRequest): string | null {
  const header =
    (typeof req.headers.origin === 'string' ? req.headers.origin : undefined) ??
    (typeof req.headers.referer === 'string' ? req.headers.referer : undefined);
  if (!header) return null;
  try {
    return new URL(header).hostname.toLowerCase();
  } catch {
    return header.trim().toLowerCase().split(':')[0] || null;
  }
}

function matchesAnyOrigin(host: string, patterns: readonly string[]): boolean {
  for (const pattern of patterns) {
    if (pattern.startsWith('*.')) {
      const domain = pattern.slice(2);
      if (host === domain || host.endsWith(`.${domain}`)) return true;
    } else if (host === pattern) {
      return true;
    }
  }
  return false;
}

function secondsUntilUtcMidnight(): number {
  const now = new Date();
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}
