import { Injectable, Logger } from '@nestjs/common';
import { RedisConnection } from './redis-connection';
import { deleteMatching } from './redis-key-scan';

const message = (err: unknown) => (err as Error | null)?.message;

/**
 * Cache Redis, en dégradation silencieuse : Redis absent ou en panne, chaque
 * lecture renvoie `null` et chaque écriture est ignorée — l'application
 * retombe sur la base, elle ne tombe jamais en erreur.
 */
@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(private readonly connection: RedisConnection) {}

  healthCheck(): Promise<boolean> {
    return this.connection.healthCheck();
  }

  /** Valeur JSON en cache, ou `null` (absente, illisible ou Redis indisponible). */
  async get<T = unknown>(key: string): Promise<T | null> {
    const client = this.connection.connectedClient();
    if (!client) return null;
    try {
      const data = await client.get(key);
      return data ? (JSON.parse(data) as T) : null;
    } catch (err) {
      this.logger.warn(`Redis GET error for key "${key}": ${message(err)}`);
      return null;
    }
  }

  /** Valeurs JSON de plusieurs clés (MGET), `null` pour chaque absente ; `[]` sans Redis. */
  async getMany<T = unknown>(keys: readonly string[]): Promise<(T | null)[]> {
    const client = this.connection.connectedClient();
    if (!client || keys.length === 0) return [];
    try {
      const values = await client.mget(...keys);
      return values.map((v) => (v ? (JSON.parse(v) as T) : null));
    } catch (err) {
      this.logger.warn(`Redis MGET error: ${message(err)}`);
      return [];
    }
  }

  async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const client = this.connection.connectedClient();
    if (!client) return;
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds && ttlSeconds > 0) {
        await client.set(key, serialized, 'EX', ttlSeconds);
      } else {
        await client.set(key, serialized);
      }
    } catch (err) {
      this.logger.warn(`Redis SET error for key "${key}": ${message(err)}`);
    }
  }

  async del(keys: string | string[]): Promise<void> {
    const client = this.connection.connectedClient();
    const keyList = Array.isArray(keys) ? keys : [keys];
    if (!client || keyList.length === 0) return;
    try {
      await client.del(...keyList);
    } catch (err) {
      this.logger.warn(`Redis DEL error: ${message(err)}`);
    }
  }

  /**
   * Valeurs JSON des clés d'un motif (SCAN non bloquant, jamais `KEYS *`,
   * puis MGET) — au plus `limit` ; `[]` si Redis est indisponible.
   */
  async getByPattern<T = unknown>(pattern: string, limit = 500): Promise<T[]> {
    const client = this.connection.connectedClient();
    if (!client) return [];
    try {
      const keys: string[] = [];
      let cursor = '0';
      do {
        const [next, batch] = await client.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = next;
        keys.push(...batch);
      } while (cursor !== '0' && keys.length < limit);
      if (keys.length === 0) return [];
      const values = await client.mget(...keys.slice(0, limit));
      return values.flatMap((v) => (v ? [JSON.parse(v) as T] : []));
    } catch (err) {
      this.logger.warn(`Redis SCAN error for "${pattern}": ${message(err)}`);
      return [];
    }
  }

  /** Supprime les clés d'un motif (SCAN non bloquant, jamais `KEYS *`). */
  async delByPattern(pattern: string): Promise<number> {
    const client = this.connection.connectedClient();
    return client ? deleteMatching(client, [pattern], this.logger) : 0;
  }

  /**
   * Supprime les clés de PLUSIEURS motifs en un seul balayage sur leur préfixe
   * commun (le tri fin se fait côté Node). Élargir à `oam:places:*` emporterait
   * aussi les fiches `detail:` des autres lieux, les plus longues à reconstruire.
   */
  async delByPatterns(patterns: readonly string[]): Promise<number> {
    const client = this.connection.connectedClient();
    return client && patterns.length > 0
      ? deleteMatching(client, patterns, this.logger)
      : 0;
  }

  /** Cache-aside : lit le cache, sinon calcule, stocke en arrière-plan et renvoie. */
  async remember<T>(
    key: string,
    ttlSeconds: number,
    fallbackFn: () => Promise<T>,
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null && cached !== undefined) return cached;

    const result = await fallbackFn();
    if (result !== null && result !== undefined) {
      // Background write without awaiting to minimize latency
      this.set(key, result, ttlSeconds).catch(() => {});
    }
    return result;
  }
}
