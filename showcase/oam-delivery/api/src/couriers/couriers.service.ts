import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { CourierState, Earnings, OrderRow, Page, Point } from '@contract';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { couriers, orders, shops, tariffs } from '../db/schema.js';
import { addDays, dayIn, mondayOf } from '../domain/local-time.js';
import { LiveService } from '../live/live.service.js';
import { OamService } from '../oam/oam.service.js';
import { listOrders } from '../orders/order-view.js';
import { notReviewed } from '../orders/orders.service.js';
import { carriedLoad, ToursService } from './tours.service.js';

const DAYS = 14;

@Injectable()
export class CouriersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tours: ToursService,
    private readonly oam: OamService,
    private readonly live: LiveService,
  ) {}

  async state(courierId: string): Promise<CourierState> {
    const [row] = await this.db
      .select({
        courier: couriers,
        maxOrders: tariffs.maxOrders,
        maxWeightGrams: tariffs.maxWeightGrams,
        carriedOrders: carriedLoad.count,
        carriedWeightGrams: carriedLoad.weight,
      })
      .from(couriers)
      .innerJoin(tariffs, eq(tariffs.vehicle, couriers.vehicle))
      .where(eq(couriers.userId, courierId));
    if (!row) throw ApiError.notFound();
    const { courier, ...load } = row;
    return {
      review: courier.review,
      reviewNote: courier.reviewNote,
      vehicle: { kind: courier.vehicle, model: courier.model, plate: courier.plate },
      online: courier.online,
      ...load,
    };
  }

  async setOnline(courierId: string, online: boolean, position: Point | null): Promise<CourierState> {
    const now = await this.state(courierId);
    if (online && now.review !== 'approved') throw notReviewed();
    if (!online && now.carriedOrders > 0) {
      throw ApiError.conflict('STILL_CARRYING', 'Terminez vos livraisons avant de vous arrêter.');
    }
    const [row] = await this.db
      .update(couriers)
      .set({ online, ...(position ? { position, positionAt: new Date() } : {}) })
      .where(eq(couriers.userId, courierId))
      .returning();
    this.live.fleet({
      id: courierId,
      online,
      position: row!.position
        ? {
            ...row!.position,
            heading: row!.heading,
            speed: row!.speed,
            at: (row!.positionAt ?? new Date()).toISOString(),
          }
        : null,
    });
    return this.state(courierId);
  }

  /** Le trajet guidé vers un arrêt de la tournée, et nulle part ailleurs. */
  async navigation(courierId: string, stopId: string, from: Point) {
    const { stops } = await this.tours.read(courierId);
    const stop = stops.find((one) => one.id === stopId);
    if (!stop) throw ApiError.notFound('Cet arrêt n’est plus dans votre tournée.');
    const { vehicle } = await this.state(courierId);
    return this.oam.navigation(from, stop.place, vehicle.kind, stop.place.label);
  }

  history(courierId: string, page: { cursor?: string; limit: number }): Promise<Page<OrderRow>> {
    return listOrders(
      this.db,
      and(eq(orders.courierId, courierId), sql`${orders.endedAt} is not null`),
      page,
    );
  }

  async earnings(courierId: string): Promise<Earnings> {
    const zone = config().SERVICE_TIME_ZONE;
    const today = dayIn(zone, new Date());
    const first = addDays(today, 1 - DAYS);
    const day = sql<string>`to_char(${orders.endedAt} at time zone ${sql.raw(`'${zone}'`)}, 'YYYY-MM-DD')`;
    const [rows, owed] = await Promise.all([
      this.db
        .select({
          day,
          amount: sql<number>`sum(${orders.fee})::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.courierId, courierId),
            eq(orders.status, 'delivered'),
            sql`${day} >= ${first}`,
          ),
        )
        .groupBy(day),
      this.db
        .select({
          shopId: shops.id,
          shopName: shops.name,
          amount: sql<number>`sum(${orders.itemsTotal})::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .innerJoin(shops, eq(shops.id, orders.shopId))
        .where(
          and(
            eq(orders.courierId, courierId),
            eq(orders.status, 'delivered'),
            isNull(orders.cashSettledAt),
          ),
        )
        .groupBy(shops.id, shops.name)
        .orderBy(shops.name),
    ]);
    const byDay = new Map(rows.map((row) => [row.day, row]));
    const days = Array.from({ length: DAYS }, (_, index) => {
      const date = addDays(first, index);
      const found = byDay.get(date);
      return { day: date, amount: found?.amount ?? 0, count: found?.count ?? 0 };
    });
    const monday = mondayOf(today);
    const sum = (kept: typeof days) => ({
      amount: kept.reduce((total, one) => total + one.amount, 0),
      count: kept.reduce((total, one) => total + one.count, 0),
    });
    return {
      today: sum(days.slice(-1)),
      week: sum(days.filter((one) => one.day >= monday)),
      days,
      owed,
    };
  }
}
