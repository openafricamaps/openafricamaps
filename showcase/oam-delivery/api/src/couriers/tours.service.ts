import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Point, Tour, TourMethod, VehicleKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { couriers, orders, shops, tours, users, type StoredStop } from '../db/schema.js';
import { metersBetween } from '../domain/geometry.js';
import { bestOrder, respects, type Before } from '../domain/tour.js';
import { LiveService } from '../live/live.service.js';
import { OamService, type Leg, type Trip } from '../oam/oam.service.js';
import { contentsOf } from '../orders/order-view.js';

/** Garer la moto, trouver la personne, compter la monnaie. */
const STOP_SECONDS = 120;
/** Une prévision plus vieille est refaite quand le livreur bouge. */
const FRESH_MS = 45_000;
const SAME_SPOT_METERS = 15;

type OrderRow = typeof orders.$inferSelect;
interface Stop {
  id: string;
  kind: 'pickup' | 'dropoff';
  point: Point;
  orders: OrderRow[];
}
interface Plan {
  order: number[];
  method: TourMethod;
  trip: Trip | null;
}

/**
 * La tournée d'un livreur : tous ses arrêts, dans le bon ordre.
 *
 * `optimize` du SDK range des arrêts au plus court, mais ne sait pas qu'on ne
 * remet pas un plat avant de l'avoir pris. On lui demande d'abord ; si sa réponse
 * passe chez un client avant le commerce, l'ordre est cherché ici, sur les durées
 * de `matrix`, elles aussi rendues par le SDK.
 */
