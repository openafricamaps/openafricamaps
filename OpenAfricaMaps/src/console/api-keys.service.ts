import { numberSetting } from '../settings/number-settings';
import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ApiKeyKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisAtomicService } from '../redis/redis-atomic.service';
import { RedisService } from '../redis/redis.service';
import type { ApiKeyScope } from '../public-api/decorators/endpoint-scope.decorator';
import {
  PublicApiError,
  PublicErrorCode,
} from '../public-api/public-api.errors';

const VALID_SCOPES: ReadonlySet<ApiKeyScope> = new Set([
  'tiles',
  'styles',
  'geocode',
  'places',
  'routing',
  'offline',
]);

const DB_KEYS_CACHE_MS = 15_000;
const MAX_STALE_CACHE_MS = 60_000;
const USAGE_FLUSH_INTERVAL_MS = 30_000;
const KEYS_VERSION_REDIS_KEY = 'oam:apikeys:version';

interface UsageBufferEntry {
  apiKeyId: string;
  date: string;
  requests: number;
  units: number;
  errors: number;
  routeCounts: Record<string, number>;
}

export interface ActiveDbApiKey {
  readonly dbKeyId: string;
  readonly name: string;
  readonly kind: ApiKeyKind;
  readonly secretDigest: Buffer;
  readonly scopes: ReadonlySet<ApiKeyScope> | null;
  readonly allowedOrigins: readonly string[];
  readonly rpm: number;
  readonly dailyQuota: number | null;
  readonly todayUnits: number;
  readonly expiresAt?: Date | null;
}

export interface CreateApiKeyInput {
  name: string;
  kind?: 'SECRET' | 'PUBLIC';
  scopes?: string[];
  allowedOrigins?: string[];
  rpm?: number;
  dailyQuota?: number | null;
  expiresAt?: string | Date | null;
}

export interface UpdateApiKeyInput {
  name?: string;
  scopes?: string[];
  allowedOrigins?: string[];
  rpm?: number;
  dailyQuota?: number | null;
  expiresAt?: string | Date | null;
}

/**
 * Dynamic self-hosted API key management and buffered daily usage counters.
 * Usage increments are coalesced in memory and flushed periodically so bursty
 * tile loads never hammer PostgreSQL with per-request writes.
 */
