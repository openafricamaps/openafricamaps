import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { and, asc, eq, gt, inArray, lt, ne, or, sql } from 'drizzle-orm';
import type { AvailableOrder, Point } from '@contract';
import { config } from '../config.js';
import { carriedLoad } from '../couriers/tours.service.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { pointText } from '../db/geo-types.js';
import { couriers, offers, orders, shops, tariffs, users } from '../db/schema.js';
import { LiveService } from '../live/live.service.js';
import { MATRIX_ORIGINS, OamService } from '../oam/oam.service.js';
import { contentsOf } from './order-view.js';
import { record } from './order-events.js';

/** Une position plus vieille ne dit plus où est quelqu'un. */
const FRESH_POSITION = sql`now() - interval '5 minutes'`;

type OrderRow = typeof orders.$inferSelect;
interface Approach {
  meters: number | null;
  seconds: number | null;
}

/**
 * Trouve un livreur. La commande est affichée à tous ceux du secteur, et proposée
 * en plus aux plus proches, par petites vagues : le premier qui accepte la prend.
 *
 * L'état est dans la base, pas en mémoire : un serveur redémarré reprend la
 * recherche où elle en était.
 */
@Injectable()
export class DispatchService {
  private readonly logger = new Logger('Recherche');

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly oam: OamService,
    private readonly live: LiveService,
  ) {}

  private busy = false;

  @Interval(2_000)
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const searching = await this.db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.search, 'searching'))
        .orderBy(asc(orders.searchAt))
        .limit(100);
      for (const { id } of searching) await this.advance(id);
    } catch (error) {
      this.logger.error(error);
    } finally {
      this.busy = false;
    }
  }

  /** La vague suivante, si la précédente est finie. Abandonne après le délai. */
  async advance(orderId: string): Promise<void> {
    const found = await this.candidates(orderId);
    if (!found) return;
    if (found.over) {
      this.live.offerClosed(orderId);
      await this.live.order(orderId);
      return;
    }
    const { order, near } = found;
    // Le service de cartes peut tarder : aucun verrou n'est tenu pendant ce temps.
    const approaches = await this.approach(
      near.map((courier) => courier.position!),
      [order.pickup],
      order.vehicle,
    );
    const chosen = near
      .map(({ id }, index) => ({ courierId: id, ...approaches[index]!, rank: index }))
      .sort((a, b) => (a.seconds ?? Infinity) - (b.seconds ?? Infinity) || a.rank - b.rank)
      .slice(0, config().OFFERS_PER_WAVE);
    const sent = await this.send(orderId, chosen);
    const shop = await this.shopName(order);
    for (const offer of sent) {
      this.live.to(
        offer.courierId,
        'offer',
        available(
          order,
          shop,
          { meters: offer.approachMeters, seconds: offer.approachSeconds },
          offer.expiresAt,
        ),
      );
    }
  }

  private async send(orderId: string, chosen: (Approach & { courierId: string })[]) {
    const expiresAt = new Date(Date.now() + config().OFFER_SECONDS * 1000);
    return this.db.transaction(async (tx) => {
      // Prise ou annulée pendant le calcul : on ne la propose plus.
      const [still] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.search, 'searching')))
        .for('update');
      if (!still) return [];
      return tx
        .insert(offers)
        .values(
          chosen.map(({ courierId, meters, seconds }) => ({
            orderId,
            courierId,
            approachMeters: meters,
            approachSeconds: seconds,
            expiresAt,
          })),
        )
        .onConflictDoNothing()
        .returning();
    });
  }

  /** Les livreurs à qui proposer, ou la fin de la recherche. `null` : il n'y a rien à faire. */
  private candidates(orderId: string) {
    return this.db.transaction(async (tx) => {
      // Un autre serveur s'occupe peut-être déjà de celle-ci.
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.search, 'searching')))
        .for('update', { skipLocked: true });
      if (!order) return null;

      if (Date.now() - order.searchAt!.getTime() > config().SEARCH_SECONDS * 1000) {
        await tx.update(orders).set({ search: 'none' }).where(eq(orders.id, orderId));
        await tx
          .update(offers)
          .set({ status: 'expired' })
          .where(and(eq(offers.orderId, orderId), eq(offers.status, 'sent')));
        await record(tx, orderId, 'no_courier');
        return { order, near: [], over: true };
      }

      const [open] = await tx
        .select({ courierId: offers.courierId })
        .from(offers)
        .where(
          and(eq(offers.orderId, orderId), eq(offers.status, 'sent'), gt(offers.expiresAt, sql`now()`)),
        )
        .limit(1);
      if (open) return null;
      await tx
        .update(offers)
        .set({ status: 'expired' })
        .where(and(eq(offers.orderId, orderId), eq(offers.status, 'sent')));

      const near = await tx
        .select({ id: couriers.userId, position: couriers.position })
        .from(couriers)
        .innerJoin(users, eq(users.id, couriers.userId))
        .innerJoin(tariffs, eq(tariffs.vehicle, couriers.vehicle))
        .where(
          and(
            eq(couriers.online, true),
            eq(couriers.review, 'approved'),
            eq(users.suspended, false),
            gt(couriers.positionAt, FRESH_POSITION),
            order.vehicle === 'moto' ? undefined : eq(couriers.vehicle, order.vehicle),
            sql`st_dwithin(${couriers.position}, ${pointText(order.pickup)}::geography, ${config().COURIER_RADIUS_METERS})`,
            sql`${carriedLoad.count} < ${tariffs.maxOrders}`,
            sql`${carriedLoad.weight} + ${order.weightGrams} <= ${tariffs.maxWeightGrams}`,
            sql`not exists (select 1 from ${offers} where ${offers.orderId} = ${orderId} and ${offers.courierId} = ${couriers.userId})`,
          ),
        )
        .orderBy(sql`st_distance(${couriers.position}, ${pointText(order.pickup)}::geography)`)
        .limit(MATRIX_ORIGINS);
      return near.length === 0 ? null : { order, near, over: false };
    });
  }

  /** Tout ce que ce livreur pourrait prendre, le plus près d'abord. */
  async board(courierId: string): Promise<AvailableOrder[]> {
    const [courier] = await this.db
      .select({
        position: couriers.position,
        vehicle: couriers.vehicle,
        online: couriers.online,
        review: couriers.review,
        count: carriedLoad.count,
        weight: carriedLoad.weight,
        maxOrders: tariffs.maxOrders,
        maxWeight: tariffs.maxWeightGrams,
      })
      .from(couriers)
      .innerJoin(tariffs, eq(tariffs.vehicle, couriers.vehicle))
      .where(eq(couriers.userId, courierId));
    if (!courier?.position || !courier.online || courier.review !== 'approved') return [];
    if (courier.count >= courier.maxOrders) return [];

    const here = sql`${pointText(courier.position)}::geography`;
    const rows = await this.db
      .select({ order: orders, shopName: shops.name, motif: shops.motif, offer: offers })
      .from(orders)
      .leftJoin(shops, eq(shops.id, orders.shopId))
      .leftJoin(offers, and(eq(offers.orderId, orders.id), eq(offers.courierId, courierId)))
      .where(
        and(
          eq(orders.search, 'searching'),
          inArray(orders.vehicle, ['moto', courier.vehicle]),
          sql`${orders.weightGrams} <= ${courier.maxWeight - courier.weight}`,
          sql`st_dwithin(${orders.pickupPoint}, ${here}, ${config().COURIER_RADIUS_METERS})`,
          or(sql`${offers.status} is null`, ne(offers.status, 'declined')),
        ),
      )
      .orderBy(sql`st_distance(${orders.pickupPoint}, ${here})`)
      .limit(MATRIX_ORIGINS);
    if (rows.length === 0) return [];

    const approaches = await this.approach(
      [courier.position],
      rows.map(({ order }) => order.pickup),
      courier.vehicle,
    );
    return rows
      .map(({ order, shopName, motif, offer }, index) =>
        available(
          order,
          shopName ? { name: shopName, motif: motif! } : null,
          approaches[index]!,
          offer?.status === 'sent' && offer.expiresAt > new Date() ? offer.expiresAt : null,
        ),
      )
      .sort(
        (a, b) =>
          Number(b.offeredUntil !== null) - Number(a.offeredUntil !== null) ||
          (a.approachSeconds ?? Infinity) - (b.approachSeconds ?? Infinity),
      );
  }

  /** Les offres qui n'ont plus lieu d'être, quand la commande est prise ou arrêtée. */
  async close(orderId: string): Promise<void> {
    await this.db
      .update(offers)
      .set({ status: 'expired' })
      .where(and(eq(offers.orderId, orderId), eq(offers.status, 'sent')));
    this.live.offerClosed(orderId);
  }

  /** Une nouvelle recherche repart de zéro : ceux qui n'avaient pas répondu sont redemandés. */
  async forget(orderId: string): Promise<void> {
    await this.db
      .delete(offers)
      .where(and(eq(offers.orderId, orderId), ne(offers.status, 'declined')));
  }

  /** Les commerces qui ne répondent pas : la commande ne reste pas en suspens. */
  async unanswered(): Promise<string[]> {
    const rows = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.status, 'placed'),
          lt(
            orders.createdAt,
            sql`now() - make_interval(secs => ${config().SHOP_ANSWER_SECONDS})`,
          ),
        ),
      )
      .limit(50);
    return rows.map((row) => row.id);
  }

  /** Une seule origine ou une seule arrivée. Sans le service, aucune durée. */
  private async approach(
    origins: Point[],
    destinations: Point[],
    vehicle: OrderRow['vehicle'],
  ): Promise<Approach[]> {
    const count = Math.max(origins.length, destinations.length);
    const matrix = await this.oam.matrix(origins, vehicle, destinations);
    return Array.from({ length: count }, (_, index) => {
      const row = origins.length === 1 ? 0 : index;
      const column = origins.length === 1 ? index : 0;
      const meters = matrix?.distances[row]?.[column];
      const seconds = matrix?.durations[row]?.[column];
      return {
        meters: meters == null ? null : Math.round(meters),
        seconds: seconds == null ? null : Math.round(seconds),
      };
    });
  }

  private async shopName(order: OrderRow) {
    if (!order.shopId) return null;
    const [shop] = await this.db
      .select({ name: shops.name, motif: shops.motif })
      .from(shops)
      .where(eq(shops.id, order.shopId));
    return shop ?? null;
  }
}

function available(
  order: OrderRow,
  shop: { name: string; motif: AvailableOrder['motif'] } | null,
  approach: Approach,
  offeredUntil: Date | null,
): AvailableOrder {
  return {
    orderId: order.id,
    code: order.code,
    kind: order.kind,
    title: shop?.name ?? contentsOf(order),
    motif: shop?.motif ?? 'parcel',
    pickup: order.pickup,
    dropoffArea: order.dropoff.area,
    size: order.size,
    weightGrams: order.weightGrams,
    distanceMeters: order.distanceMeters,
    fee: order.fee,
    approachMeters: approach.meters,
    approachSeconds: approach.seconds,
    readyAt: order.readyAt?.toISOString() ?? null,
    offeredUntil: offeredUntil?.toISOString() ?? null,
    demo: order.demo,
  };
}