@Injectable()
export class ToursService {
  private readonly logger = new Logger('Tournées');
  /** Un calcul à la fois par livreur : le dernier demandé doit être le dernier écrit. */
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly oam: OamService,
    private readonly live: LiveService,
  ) {}

  /** Recalcule la tournée et l'annonce. Appelé quand un arrêt s'ajoute ou s'en va. */
  recompute(courierId: string): Promise<Tour> {
    return this.queue(courierId, async () => {
      const [courier] = await this.db.select().from(couriers).where(eq(couriers.userId, courierId));
      const stops = groupStops(await this.carried(courierId));
      if (!courier || stops.length === 0) {
        await this.db.delete(tours).where(eq(tours.courierId, courierId));
      } else {
        await this.write(courierId, stops, await this.plan(courier.position, stops, courier.vehicle));
      }
      const tour = await this.read(courierId);
      this.live.to(courierId, 'tour', tour);
      return tour;
    });
  }

  /**
   * Le livreur a bougé : l'ordre reste, les heures d'arrivée se corrigent. Rend
   * vrai si elles ont changé.
   */
  refresh(courierId: string, from: Point): Promise<boolean> {
    return this.queue(courierId, async () => {
      const [row] = await this.db
        .select({ tour: tours, vehicle: couriers.vehicle })
        .from(tours)
        .innerJoin(couriers, eq(couriers.userId, tours.courierId))
        .where(eq(tours.courierId, courierId));
      if (!row || Date.now() - row.tour.computedAt.getTime() < FRESH_MS) return false;
      const stops = new Map(groupStops(await this.carried(courierId)).map((stop) => [stop.id, stop]));
      const [next] = row.tour.stops;
      const target = next && stops.get(next.id);
      // Un arrêt atteint n'a plus d'heure d'arrivée : on y est.
      if (!target || isAt(target)) return false;
      const seconds = await this.oam.secondsTo(from, target.point, row.vehicle);
      if (seconds === null) return false;
      const legs = row.tour.stops.map((stop, index) =>
        index === 0 ? seconds : stop.legSeconds,
      );
      const arrivals = arrivalTimes(legs, row.tour.stops.map((stop) => stops.get(stop.id)));
      await this.db
        .update(tours)
        .set({
          stops: row.tour.stops.map((stop, index) => ({
            ...stop,
            legSeconds: legs[index]!,
            arriveAt: arrivals[index]!,
          })),
          computedAt: new Date(),
        })
        .where(eq(tours.courierId, courierId));
      return true;
    });
  }

  async read(courierId: string): Promise<Tour> {
    const [row] = await this.db.select().from(tours).where(eq(tours.courierId, courierId));
    if (!row) return emptyTour();
    const ids = [...new Set(row.stops.flatMap((stop) => stop.orderIds))];
    const rows = await this.db
      .select({
        order: orders,
        client: { name: users.name, phone: users.phone },
        shop: { name: shops.name, phone: shops.phone },
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.clientId))
      .leftJoin(shops, eq(shops.id, orders.shopId))
      .where(inArray(orders.id, ids));
    const byId = new Map(rows.map((one) => [one.order.id, one]));

    return {
      stops: row.stops.flatMap((stop) => {
        const served = stop.orderIds.flatMap((id) => byId.get(id) ?? []);
        const [first] = served;
        if (!first) return [];
        const { order, client, shop } = first;
        const pickup = stop.kind === 'pickup';
        return {
          id: stop.id,
          kind: stop.kind,
          place: pickup ? order.pickup : order.dropoff,
          note: pickup ? order.pickupNote : order.dropoffNote,
          contact: pickup
            ? (shop ?? client)
            : { name: order.recipientName ?? client.name, phone: order.recipientPhone ?? client.phone },
          orders: served.map((one) => ({
            id: one.order.id,
            code: one.order.code,
            title: one.shop?.name ?? one.client.name,
            contents: contentsOf(one.order),
            ready: one.order.status !== 'preparing',
            readyAt: one.order.readyAt?.toISOString() ?? null,
          })),
          collect: served.reduce((sum, one) => sum + cashAt(stop.kind, one.order), 0),
          legMeters: stop.legMeters,
          legSeconds: stop.legSeconds,
          arriveAt: stop.arriveAt,
          arrived: isAt({ kind: stop.kind, orders: served.map((one) => one.order) }),
        };
      }),
      route: row.route,
      distanceMeters: row.distanceMeters,
      durationSeconds: row.durationSeconds,
      method: row.method,
      carRoute: row.carRoute,
      computedAt: row.computedAt.toISOString(),
    };
  }

  /** Commandes acceptées et pas encore remises. */
  private carried(courierId: string): Promise<OrderRow[]> {
    return this.db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.courierId, courierId),
          inArray(orders.status, ['preparing', 'ready', 'on_the_way']),
        ),
      )
      .orderBy(orders.createdAt);
  }

  private async plan(from: Point | null, stops: Stop[], vehicle: VehicleKind): Promise<Plan> {
    // Sans position, on part du premier arrêt.
    const start = from ?? stops[0]!.point;
    const rules = precedence(stops);
    // Le livreur est déjà sur place : cet arrêt se termine avant les autres.
    const here = stops.findIndex(isAt);
    if (here >= 0) {
      stops.forEach((_, index) => {
        if (index !== here) rules.push({ first: here + 1, then: index + 1 });
      });
    }
    const points = stops.map((stop) => stop.point);
    try {
      if (stops.length === 1) {
        return { order: [1], method: 'optimize', trip: await this.trip([start, points[0]!], vehicle) };
      }
      const answer = await this.oam.optimize(start, points, vehicle);
      if (respects(answer.order, rules)) return { ...answer, method: 'optimize' };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      this.logger.warn(`optimize : ${error.message}`);
    }

    const matrix = await this.oam.matrix([start, ...points], vehicle);
    if (matrix) {
      const cost = matrix.durations.map((row) => row.map((seconds) => seconds ?? Infinity));
      const order = bestOrder(cost, rules);
      const ordered = [start, ...order.map((stop) => points[stop - 1]!)];
      const trip = await this.trip(ordered, vehicle).catch(() => null);
      return { order, method: 'matrix', trip };
    }
    // Service en panne : un ordre à vol d'oiseau, et aucune durée inventée.
    const all = [start, ...points];
    const cost = all.map((a) => all.map((b) => metersBetween(a, b)));
    return { order: bestOrder(cost, rules), method: 'distance', trip: null };
  }

  /** Entre deux points au même endroit il n'y a pas de route, et rien à parcourir. */
  private async trip(points: Point[], vehicle: VehicleKind): Promise<Trip> {
    if (points.some((point) => metersBetween(point, points[0]!) >= SAME_SPOT_METERS)) {
      return this.oam.trip(points, vehicle);
    }
    return {
      distanceMeters: 0,
      durationSeconds: 0,
      geometry: {
        type: 'LineString',
        coordinates: points.map(({ latitude, longitude }) => [longitude, latitude]),
      },
      legs: points.slice(1).map(() => ({ meters: 0, seconds: 0 })),
      carRoute: false,
    };
  }

  private async write(courierId: string, stops: Stop[], { order, method, trip }: Plan): Promise<void> {
    const ordered = order.map((stop) => stops[stop - 1]!);
    const legs: (Leg | null)[] = ordered.map((_, index) => trip?.legs[index] ?? null);
    const arrivals = arrivalTimes(legs.map((leg) => leg?.seconds ?? null), ordered);
    const values = {
      stops: ordered.map<StoredStop>((stop, index) => ({
        id: stop.id,
        kind: stop.kind,
        orderIds: stop.orders.map((one) => one.id),
        legMeters: legs[index]?.meters ?? null,
        legSeconds: legs[index]?.seconds ?? null,
        arriveAt: arrivals[index]!,
      })),
      route: trip?.geometry ?? null,
      distanceMeters: trip?.distanceMeters ?? null,
      durationSeconds: trip?.durationSeconds ?? null,
      method,
      carRoute: trip?.carRoute ?? false,
      computedAt: new Date(),
    };
    await this.db
      .insert(tours)
      .values({ courierId, ...values })
      .onConflictDoUpdate({ target: tours.courierId, set: values });
  }

  private queue<T>(courierId: string, work: () => Promise<T>): Promise<T> {
    const before = this.queues.get(courierId) ?? Promise.resolve();
    const next = before.catch(() => undefined).then(work);
    this.queues.set(courierId, next);
    void next
      .catch(() => undefined)
      .finally(() => {
        if (this.queues.get(courierId) === next) this.queues.delete(courierId);
      });
    return next;
  }
}

