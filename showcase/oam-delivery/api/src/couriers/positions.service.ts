import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Position } from '@contract';
import { fields } from '../common/zod-pipe.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { couriers, orders, positions } from '../db/schema.js';
import { LiveService } from '../live/live.service.js';
import { isLive } from '../orders/order-view.js';
import { ToursService } from './tours.service.js';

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
    private readonly tours: ToursService,
  ) {}

  /**
   * Garde des positions, mesurées à l'instant ou pendant une coupure du réseau.
   * Un lot renvoyé deux fois ne compte qu'une fois. L'heure du téléphone est
   * corrigée d'après celle de l'envoi : beaucoup d'appareils sont mal réglés.
   */
  async save(courierId: string, batch: PositionBatchInput): Promise<number> {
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
          courierId,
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
      .update(couriers)
      .set({
        position: { latitude: last.latitude, longitude: last.longitude },
        heading: last.heading,
        speed: last.speed,
        positionAt: at,
      })
      .where(
        and(
          eq(couriers.userId, courierId),
          or(isNull(couriers.positionAt), lt(couriers.positionAt, at)),
        ),
      )
      .returning({ online: couriers.online });
    if (moved) {
      await this.announce(courierId, moved.online, {
        latitude: last.latitude,
        longitude: last.longitude,
        heading: last.heading,
        speed: last.speed,
        at: at.toISOString(),
      });
    }
    return saved.length;
  }

  private async announce(courierId: string, online: boolean, position: Position): Promise<void> {
    this.live.fleet({ id: courierId, online, position });
    const served = await this.db
      .select({ id: orders.id, clientId: orders.clientId })
      .from(orders)
      .where(and(eq(orders.courierId, courierId), isLive));
    if (served.length === 0) return;
    const changed = await this.tours.refresh(courierId, position);
    const tour = await this.tours.read(courierId);
    if (changed) this.live.to(courierId, 'tour', tour);
    for (const { id, clientId } of served) {
      const index = tour.stops.findIndex((stop) => stop.id === `dropoff:${id}`);
      const arriveAt = tour.stops[index]?.arriveAt;
      this.live.to(clientId, 'position', {
        orderId: id,
        position,
        eta: arriveAt ? { arriveAt, stopsBefore: index } : null,
      });
    }
  }

  /** Une trace dit où quelqu'un était : elle n'est pas gardée plus d'un mois. */
  async forget(): Promise<void> {
    await this.db.delete(positions).where(lt(positions.at, sql`now() - interval '30 days'`));
  }
}
