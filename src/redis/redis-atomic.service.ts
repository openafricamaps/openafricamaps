import { Injectable, Logger } from '@nestjs/common';
import { RedisConnection } from './redis-connection';

/** Opérations atomiques côté serveur Redis : compteurs et verrous à usage unique. */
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

  /**
   * Pose une clé SEULEMENT si elle n'existe pas, avec expiration — un verrou à
   * usage unique (ticket WebSocket de suivi).
   *
   * FAIL-CLOSED, à la différence de `incrementWithTtl` : une panne Redis empêche
   * de GARANTIR l'unicité, et laisser passer accepterait un ticket rejoué. Le
   * ticket ne vit que quelques secondes : la panne dégrade l'expérience
   * (reconnexion à retenter), jamais la sécurité.
   */
  async setNxWithTtl(key: string, ttlSeconds: number): Promise<boolean> {
    const client = this.connection.connectedClient();
    if (!client) return false;
    try {
      return (await client.set(key, '1', 'EX', ttlSeconds, 'NX')) === 'OK';
    } catch (error) {
      this.logger.warn(`setNxWithTtl a échoué pour ${key}: ${String(error)}`);
      return false;
    }
  }
}
