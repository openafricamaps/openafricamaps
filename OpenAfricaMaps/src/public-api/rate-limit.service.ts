import { Injectable } from '@nestjs/common';
import { RedisAtomicService } from '../redis/redis-atomic.service';

/**
 * Limitation de débit PAR CLÉ.
 *
 * Le ThrottlerGuard global de l'application limite PAR IP (100 req / 60 s), ce
 * qui est inutilisable pour une API publique : il ne distingue pas les clients
 * et pénalise collectivement tous ceux qui partagent une sortie NAT — situation
 * courante au Mali. La surface publique est donc exclue du throttler global et
 * utilise ce service à la place.
 *
 * Fenêtre fixe d'une minute : simple, lisible par le client via les en-têtes,
 * avec repli borné en mémoire si Redis est indisponible.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Horodatage Unix (secondes) de remise à zéro du compteur. */
  resetAt: number;
  retryAfterSeconds: number;
}

interface MemoryBucket {
  count: number;
  expiresAtMs: number;
}

const WINDOW_SECONDS = 60;
const MEMORY_FALLBACK_MAX_ENTRIES = 10_000;

@Injectable()
export class RateLimitService {
  private readonly fallback = new Map<string, MemoryBucket>();

  constructor(private readonly redis: RedisAtomicService) {}

  async consume(
    apiKeyId: string,
    limitPerMinute: number,
    cost = 1,
  ): Promise<RateLimitResult> {
    const weight = Math.max(1, Math.floor(cost));
    const nowSeconds = Math.floor(Date.now() / 1000);
    const windowStart =
      Math.floor(nowSeconds / WINDOW_SECONDS) * WINDOW_SECONDS;
    const resetAt = windowStart + WINDOW_SECONDS;
    const key = `oam:ratelimit:${apiKeyId}:${windowStart}`;

    let count: number | null = null;
    if (typeof this.redis.incrementByWithTtl === 'function') {
      count = await this.redis.incrementByWithTtl(key, weight, WINDOW_SECONDS);
    } else if (typeof this.redis.incrementWithTtl === 'function') {
      count = await this.redis.incrementWithTtl(key, WINDOW_SECONDS);
    }

    if (count === null) {
      count = this.consumeInMemory(key, weight, resetAt * 1000);
    }

    const remaining = Math.max(0, limitPerMinute - count);
    return {
      allowed: count <= limitPerMinute,
      limit: limitPerMinute,
      remaining,
      resetAt,
      retryAfterSeconds: Math.max(1, resetAt - nowSeconds),
    };
  }

  private consumeInMemory(
    key: string,
    weight: number,
    expiresAtMs: number,
  ): number {
    const now = Date.now();
    const existing = this.fallback.get(key);
    if (existing && existing.expiresAtMs > now) {
      existing.count += weight;
      return existing.count;
    }

    if (this.fallback.size >= MEMORY_FALLBACK_MAX_ENTRIES) {
      for (const [k, v] of this.fallback) {
        if (v.expiresAtMs <= now) this.fallback.delete(k);
      }
      while (this.fallback.size >= MEMORY_FALLBACK_MAX_ENTRIES) {
        const oldest = this.fallback.keys().next();
        if (oldest.done) break;
        this.fallback.delete(oldest.value);
      }
    }

    this.fallback.set(key, { count: weight, expiresAtMs });
    return weight;
  }
}