@Injectable()
export class ApiKeysService implements OnModuleDestroy {
  private readonly logger = new Logger(ApiKeysService.name);
  private cacheLoadedAt = 0;
  private cacheLoadedOnce = false;
  private cachedVersion: string | null = null;
  private cachedKeys: ActiveDbApiKey[] = [];
  private readonly usageBuffer = new Map<string, UsageBufferEntry>();
  private readonly flushTimer: ReturnType<typeof setInterval>;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly redis?: RedisService,
    @Optional() private readonly redisAtomic?: RedisAtomicService,
  ) {
    this.flushTimer = setInterval(() => {
      void this.flushUsage();
    }, USAGE_FLUSH_INTERVAL_MS);
    this.flushTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.flushTimer);
    await this.flushUsage();
  }

  invalidateCache(): void {
    this.cacheLoadedAt = 0;
    const version = String(Date.now());
    this.cachedVersion = version;
    if (this.redis) {
      this.redis.set(KEYS_VERSION_REDIS_KEY, version, 86_400).catch(() => {});
    }
  }

  async getActiveKeys(): Promise<ActiveDbApiKey[]> {
    if (!this.prisma?.apiKey) return [];

    let remoteVersion: string | null = null;
    if (this.redis) {
      remoteVersion = await this.redis
        .get<string>(KEYS_VERSION_REDIS_KEY)
        .catch(() => null);
    }
    const versionChanged =
      remoteVersion !== null && remoteVersion !== this.cachedVersion;

    if (
      this.cacheLoadedOnce &&
      !versionChanged &&
      Date.now() - this.cacheLoadedAt < DB_KEYS_CACHE_MS
    ) {
      return this.filterUnexpired(this.cachedKeys);
    }

    const today = utcDateKey();
    try {
      const rows = await this.prisma.apiKey.findMany({
        where: { revokedAt: null },
        include: {
          usageDaily: {
            where: { date: today },
            select: { units: true },
            take: 1,
          },
        },
      });
      const now = new Date();
      this.cachedKeys = rows
        .filter((row) => !row.expiresAt || row.expiresAt > now)
        .map((row) => {
          const scopes = normalizeScopes(row.scopes);
          const defaultPublic =
            row.kind === ApiKeyKind.PUBLIC && scopes.length === 0
              ? (['tiles', 'styles', 'geocode', 'places'] as ApiKeyScope[])
              : scopes;
          const buffered =
            this.usageBuffer.get(`${row.id}:${today}`)?.units ?? 0;
          return {
            dbKeyId: row.id,
            name: row.name,
            kind: row.kind,
            secretDigest: Buffer.from(row.keyHash, 'hex'),
            scopes: defaultPublic.length > 0 ? new Set(defaultPublic) : null,
            allowedOrigins: normalizeOrigins(row.allowedOrigins),
            rpm: row.rpm,
            dailyQuota: row.dailyQuota,
            todayUnits: (row.usageDaily[0]?.units ?? 0) + buffered,
            expiresAt: row.expiresAt ?? null,
          };
        });
      this.cacheLoadedAt = Date.now();
      this.cacheLoadedOnce = true;
      if (remoteVersion !== null) this.cachedVersion = remoteVersion;
      return this.cachedKeys;
    } catch (err) {
      this.logger.error(
        `Failed to load active API keys from database: ${err instanceof Error ? err.message : String(err)}`,
      );
      // Fail-closed on cold cache or stale cache beyond MAX_STALE_CACHE_MS so a
      // database outage can never downgrade the API to unauthenticated open mode
      // or honor revoked keys indefinitely.
      if (
        !this.cacheLoadedOnce ||
        Date.now() - this.cacheLoadedAt > MAX_STALE_CACHE_MS
      ) {
        throw PublicApiError.unavailable(
          PublicErrorCode.INTERNAL_ERROR,
          'Authentication store is temporarily unavailable.',
        );
      }
      return this.filterUnexpired(this.cachedKeys);
    }
  }

  /**
   * Atomically checks and increments a key's daily quota in Redis when
   * available, falling back to the in-process buffered counter.
   */
  async consumeDailyQuota(
    apiKeyId: string,
    quota: number,
    units: number,
    fallbackTodayUnits: number,
    ttlSeconds: number,
  ): Promise<boolean> {
    const delta = Math.max(1, Math.floor(units));
    if (this.redisAtomic?.incrementByWithTtl) {
      const key = `oam:quota:${apiKeyId}:${utcDateKey()}`;
      const used = await this.redisAtomic.incrementByWithTtl(
        key,
        delta,
        Math.max(60, ttlSeconds + 60),
      );
      if (used !== null) return used <= quota;
    }
    return fallbackTodayUnits + delta <= quota;
  }

  private filterUnexpired(keys: ActiveDbApiKey[]): ActiveDbApiKey[] {
    const now = Date.now();
    return keys.filter((k) => !k.expiresAt || k.expiresAt.getTime() > now);
  }

  async listKeys() {
    if (!this.prisma?.apiKey) return [];
    await this.flushUsage();
    const since = utcDateOffset(-30);
    const keys = await this.prisma.apiKey.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        usageDaily: {
          where: { date: { gte: since } },
          select: { date: true, requests: true, units: true, errors: true },
        },
      },
    });
    const today = utcDateKey();
    return keys.map((k) => {
      const monthRequests = k.usageDaily.reduce(
        (acc, r) => acc + r.requests,
        0,
      );
      const monthUnits = k.usageDaily.reduce((acc, r) => acc + r.units, 0);
      const monthErrors = k.usageDaily.reduce((acc, r) => acc + r.errors, 0);
      const todayUnits = k.usageDaily.find((r) => r.date === today)?.units ?? 0;
      return {
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        kind: k.kind,
        scopes: k.scopes,
        allowedOrigins: k.allowedOrigins,
        rpm: k.rpm,
        dailyQuota: k.dailyQuota,
        expiresAt: k.expiresAt?.toISOString() ?? null,
        revokedAt: k.revokedAt?.toISOString() ?? null,
        lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
        createdAt: k.createdAt.toISOString(),
        usage: {
          todayUnits,
          monthRequests,
          monthUnits,
          monthErrors,
        },
      };
    });
  }

  async createKey(input: CreateApiKeyInput) {
    if (!this.prisma?.apiKey) {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'Database is unavailable.',
      );
    }
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 120) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'API key "name" is required (1 to 120 characters).',
        'name',
      );
    }
    requireReadableRestrictions(input);
    const kind =
      input.kind === 'PUBLIC' ? ApiKeyKind.PUBLIC : ApiKeyKind.SECRET;
    const scopes = normalizeScopes(
      input.scopes ??
        (kind === ApiKeyKind.PUBLIC
          ? ['tiles', 'styles', 'geocode', 'places']
          : []),
    );
    const allowedOrigins = normalizeOrigins(input.allowedOrigins);
    const rpm = normalizeRpm(
      input.rpm,
      numberSetting('OAM_RATE_LIMIT_PER_MINUTE'),
    );
    const dailyQuota = normalizeDailyQuota(input.dailyQuota);
    const expiresAt = normalizeExpiresAt(input.expiresAt);

    const plaintext = generateSecretKey(kind);
    const prefix = `${plaintext.slice(0, 14)}…`;
    const keyHash = sha256Hex(plaintext);

    const created = await this.prisma.apiKey.create({
      data: {
        name,
        prefix,
        keyHash,
        kind,
        scopes,
        allowedOrigins,
        rpm,
        dailyQuota,
        ...(expiresAt !== undefined ? { expiresAt } : {}),
      },
    });
    this.invalidateCache();
    return {
      key: plaintext,
      record: {
        id: created.id,
        name: created.name,
        prefix: created.prefix,
        kind: created.kind,
        scopes: created.scopes,
        allowedOrigins: created.allowedOrigins,
        rpm: created.rpm,
        dailyQuota: created.dailyQuota,
        expiresAt: created.expiresAt?.toISOString() ?? null,
        createdAt: created.createdAt.toISOString(),
      },
    };
  }

  async updateKey(id: string, input: UpdateApiKeyInput) {
    if (!this.prisma?.apiKey) {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'Database is unavailable.',
      );
    }
    const existing = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!existing) {
      throw PublicApiError.notFound(`API key "${id}" not found.`);
    }
    requireReadableRestrictions(input);

    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: {
        ...(typeof input.name === 'string' && input.name.trim()
          ? { name: input.name.trim().slice(0, 120) }
          : {}),
        ...(input.scopes !== undefined
          ? { scopes: normalizeScopes(input.scopes) }
          : {}),
        ...(input.allowedOrigins !== undefined
          ? { allowedOrigins: normalizeOrigins(input.allowedOrigins) }
          : {}),
        ...(input.rpm !== undefined
          ? { rpm: normalizeRpm(input.rpm, existing.rpm) }
          : {}),
        ...(input.dailyQuota !== undefined
          ? { dailyQuota: normalizeDailyQuota(input.dailyQuota) }
          : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: normalizeExpiresAt(input.expiresAt) }
          : {}),
      },
    });
    this.invalidateCache();
    return {
      id: updated.id,
      name: updated.name,
      prefix: updated.prefix,
      kind: updated.kind,
      scopes: updated.scopes,
      allowedOrigins: updated.allowedOrigins,
      rpm: updated.rpm,
      dailyQuota: updated.dailyQuota,
      expiresAt: updated.expiresAt?.toISOString() ?? null,
      revokedAt: updated.revokedAt?.toISOString() ?? null,
    };
  }

  async rotateKey(id: string) {
    if (!this.prisma?.apiKey) {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'Database is unavailable.',
      );
    }
    const existing = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!existing) {
      throw PublicApiError.notFound(`API key "${id}" not found.`);
    }
    if (existing.revokedAt) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        'Cannot rotate a revoked API key.',
      );
    }
    const plaintext = generateSecretKey(existing.kind);
    const prefix = `${plaintext.slice(0, 14)}…`;
    const keyHash = sha256Hex(plaintext);
    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: { prefix, keyHash },
    });
    this.invalidateCache();
    return {
      key: plaintext,
      record: {
        id: updated.id,
        name: updated.name,
        prefix: updated.prefix,
        kind: updated.kind,
      },
    };
  }

  async revokeKey(id: string) {
    if (!this.prisma?.apiKey) {
      throw PublicApiError.unavailable(
        PublicErrorCode.INTERNAL_ERROR,
        'Database is unavailable.',
      );
    }
    const existing = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!existing) {
      throw PublicApiError.notFound(`API key "${id}" not found.`);
    }
    const revoked = await this.prisma.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
    this.invalidateCache();
    return {
      id: revoked.id,
      revokedAt: revoked.revokedAt?.toISOString() ?? null,
    };
  }

  recordUsageAsync(
    apiKeyId: string,
    units: number,
    isError: boolean,
    routeGroup: string,
  ): void {
    const date = utcDateKey();
    const safeGroup = routeGroup.replace(/[^a-z0-9_-]/gi, '') || 'other';
    const deltaUnits = Math.max(1, units);
    const bucketKey = `${apiKeyId}:${date}`;
    const entry = this.usageBuffer.get(bucketKey) ?? {
      apiKeyId,
      date,
      requests: 0,
      units: 0,
      errors: 0,
      routeCounts: {},
    };
    entry.requests += 1;
    entry.units += deltaUnits;
    entry.errors += isError ? 1 : 0;
    entry.routeCounts[safeGroup] = (entry.routeCounts[safeGroup] ?? 0) + 1;
    this.usageBuffer.set(bucketKey, entry);

    // Keep cached todayUnits warm so dailyQuota stays responsive in-process.
    this.cachedKeys = this.cachedKeys.map((k) =>
      k.dbKeyId === apiKeyId
        ? { ...k, todayUnits: k.todayUnits + deltaUnits }
        : k,
    );
  }

  async flushUsage(): Promise<void> {
    if (!this.prisma?.apiKeyUsageDaily || this.usageBuffer.size === 0) return;
    const entries = [...this.usageBuffer.values()];
    this.usageBuffer.clear();

    for (const entry of entries) {
      try {
        await this.persistUsageBucket(entry);
      } catch (err) {
        this.logger.debug(
          `Usage flush skipped for ${entry.apiKeyId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  private async persistUsageBucket(entry: UsageBufferEntry): Promise<void> {
    if (!this.prisma?.apiKeyUsageDaily) return;
    const id = `use_${randomBytes(10).toString('hex')}`;
    const routeJson = JSON.stringify(entry.routeCounts);

    await this.prisma.$executeRaw`
      INSERT INTO "api_key_usage_daily" ("id", "apiKeyId", "date", "requests", "units", "errors", "routeCounts")
      VALUES (
        ${id},
        ${entry.apiKeyId},
        ${entry.date},
        ${entry.requests},
        ${entry.units},
        ${entry.errors},
        ${routeJson}::jsonb
      )
      ON CONFLICT ("apiKeyId", "date") DO UPDATE SET
        "requests" = "api_key_usage_daily"."requests" + EXCLUDED."requests",
        "units" = "api_key_usage_daily"."units" + EXCLUDED."units",
        "errors" = "api_key_usage_daily"."errors" + EXCLUDED."errors",
        "routeCounts" = (
          SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
          FROM (
            SELECT key AS k, SUM(value::int) AS v
            FROM (
              SELECT key, value FROM jsonb_each_text(COALESCE("api_key_usage_daily"."routeCounts", '{}'::jsonb))
              UNION ALL
              SELECT key, value FROM jsonb_each_text(EXCLUDED."routeCounts")
            ) combined
            GROUP BY key
          ) agg
        )
    `;

    await this.prisma.apiKey
      .update({
        where: { id: entry.apiKeyId },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});
  }

  async usageReport(params?: { days?: number; keyId?: string }) {
    if (!this.prisma?.apiKeyUsageDaily) {
      return {
        days: [],
        byDomain: {},
        totals: { requests: 0, units: 0, errors: 0 },
      };
    }
    await this.flushUsage();
    const days = Math.min(90, Math.max(1, params?.days ?? 30));
    const since = utcDateOffset(-days);
    const rows = await this.prisma.apiKeyUsageDaily.findMany({
      where: {
        date: { gte: since },
        ...(params?.keyId ? { apiKeyId: params.keyId } : {}),
      },
      orderBy: { date: 'asc' },
    });

    const dailyMap = new Map<
      string,
      { date: string; requests: number; units: number; errors: number }
    >();
    const byDomain: Record<string, number> = {};
    let totalRequests = 0;
    let totalUnits = 0;
    let totalErrors = 0;

    for (const row of rows) {
      totalRequests += row.requests;
      totalUnits += row.units;
      totalErrors += row.errors;
      const prev = dailyMap.get(row.date) ?? {
        date: row.date,
        requests: 0,
        units: 0,
        errors: 0,
      };
      prev.requests += row.requests;
      prev.units += row.units;
      prev.errors += row.errors;
      dailyMap.set(row.date, prev);

      if (row.routeCounts && typeof row.routeCounts === 'object') {
        for (const [k, v] of Object.entries(
          row.routeCounts as Record<string, unknown>,
        )) {
          const count = Number(v);
          if (Number.isFinite(count)) {
            byDomain[k] = (byDomain[k] ?? 0) + count;
          }
        }
      }
    }

    return {
      days: [...dailyMap.values()],
      byDomain,
      totals: {
        requests: totalRequests,
        units: totalUnits,
        errors: totalErrors,
      },
    };
  }
}

export function generateSecretKey(kind: ApiKeyKind): string {
  // 256-bit cryptographically random secret body.
  const token = randomBytes(32).toString('hex');
  return kind === ApiKeyKind.PUBLIC ? `oam_pk_${token}` : `oam_live_${token}`;
}

export function sha256Hex(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function normalizeScopes(raw: string[] | undefined): ApiKeyScope[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<ApiKeyScope>();
  for (const s of raw) {
    const clean = String(s ?? '')
      .trim()
      .toLowerCase() as ApiKeyScope;
    if (VALID_SCOPES.has(clean)) out.add(clean);
  }
  return [...out];
}

/**
 * Scopes and sites sent by an operator. An empty list means "no restriction",
 * so an unreadable value must be refused: dropping it would open the key.
 */
function requireReadable(
  field: 'scopes' | 'allowedOrigins',
  raw: string[] | undefined,
  isReadable: (value: string) => boolean,
  expected: string,
): void {
  const unreadable = (raw ?? []).filter((value) => !isReadable(String(value)));
  if (unreadable.length === 0) return;
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    `Parameter "${field}" contains an unknown value: ${unreadable.map((v) => `"${v}"`).join(', ')}. ${expected}`,
    field,
  );
}

function requireReadableRestrictions(input: {
  scopes?: string[];
  allowedOrigins?: string[];
}): void {
  requireReadable(
    'scopes',
    input.scopes,
    (value) => normalizeScopes([value]).length === 1,
    `Use ${[...VALID_SCOPES].join(', ')}.`,
  );
  requireReadable(
    'allowedOrigins',
    input.allowedOrigins,
    (value) => value.trim() === '*' || normalizeOriginHostname(value) !== '',
    'Use host names such as "maps.example.org" or "*.example.org".',
  );
}

function normalizeOriginHostname(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === '*') return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      return new URL(trimmed).hostname.toLowerCase();
    } catch {
      return '';
    }
  }
  return trimmed.split(':')[0].replace(/\/.*$/, '');
}

function normalizeOrigins(raw: string[] | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw
        .map((s) => normalizeOriginHostname(String(s ?? '')))
        .filter((o) => o !== '' && o !== '*'),
    ),
  ];
}

function normalizeExpiresAt(
  raw: string | Date | null | undefined,
): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const parsed = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "expiresAt" must be null or a valid future ISO-8601 timestamp.',
      'expiresAt',
    );
  }
  return parsed;
}

function normalizeRpm(raw: number | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "rpm" must be between 0 and 1000000.',
      'rpm',
    );
  }
  return Math.round(n);
}

function normalizeDailyQuota(raw: number | null | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 100_000_000) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "dailyQuota" must be null or >= 1.',
      'dailyQuota',
    );
  }
  return Math.round(n);
}

export function utcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function utcDateOffset(daysDelta: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysDelta);
  return utcDateKey(d);
}
