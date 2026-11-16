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
 * et suffisante ici. Une fenêtre glissante coûterait plus cher pour un gain
 * marginal à ce stade.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Horodatage Unix (secondes) de remise à zéro du compteur. */
  resetAt: number;
  retryAfterSeconds: number;
}

const WINDOW_SECONDS = 60;

@Injectable()
export class RateLimitService {
  constructor(private readonly redis: RedisAtomicService) {}

  async consume(
    apiKeyId: string,
    limitPerMinute: number,
  ): Promise<RateLimitResult> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const windowStart =
      Math.floor(nowSeconds / WINDOW_SECONDS) * WINDOW_SECONDS;
    const resetAt = windowStart + WINDOW_SECONDS;
    const key = `oam:ratelimit:${apiKeyId}:${windowStart}`;

    const count = await this.redis.incrementWithTtl(key, WINDOW_SECONDS);

    // Redis indisponible : on laisse passer. Une panne de cache ne doit jamais
    // transformer l'API en mur de 429 — le service reste disponible, seule la
    // protection est temporairement absente.
    if (count === null) {
      return {
        allowed: true,
        limit: limitPerMinute,
        remaining: limitPerMinute,
        resetAt,
        retryAfterSeconds: 0,
      };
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
}