/** Un arrêt par porte, et un seul pour les commandes prises au même commerce. */
function groupStops(rows: OrderRow[]): Stop[] {
  const stops: Stop[] = [];
  for (const order of rows) {
    if (order.status === 'on_the_way') continue;
    const sibling = stops.find(
      (stop) => order.shopId !== null && stop.orders[0]!.shopId === order.shopId,
    );
    if (sibling) sibling.orders.push(order);
    else {
      stops.push({ id: `pickup:${order.id}`, kind: 'pickup', point: order.pickup, orders: [order] });
    }
  }
  for (const order of rows) {
    stops.push({ id: `dropoff:${order.id}`, kind: 'dropoff', point: order.dropoff, orders: [order] });
  }
  return stops;
}

/** Une commande pas encore prise passe par son départ avant son arrivée. */
function precedence(stops: Stop[]): Before[] {
  return stops.flatMap((pickup, first) =>
    pickup.kind !== 'pickup'
      ? []
      : stops.flatMap((stop, then) =>
          stop.kind === 'dropoff' && pickup.orders.some((one) => one.id === stop.orders[0]!.id)
            ? [{ first: first + 1, then: then + 1 }]
            : [],
        ),
  );
}

function isAt({ kind, orders: served }: Pick<Stop, 'kind' | 'orders'>): boolean {
  return served.some((one) => (kind === 'pickup' ? one.atPickupAt : one.atDoorAt) !== null);
}

/** Un colis se paie au départ si l'expéditeur paie. Le reste se paie à la porte. */
function cashAt(kind: Stop['kind'], order: OrderRow): number {
  const atPickup = order.kind !== 'shop' && order.payer === 'sender';
  return atPickup === (kind === 'pickup') ? order.itemsTotal + order.fee : 0;
}

/**
 * Heure d'arrivée à chaque arrêt. Un plat pas encore prêt se fait attendre. Dès
 * qu'une durée manque, la suite n'est plus connue : elle reste vide.
 */
function arrivalTimes(legs: (number | null)[], stops: (Stop | undefined)[]): (string | null)[] {
  let clock: number | null = Date.now();
  return legs.map((seconds, index) => {
    if (clock === null || seconds === null) {
      clock = null;
      return null;
    }
    clock += seconds * 1000;
    const arrival = new Date(clock).toISOString();
    const stop = stops[index];
    if (stop?.kind === 'pickup') {
      for (const { readyAt } of stop.orders) clock = Math.max(clock, readyAt?.getTime() ?? 0);
    }
    clock += STOP_SECONDS * 1000;
    return arrival;
  });
}

const emptyTour = (): Tour => ({
  stops: [],
  route: null,
  distanceMeters: null,
  durationSeconds: null,
  method: 'optimize',
  carRoute: false,
  computedAt: new Date().toISOString(),
});

/** Charge d'un livreur, comptée dans la base : deux acceptations en même temps s'attendent. */
export const carriedLoad = {
  count: sql<number>`(select count(*)::int from ${orders}
    where ${orders.courierId} = ${couriers.userId} and ${orders.status} in ('preparing', 'ready', 'on_the_way'))`,
  weight: sql<number>`(select coalesce(sum(${orders.weightGrams}), 0)::int from ${orders}
    where ${orders.courierId} = ${couriers.userId} and ${orders.status} in ('preparing', 'ready', 'on_the_way'))`,
};
