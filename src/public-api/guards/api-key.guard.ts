import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { ApiKeysService } from '../../console/api-keys.service';
import { RateLimitService } from '../rate-limit.service';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import type { PublicRequest } from './public-request.types';
import { clientIp, extractApiKeyWithSource } from './api-key-extract';
import { PUBLIC_ASSET_KEY } from '../decorators/public-asset.decorator';
import {
  ENDPOINT_SCOPE_KEY,
  type ApiKeyScope,
} from '../decorators/endpoint-scope.decorator';
import { RATE_LIMIT_COST_KEY } from '../decorators/rate-limit-cost.decorator';

export type { PublicApiContext, PublicRequest } from './public-request.types';

const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;
const FILE_RELOAD_INTERVAL_MS = 15_000;
const DEFAULT_PUBLIC_SCOPES: readonly ApiKeyScope[] = [
  'tiles',
  'styles',
  'geocode',
  'places',
];
const BROWSER_QUERY_KEY_SCOPES: ReadonlySet<ApiKeyScope> = new Set([
  'tiles',
  'styles',
  'offline',
]);
const VALID_SCOPES = new Set<ApiKeyScope>([
  'tiles',
  'styles',
  'geocode',
  'places',
  'routing',
  'offline',
]);

interface ConfiguredKey {
  readonly dbKeyId?: string;
  readonly secretDigest: Buffer;
  /** `null` means unrestricted (all scopes allowed). */
  readonly scopes: ReadonlySet<ApiKeyScope> | null;
  readonly allowedOrigins: readonly string[];
  readonly rpm: number | null;
  readonly dailyQuota?: number | null;
  readonly todayUnits?: number;
}

interface KeyFileEntry {
  key: string;
  scopes?: string[];
  origins?: string[];
  rpm?: number;
  public?: boolean;
}

