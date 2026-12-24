import { Injectable, Logger } from '@nestjs/common';
import { RedisConnection } from './redis-connection';

/** Opérations atomiques côté serveur Redis : compteurs. */
@Injectable()
export class RedisAtomicService {
  private readonly logger = new Logger(RedisAtomicService.name);

  constructor(private readonly connection: RedisConnection) {}

  /**
   * Incrémente un compteur et pose son expiration au premier incrément
   * (pipeline INCR + EXPIRE NX : pas de fenêtre entre lecture et écriture).
   *
   * Renvoie `null` si Redis est indisponible. L'appelant DOIT interpréter ce
   * null comme « on laisse passer » : une panne de cache ne doit jamais
   * transformer l'API en mur d'erreurs 429.
   */
  async incrementWithTtl(
    key: string,
    ttlSeconds: number,
  ): Promise<number | null> {
    return this.incrementByWithTtl(key, 1, ttlSeconds);
  }

  /**
   * Increments a counter by `by` and sets TTL on first write (INCRBY + EXPIRE NX).
   * Returns `null` when Redis is unavailable so callers can use fallback storage.
   */
  async incrementByWithTtl(
    key: string,
    by: number,
    ttlSeconds: number,
  ): Promise<number | null> {
    const step = Math.max(1, Math.floor(by));
    const client = this.connection.connectedClient();
    if (!client) return null;
    try {
      const results = await client
        .multi()
        .incrby(key, step)
        .expire(key, ttlSeconds, 'NX')
        .exec();
      const value = results?.[0]?.[1];
      return typeof value === 'number' ? value : null;
    } catch (error) {
      this.logger.warn(
        `incrementByWithTtl a échoué pour ${key}: ${String(error)}`,
      );
      return null;
    }
  }
}
