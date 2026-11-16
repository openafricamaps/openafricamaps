import { Injectable, Logger } from '@nestjs/common';
import { RedisConnection } from './redis-connection';

const message = (err: unknown) => (err as Error | null)?.message;

export interface GeoHit {
  member: string;
  lng: number;
  lat: number;
}

/**
 * Index géographique Redis (GEOADD / GEOSEARCH) doublé d'un ensemble trié des
 * derniers signes de vie : un membre de l'index n'expire pas seul, c'est
 * `prune` qui retire ceux qui se sont tus. Même dégradation silencieuse que
 * `RedisService` : sans Redis, rien n'est écrit et les recherches sont vides.
 */
@Injectable()
export class RedisGeoService {
  private readonly logger = new Logger(RedisGeoService.name);

  constructor(private readonly connection: RedisConnection) {}

  /** Place (ou déplace) `member` et note son signe de vie (`seenAtMs`). */
  async upsert(
    geoKey: string,
    seenKey: string,
    member: string,
    lng: number,
    lat: number,
    seenAtMs: number,
  ): Promise<void> {
    const client = this.connection.connectedClient();
    if (!client) return;
    try {
      await client
        .multi()
        .geoadd(geoKey, lng, lat, member)
        .zadd(seenKey, seenAtMs, member)
        .exec();
    } catch (err) {
      this.logger.warn(`Redis GEOADD error for "${geoKey}": ${message(err)}`);
    }
  }

  async remove(geoKey: string, seenKey: string, member: string): Promise<void> {
    const client = this.connection.connectedClient();
    if (!client) return;
    try {
      await client.multi().zrem(geoKey, member).zrem(seenKey, member).exec();
    } catch (err) {
      this.logger.warn(`Redis ZREM error for "${geoKey}": ${message(err)}`);
    }
  }

  /** Retire les membres sans signe de vie depuis `olderThanMs` ; renvoie leur nombre. */
  async prune(
    geoKey: string,
    seenKey: string,
    olderThanMs: number,
  ): Promise<number> {
    const client = this.connection.connectedClient();
    if (!client) return 0;
    try {
      const stale = await client.zrangebyscore(seenKey, '-inf', olderThanMs);
      if (stale.length === 0) return 0;
      await client
        .multi()
        .zrem(geoKey, ...stale)
        .zrem(seenKey, ...stale)
        .exec();
      return stale.length;
    } catch (err) {
      this.logger.warn(`Redis prune error for "${geoKey}": ${message(err)}`);
      return 0;
    }
  }

  /** Membres dans un rectangle centré (mètres), du plus proche au plus loin. */
  async searchBox(
    geoKey: string,
    lng: number,
    lat: number,
    widthMeters: number,
    heightMeters: number,
    count: number,
  ): Promise<GeoHit[]> {
    const client = this.connection.connectedClient();
    if (!client) return [];
    try {
      const rows = (await client.call(
        'GEOSEARCH',
        geoKey,
        'FROMLONLAT',
        lng,
        lat,
        'BYBOX',
        Math.ceil(widthMeters),
        Math.ceil(heightMeters),
        'm',
        'ASC',
        'COUNT',
        count,
        'WITHCOORD',
      )) as [string, [string, string]][];
      return rows.map(([member, [x, y]]) => ({
        member,
        lng: Number(x),
        lat: Number(y),
      }));
    } catch (err) {
      this.logger.warn(
        `Redis GEOSEARCH error for "${geoKey}": ${message(err)}`,
      );
      return [];
    }
  }
}