/**
 * Access control for the public API:
 *
 * - `OAM_API_KEYS`: comma/semicolon-separated keys (full access unless inline
 *   modifiers `secret|scopes=tiles,styles|origins=app.example.com|rpm=1200` are set).
 * - `OAM_PUBLIC_KEYS`: browser/mobile keys defaulting to scopes
 *   `tiles,styles,geocode,places` and optional `OAM_KEY_ALLOWED_ORIGINS`.
 * - `OAM_API_KEYS_FILE`: optional JSON key manifest hot-reloaded on mtime change.
 * - `ApiKeysService` (PostgreSQL `api_keys`): dynamic keys managed via the Admin API (`/v1/admin/console/keys`).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(ApiKeyGuard.name);
  private readonly limitPerMinute: number;
  private cachedEnvSignature = '';
  private cachedKeys: ConfiguredKey[] = [];
  private cachedFilePath: string | null = null;
  private cachedFileMtimeMs = -1;
  private fileCheckedAtMs = 0;
  private lastValidFileKeys: ConfiguredKey[] = [];
  private fileLoadFailed = false;

  constructor(
    private readonly rateLimit: RateLimitService,
    private readonly reflector: Reflector,
    @Optional() private readonly dbKeys?: ApiKeysService,
  ) {
    this.limitPerMinute = parseLimit(process.env.OAM_RATE_LIMIT_PER_MINUTE);
    this.reloadKeysIfNeeded();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    this.reloadKeysIfNeeded();

    const req = context.switchToHttp().getRequest<PublicRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const isPublicAsset =
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ASSET_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    const requiredScope = this.reflector.getAllAndOverride<ApiKeyScope>(
      ENDPOINT_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const rateLimitCost =
      this.reflector.getAllAndOverride<number>(RATE_LIMIT_COST_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 1;

    if (this.fileLoadFailed && !isPublicAsset) {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'API key file store is temporarily unavailable.',
      );
    }

    const extracted = extractApiKeyWithSource(req);
    const presented = extracted?.key ?? null;
    const dbLoaded = this.dbKeys ? await this.dbKeys.getActiveKeys() : [];
    const keys: ConfiguredKey[] =
      dbLoaded.length > 0 ? [...this.cachedKeys, ...dbLoaded] : this.cachedKeys;

    const authMode = process.env.OAM_AUTH_MODE?.trim().toLowerCase();
    const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
    if (!isPublicAsset && keys.length === 0 && isProd && authMode !== 'open') {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'API authentication is required in production: configure API keys or explicitly set OAM_AUTH_MODE=open.',
      );
    }

    const keyRequired = keys.length > 0 && !isPublicAsset;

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

    if (matchedKey && !isPublicAsset) {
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

    const effectiveLimit = matchedKey?.rpm ?? this.limitPerMinute;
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

  private reloadKeysIfNeeded(): void {
    const apiKeysRaw = process.env.OAM_API_KEYS ?? '';
    const publicKeysRaw = process.env.OAM_PUBLIC_KEYS ?? '';
    const defaultOriginsRaw = process.env.OAM_KEY_ALLOWED_ORIGINS ?? '';
    const filePath = process.env.OAM_API_KEYS_FILE?.trim() || null;

    const envSignature = `${apiKeysRaw}\0${publicKeysRaw}\0${defaultOriginsRaw}\0${filePath ?? ''}`;
    let fileChanged = filePath !== this.cachedFilePath;

    if (filePath) {
      const now = Date.now();
      if (
        fileChanged ||
        now - this.fileCheckedAtMs >= FILE_RELOAD_INTERVAL_MS
      ) {
        this.fileCheckedAtMs = now;
        try {
          const st = statSync(filePath);
          if (st.mtimeMs !== this.cachedFileMtimeMs) {
            this.cachedFileMtimeMs = st.mtimeMs;
            fileChanged = true;
          }
        } catch {
          if (this.cachedFileMtimeMs !== -1) {
            this.cachedFileMtimeMs = -1;
            fileChanged = true;
          }
        }
      }
    } else if (this.cachedFileMtimeMs !== -1) {
      this.cachedFileMtimeMs = -1;
      fileChanged = true;
    }

    if (envSignature === this.cachedEnvSignature && !fileChanged) return;

    this.cachedEnvSignature = envSignature;
    this.cachedFilePath = filePath;

    const defaultPublicOrigins = parseOriginList(defaultOriginsRaw);
    const loaded: ConfiguredKey[] = [];

    for (const spec of splitKeySpecs(apiKeysRaw)) {
      loaded.push(parseKeySpec(spec, { isPublic: false, defaultOrigins: [] }));
    }
    for (const spec of splitKeySpecs(publicKeysRaw)) {
      loaded.push(
        parseKeySpec(spec, {
          isPublic: true,
          defaultOrigins: defaultPublicOrigins,
        }),
      );
    }
    if (filePath) {
      try {
        const fileKeys = loadKeysFromFile(filePath, defaultPublicOrigins);
        this.lastValidFileKeys = fileKeys;
        this.fileLoadFailed = false;
        loaded.push(...fileKeys);
      } catch (err) {
        this.logger.error(
          `Failed to load OAM_API_KEYS_FILE (${filePath}): ${err instanceof Error ? err.message : String(err)}`,
        );
        if (this.lastValidFileKeys.length > 0) {
          // Preserve the previous valid key set rather than failing open.
          this.fileLoadFailed = false;
          loaded.push(...this.lastValidFileKeys);
        } else {
          this.fileLoadFailed = true;
        }
      }
    } else {
      this.lastValidFileKeys = [];
      this.fileLoadFailed = false;
    }

    this.cachedKeys = loaded;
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

function splitKeySpecs(raw: string): string[] {
  if (!raw.trim()) return [];
  if (raw.includes(';') || raw.includes('\n')) {
    return raw
      .split(/[;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  let activeAttr: 'scopes' | 'origins' | null = null;
  for (const part of parts) {
    if (part.includes('|')) {
      out.push(part);
      const lastSeg = part.slice(part.lastIndexOf('|') + 1);
      if (lastSeg.startsWith('scopes=')) activeAttr = 'scopes';
      else if (lastSeg.startsWith('origins=')) activeAttr = 'origins';
      else activeAttr = null;
      continue;
    }
    if (
      out.length > 0 &&
      activeAttr === 'scopes' &&
      VALID_SCOPES.has(part.toLowerCase() as ApiKeyScope)
    ) {
      out[out.length - 1] += `,${part}`;
      continue;
    }
    if (
      out.length > 0 &&
      activeAttr === 'origins' &&
      (/^(\*\.|localhost\b|https?:\/\/)/i.test(part) || part.includes('.'))
    ) {
      out[out.length - 1] += `,${part}`;
      continue;
    }
    activeAttr = null;
    out.push(part);
  }
  return out;
}

function parseKeySpec(
  rawSpec: string,
  defaults: { isPublic: boolean; defaultOrigins: readonly string[] },
): ConfiguredKey {
  const [secretPart, ...attrs] = rawSpec.split('|').map((s) => s.trim());
  let scopes: ReadonlySet<ApiKeyScope> | null = defaults.isPublic
    ? new Set(DEFAULT_PUBLIC_SCOPES)
    : null;
  let allowedOrigins: string[] = [...defaults.defaultOrigins];
  let rpm: number | null = null;

  for (const attr of attrs) {
    if (!attr) continue;
    const eqIdx = attr.indexOf('=');
    if (eqIdx < 0) continue;
    const name = attr.slice(0, eqIdx).trim().toLowerCase();
    const val = attr.slice(eqIdx + 1).trim();
    if (name === 'scopes') {
      if (val === '*' || val === '') {
        scopes = null;
      } else {
        const parsed = val
          .split(/[+,]/)
          .map((s) => s.trim().toLowerCase() as ApiKeyScope)
          .filter((s) => VALID_SCOPES.has(s));
        scopes = new Set(parsed);
      }
    } else if (name === 'origins') {
      allowedOrigins = parseOriginList(val);
    } else if (name === 'rpm') {
      const n = Number.parseInt(val, 10);
      if (Number.isInteger(n) && n >= 0) rpm = n;
    }
  }

  return {
    secretDigest: digest(secretPart),
    scopes,
    allowedOrigins,
    rpm,
  };
}

function loadKeysFromFile(
  filePath: string,
  defaultPublicOrigins: readonly string[],
): ConfiguredKey[] {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('API keys file must contain a JSON array.');
  }
  const out: ConfiguredKey[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<KeyFileEntry>;
    if (typeof entry.key !== 'string' || entry.key.trim() === '') continue;
    const isPublic = Boolean(entry.public);
    const scopes = Array.isArray(entry.scopes)
      ? new Set(
          entry.scopes
            .map((s) => String(s).trim().toLowerCase() as ApiKeyScope)
            .filter((s) => VALID_SCOPES.has(s)),
        )
      : isPublic
        ? new Set(DEFAULT_PUBLIC_SCOPES)
        : null;
    const allowedOrigins = Array.isArray(entry.origins)
      ? entry.origins
          .map((o) => normalizeOriginPattern(String(o)))
          .filter((o) => o !== '' && o !== '*')
      : isPublic
        ? [...defaultPublicOrigins]
        : [];
    const rpm =
      typeof entry.rpm === 'number' &&
      Number.isInteger(entry.rpm) &&
      entry.rpm >= 0
        ? entry.rpm
        : null;
    out.push({
      secretDigest: digest(entry.key.trim()),
      scopes,
      allowedOrigins,
      rpm,
    });
  }
  return out;
}

function parseOriginList(raw: string): string[] {
  return raw
    .split(/[,\s]+/)
    .map(normalizeOriginPattern)
    .filter((o) => o !== '' && o !== '*');
}

function normalizeOriginPattern(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      return new URL(trimmed).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  return trimmed.split(':')[0];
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

function secondsUntilUtcMidnight(): number {
  const now = new Date();
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}
