import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, ilike, lt, or, sql } from 'drizzle-orm';
import type {
  AdminCourier,
  AdminShop,
  AdminStats,
  AdminUser,
  AuditEntry,
  Order,
  OrderKind,
  OrderRow,
  OrderStatus,
  Page,
  Review,
  Role,
  Tariff,
} from '@contract';
import type { Identity } from '../auth/auth.decorators.js';
import { TokensService } from '../auth/tokens.service.js';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { auditLog, couriers, orders, products, shops, tariffs, users } from '../db/schema.js';
import { addDays, dayIn } from '../domain/local-time.js';
import { LiveService } from '../live/live.service.js';
import { isLive, listOrders, readOrder } from '../orders/order-view.js';
import { audit } from './audit.js';

interface PageInput {
  cursor?: string;
  limit: number;
}

@Injectable()
export class AdminService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly live: LiveService,
    private readonly tokens: TokensService,
  ) {}

  async stats(days: number): Promise<AdminStats> {
    const zone = sql.raw(`'${config().SERVICE_TIME_ZONE}'`);
    const first = addDays(dayIn(config().SERVICE_TIME_ZONE, new Date()), 1 - days);
    const day = sql<string>`to_char(${orders.endedAt} at time zone ${zone}, 'YYYY-MM-DD')`;
    const ended = sql`${day} >= ${first}`;
    const total = sql<number>`count(*)::int`;
    const [byDay, byKind, byArea, byVehicle, [sums], [now], [online], [shopsToReview], [couriersToReview]] =
      await Promise.all([
        this.db
          .select({
            day,
            delivered: sql<number>`count(*) filter (where ${orders.status} = 'delivered')::int`,
            other: sql<number>`count(*) filter (where ${orders.status} <> 'delivered')::int`,
            fees: sql<number>`coalesce(sum(${orders.fee}) filter (where ${orders.status} = 'delivered'), 0)::int`,
          })
          .from(orders)
          .where(ended)
          .groupBy(sql`1`),
        this.db
          .select({ kind: orders.kind, count: total })
          .from(orders)
          .where(ended)
          .groupBy(orders.kind)
          .orderBy(desc(total)),
        this.db
          .select({ area: sql<string>`${orders.dropoff}->>'area'`, count: total })
          .from(orders)
          .where(ended)
          .groupBy(sql`1`)
          .orderBy(desc(total))
          .limit(8),
        this.db
          .select({ vehicle: orders.vehicle, count: total })
          .from(orders)
          .where(ended)
          .groupBy(orders.vehicle)
          .orderBy(desc(total)),
        this.db
          .select({
            sales: sql<number>`coalesce(sum(${orders.itemsTotal}) filter (where ${orders.status} = 'delivered'), 0)::int`,
            median: sql<number | null>`percentile_cont(0.5) within group (order by extract(epoch from ${orders.endedAt} - ${orders.createdAt})) filter (where ${orders.status} = 'delivered')`,
          })
          .from(orders)
          .where(ended),
        this.db
          .select({
            active: total,
            waiting: sql<number>`count(*) filter (where ${orders.search} in ('searching', 'none'))::int`,
          })
          .from(orders)
          .where(isLive),
        this.db.select({ total }).from(couriers).where(eq(couriers.online, true)),
        this.db.select({ total }).from(shops).where(eq(shops.review, 'pending')),
        this.db.select({ total }).from(couriers).where(eq(couriers.review, 'pending')),
      ]);
    const found = new Map(byDay.map((row) => [row.day, row]));
    const filled = Array.from({ length: days }, (_, index) => {
      const date = addDays(first, index);
      return found.get(date) ?? { day: date, delivered: 0, other: 0, fees: 0 };
    });
    const sum = (read: (row: (typeof filled)[number]) => number) =>
      filled.reduce((all, row) => all + read(row), 0);
    return {
      days: filled,
      byKind,
      byArea,
      byVehicle,
      delivered: sum((row) => row.delivered),
      ended: sum((row) => row.delivered + row.other),
      fees: sum((row) => row.fees),
      sales: sums!.sales,
      medianSeconds: sums!.median === null ? null : Math.round(sums!.median),
      now: { ...now!, couriersOnline: online!.total },
      toReview: { shops: shopsToReview!.total, couriers: couriersToReview!.total },
    };
  }

  orders({
    status,
    kind,
    q,
    ...page
  }: PageInput & { status?: OrderStatus; kind?: OrderKind; q?: string }): Promise<Page<OrderRow>> {
    const like = q && `%${escapeLike(q)}%`;
    return listOrders(
      this.db,
      and(
        status && eq(orders.status, status),
        kind && eq(orders.kind, kind),
        like
          ? or(ilike(orders.code, like), ilike(shops.name, like), sql`${orders.dropoff}->>'label' ilike ${like}`)
          : undefined,
      ),
      page,
    );
  }

  /** Les commandes en cours, avec leur livreur : la carte de l'équipe. */
  async liveOrders(admin: Identity): Promise<Order[]> {
    const rows = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(isLive)
      .orderBy(orders.createdAt)
      .limit(100);
    const read = await Promise.all(rows.map(({ id }) => readOrder(this.db, id, admin)));
    return read.filter((order) => order !== null);
  }

  async shops(review?: Review): Promise<AdminShop[]> {
    const rows = await this.db
      .select({
        shop: shops,
        owner: { id: users.id, name: users.name, phone: users.phone },
        products: sql<number>`(select count(*)::int from ${products} where ${products.shopId} = ${shops.id} and ${products.removedAt} is null)`,
      })
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(review && eq(shops.review, review))
      .orderBy(desc(shops.createdAt))
      .limit(300);
    return rows.map(({ shop, owner, products: total }) => ({
      id: shop.id,
      name: shop.name,
      kind: shop.kind,
      motif: shop.motif,
      owner,
      place: shop.place,
      zoneMinutes: shop.zoneMinutes,
      products: total,
      review: shop.review,
      reviewNote: shop.reviewNote,
      createdAt: shop.createdAt.toISOString(),
      demo: shop.demo,
    }));
  }

  async reviewShop(admin: Identity, id: string, review: 'approved' | 'refused', note: string | null) {
    await this.db.transaction(async (tx) => {
      const [shop] = await tx
        .update(shops)
        .set({ review, reviewNote: note })
        .where(eq(shops.id, id))
        .returning({ name: shops.name });
      if (!shop) throw ApiError.notFound('Commerce introuvable.');
      await audit(tx, admin.id, `shop.${review}`, shop.name, note);
    });
  }

  async couriers(review?: Review): Promise<AdminCourier[]> {
    const rows = await this.db
      .select({
        courier: couriers,
        user: users,
        deliveries: sql<number>`(select count(*)::int from ${orders} where ${orders.courierId} = ${couriers.userId} and ${orders.status} = 'delivered')`,
      })
      .from(couriers)
      .innerJoin(users, eq(users.id, couriers.userId))
      .where(review && eq(couriers.review, review))
      .orderBy(desc(couriers.createdAt))
      .limit(300);
    return rows.map(({ courier, user, deliveries }) => ({
      id: user.id,
      name: user.name,
      phone: user.phone,
      vehicle: { kind: courier.vehicle, model: courier.model, plate: courier.plate },
      licence: courier.licence,
      review: courier.review,
      reviewNote: courier.reviewNote,
      online: courier.online,
      position:
        courier.online && courier.position && courier.positionAt
          ? {
              ...courier.position,
              heading: courier.heading,
              speed: courier.speed,
              at: courier.positionAt.toISOString(),
            }
          : null,
      deliveries,
      createdAt: courier.createdAt.toISOString(),
      demo: user.demo,
    }));
  }

  async reviewCourier(
    admin: Identity,
    id: string,
    review: 'approved' | 'refused',
    note: string | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [courier] = await tx
        .update(couriers)
        .set({ review, reviewNote: note, ...(review === 'refused' ? { online: false } : {}) })
        .where(eq(couriers.userId, id))
        .returning({ id: couriers.userId });
      if (!courier) throw ApiError.notFound('Livreur introuvable.');
      const [user] = await tx.select({ name: users.name }).from(users).where(eq(users.id, id));
      await audit(tx, admin.id, `courier.${review}`, user!.name, note);
    });
  }

  async users({ role, q, cursor, limit }: PageInput & { role?: Role; q?: string }): Promise<Page<AdminUser>> {
    const like = q && `%${escapeLike(q)}%`;
    const where = and(
      role && eq(users.role, role),
      like ? or(ilike(users.name, like), ilike(users.phone, `%${escapeLike(q.replace(/\s/g, ''))}%`)) : undefined,
    );
    const [rows, [all]] = await Promise.all([
      this.db
        .select({
          user: users,
          orders: sql<number>`(select count(*)::int from ${orders} where ${orders.clientId} = ${users}.id or ${orders.courierId} = ${users}.id)`,
        })
        .from(users)
        .where(and(where, cursor ? lt(users.createdAt, new Date(cursor)) : undefined))
        .orderBy(desc(users.createdAt))
        .limit(limit + 1),
      this.db.select({ total: count() }).from(users).where(where),
    ]);
    const kept = rows.slice(0, limit);
    return {
      rows: kept.map(({ user, orders: total }) => ({
        id: user.id,
        role: user.role,
        name: user.name,
        phone: user.phone,
        suspended: user.suspended,
        orders: total,
        createdAt: user.createdAt.toISOString(),
        demo: user.demo,
      })),
      next: rows.length > limit ? kept.at(-1)!.user.createdAt.toISOString() : null,
      total: all!.total,
    };
  }

  async suspend(admin: Identity, userId: string, suspended: boolean, reason: string | null) {
    if (userId === admin.id) {
      throw ApiError.conflict('YOURSELF', 'Vous ne pouvez pas suspendre votre propre compte.');
    }
    await this.db.transaction(async (tx) => {
      const [user] = await tx
        .update(users)
        .set({ suspended })
        .where(eq(users.id, userId))
        .returning({ name: users.name });
      if (!user) throw ApiError.notFound('Compte introuvable.');
      if (suspended) {
        await tx.update(couriers).set({ online: false }).where(eq(couriers.userId, userId));
      }
      await audit(tx, admin.id, suspended ? 'user.suspended' : 'user.restored', user.name, reason);
    });
    if (suspended) {
      await this.tokens.revokeUser(userId);
      this.live.disconnect(userId);
    }
  }

  async tariffs(): Promise<Tariff[]> {
    return this.db.select().from(tariffs).orderBy(tariffs.base);
  }

  async setTariff(admin: Identity, tariff: Tariff): Promise<Tariff[]> {
    const { vehicle, ...values } = tariff;
    await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(tariffs).where(eq(tariffs.vehicle, vehicle)).for('update');
      await tx.update(tariffs).set(values).where(eq(tariffs.vehicle, vehicle));
      const changes = (Object.keys(values) as (keyof typeof values)[])
        .filter((key) => before![key] !== values[key])
        .map((key) => `${key} : ${before![key]} → ${values[key]}`);
      if (changes.length) await audit(tx, admin.id, 'tariff.changed', vehicle, changes.join(', '));
    });
    return this.tariffs();
  }

  async audit({ cursor, limit }: PageInput): Promise<Page<AuditEntry>> {
    const [rows, [all]] = await Promise.all([
      this.db
        .select({ entry: auditLog, actor: users.name })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(cursor ? lt(auditLog.at, new Date(cursor)) : undefined)
        .orderBy(desc(auditLog.at))
        .limit(limit + 1),
      this.db.select({ total: count() }).from(auditLog),
    ]);
    const kept = rows.slice(0, limit);
    return {
      rows: kept.map(({ entry, actor }) => ({
        id: entry.id,
        at: entry.at.toISOString(),
        actor,
        action: entry.action,
        target: entry.target,
        details: entry.details,
      })),
      next: rows.length > limit ? kept.at(-1)!.entry.at.toISOString() : null,
      total: all!.total,
    };
  }
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');
