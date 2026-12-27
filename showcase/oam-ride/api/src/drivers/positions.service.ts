import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lt, lte, or, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Position } from '@contract';
import { fields } from '../common/zod-pipe.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { drivers, positions, rides } from '../db/schema.js';
import { ENGAGED } from '../domain/ride-state.js';
import type { Fix } from '../domain/track.js';
import { LiveService } from '../live/live.service.js';

const optional = (min: number, max: number) =>
  z
    .number()
    .nullish()
    .transform((value) => (value != null && value >= min && value <= max ? value : null));

export const positionBatch = z.object({
  sentAt: z.number().int().positive(),
  points: z
    .array(
      z.object({
        latitude: fields.latitude,
        longitude: fields.longitude,
        heading: optional(0, 360),
        speed: optional(0, 70),
        accuracy: optional(0, 100_000),
        at: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(200),
});
export type PositionBatchInput = z.infer<typeof positionBatch>;

const DAY = 86_400_000;

@Injectable()
export class PositionsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly live: LiveService,
  ) {}

  /**
   * Garde des positions, mesurées à l'instant ou pendant une coupure du réseau.
   * Un lot renvoyé deux fois ne compte qu'une fois. L'heure du téléphone est
   * corrigée d'après celle de l'envoi : beaucoup d'appareils sont mal réglés.
   */
  async save(driverId: string, batch: PositionBatchInput): Promise<number> {
    const now = Date.now();
    const skew = now - batch.sentAt;
    const rows = batch.points
      .map((point) => ({ ...point, clock: Math.min(point.at + skew, now) }))
      .filter((point) => point.clock > now - DAY)
      .sort((a, b) => a.clock - b.clock);
    if (rows.length === 0) return 0;

    const saved = await this.db
      .insert(positions)
      .values(
        rows.map((point) => ({
          driverId,
          position: { latitude: point.latitude, longitude: point.longitude },
          heading: point.heading,
          speed: point.speed,
          accuracy: point.accuracy,
          deviceAt: point.at,
          at: new Date(point.clock),
        })),
      )
      .onConflictDoNothing()
      .returning({ id: positions.id });

    const last = rows.at(-1)!;
    const at = new Date(last.clock);
    const [moved] = await this.db
      .update(drivers)
      .set({
        position: { latitude: last.latitude, longitude: last.longitude },
        heading: last.heading,
        speed: last.speed,
        positionAt: at,
      })
      .where(
        and(
          eq(drivers.userId, driverId),
          or(isNull(drivers.positionAt), lt(drivers.positionAt, at)),
        ),
      )
      .returning({ id: drivers.userId });

    if (moved) {
      const [ride] = await this.db
        .select({ id: rides.id, clientId: rides.clientId })
        .from(rides)
        .where(and(eq(rides.driverId, driverId), inArray(rides.status, [...ENGAGED])));
      if (ride) {
        const position: Position = {
          latitude: last.latitude,
          longitude: last.longitude,
          heading: last.heading,
          speed: last.speed,
          at: at.toISOString(),
        };
        this.live.position(ride.clientId, ride.id, position);
      }
    }
    return saved.length;
  }

  /** Trace d'un chauffeur entre deux moments. */
  async track(driverId: string, from: Date, to: Date): Promise<Fix[]> {
    const rows = await this.db
      .select({ position: positions.position, at: positions.at, accuracy: positions.accuracy })
      .from(positions)
      .where(
        and(eq(positions.driverId, driverId), gte(positions.at, from), lte(positions.at, to)),
      )
      .orderBy(asc(positions.at));
    return rows.map((row) => ({ ...row.position, at: row.at.getTime(), accuracy: row.accuracy }));
  }

  /** Une trace dit où quelqu'un était : elle n'est pas gardée plus d'un mois. */
  async forget(): Promise<void> {
    await this.db.delete(positions).where(lt(positions.at, sql`now() - interval '30 days'`));
  }
}
