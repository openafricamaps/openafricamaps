import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { RateLimitService } from '../rate-limit.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { PublicRequest } from './public-request.types';
import { clientIp, extractApiKey } from './api-key-extract';
import { PUBLIC_ASSET_KEY } from '../decorators/public-asset.decorator';

export type { PublicApiContext, PublicRequest } from './public-request.types';

const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;

/**
 * Access control for the public API, configured entirely from the environment.
 *
 * - `OAM_API_KEYS` empty or unset: open mode. Anyone can call the API; the
 *   rate limit applies per client IP.
 * - `OAM_API_KEYS=k1,k2`: a valid key is required (except on endpoints marked
 *   `@PublicAsset()`, such as fonts and sprites); the rate limit applies per
 *   key.
 *
 * `OAM_RATE_LIMIT_PER_MINUTE` sets the limit (default 600, 0 disables it).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly keyDigests: Buffer[];
  private readonly limitPerMinute: number;

  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly reflector: Reflector,
  ) {
    this.keyDigests = parseKeys(process.env.OAM_API_KEYS).map(digest);
    this.limitPerMinute = parseLimit(process.env.OAM_RATE_LIMIT_PER_MINUTE);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PublicRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const isPublicAsset =
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ASSET_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;

    const presented = extractApiKey(req);
    const keyRequired = this.keyDigests.length > 0 && !isPublicAsset;

    if (keyRequired && !presented) {
      throw PublicApiError.unauthorized(
        PublicErrorCode.MISSING_API_KEY,
        'Missing API key. Send "Authorization: Bearer <key>".',
      );
    }
    if (keyRequired && presented && !this.isKnownKey(presented)) {
      throw PublicApiError.unauthorized(
        PublicErrorCode.INVALID_API_KEY,
        'Invalid API key.',
      );
    }

    const keyAccepted = presented !== null && this.isKnownKey(presented);
    const callerId = keyAccepted
      ? `key:${digest(presented).toString('hex').slice(0, 8)}`
      : `ip:${clientIp(req)}`;

    await this.enforceRateLimit(res, callerId);

    req.apiContext = {
      requestId: req.requestId ?? 'unknown',
      callerId,
      presentedKey: keyAccepted ? presented : null,
    };
    return true;
  }

  private isKnownKey(presented: string): boolean {
    const candidate = digest(presented);
    // Compare every digest without short-circuiting, so response time does
    // not reveal which configured key a guess came close to.
    let match = false;
    for (const known of this.keyDigests) {
      if (timingSafeEqual(candidate, known)) match = true;
    }
    return match;
  }

  private async enforceRateLimit(
    res: Response,
    callerId: string,
  ): Promise<void> {
    if (this.limitPerMinute === 0) return;
    const result = await this.rateLimit.consume(callerId, this.limitPerMinute);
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

export function parseKeys(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key !== '');
}

function parseLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_RATE_LIMIT_PER_MINUTE;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `OAM_RATE_LIMIT_PER_MINUTE must be a non-negative integer, got "${raw}".`,
    );
  }
  return value;
}
