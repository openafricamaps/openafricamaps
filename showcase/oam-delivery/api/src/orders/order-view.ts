import { and, asc, count, desc, eq, inArray, lt, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Order, OrderRow, Page, Place, Role } from '@contract';
import type { Database, Transaction } from '../db/client.js';
import { couriers, orderEvents, orders, shops, tours, users } from '../db/schema.js';
import { isOver } from '../domain/order-state.js';

export interface Viewer {
  id: string;
  role: Role;
}

const clientUser = alias(users, 'client_user');
const courierUser = alias(users, 'courier_user');

/**
 * Une commande, telle que cette personne a le droit de la voir. `null` si elle
 * n'a rien à y faire : l'API répond alors « introuvable », sans confirmer qu'elle
 * existe.
 */
export async function readOrder(
  db: Database | Transaction,
  orderId: string,
  viewer: Viewer,
): Promise<Order | null> {
  const [row] = await db
    .select({
      order: orders,
      client: { id: clientUser.id, name: clientUser.name, phone: clientUser.phone },
      shop: { id: shops.id, name: shops.name, phone: shops.phone, motif: shops.motif, ownerId: shops.ownerId },
      courier: couriers,
      courierName: courierUser.name,
      courierPhone: courierUser.phone,
      tour: { stops: tours.stops },
    })
    .from(orders)
    .innerJoin(clientUser, eq(clientUser.id, orders.clientId))
    .leftJoin(shops, eq(shops.id, orders.shopId))
    .leftJoin(couriers, eq(couriers.userId, orders.courierId))
    .leftJoin(courierUser, eq(courierUser.id, orders.courierId))
    .leftJoin(tours, eq(tours.courierId, orders.courierId))
    .where(eq(orders.id, orderId));
  if (!row) return null;

  const { order, client, shop, courier, tour } = row;
  const allowed: Record<Role, boolean> = {
    client: order.clientId === viewer.id,
    merchant: shop?.ownerId === viewer.id,
    courier: order.courierId === viewer.id,
    admin: true,
  };
  if (!allowed[viewer.role]) return null;

  const [events, deliveries] = await Promise.all([
    db
      .select({ type: orderEvents.type, at: orderEvents.at })
      .from(orderEvents)
      .where(eq(orderEvents.orderId, orderId))
      .orderBy(asc(orderEvents.id)),
    courier ? deliveriesOf(db, courier.userId) : 0,
  ]);

  const live = !isOver(order.status);
  const isAdmin = viewer.role === 'admin';
  /** Les numéros ne servent que pendant la livraison. */
  const phone = (number: string | null | undefined) => (live || isAdmin ? (number ?? null) : null);
  // Le commerçant n'a besoin que du quartier. Le livreur aussi, une fois la remise faite.
  const vague = viewer.role === 'merchant' || (viewer.role === 'courier' && !live);
  const stopIndex = tour?.stops.findIndex((stop) => stop.id === `dropoff:${order.id}`) ?? -1;
  const arriveAt = tour?.stops[stopIndex]?.arriveAt;

  return {
    id: order.id,
    code: order.code,
    kind: order.kind,
    status: order.status,
    search: order.search,
    shop: shop && { id: shop.id, name: shop.name, motif: shop.motif, phone: phone(shop.phone) },
    client: { ...client, phone: viewer.role === 'client' ? client.phone : phone(client.phone) },
    recipient:
      order.recipientName && order.recipientPhone && !vague
        ? { name: order.recipientName, phone: order.recipientPhone }
        : null,
    pickup: order.pickup,
    pickupNote: order.pickupNote,
    dropoff: vague ? blur(order.dropoff) : order.dropoff,
    dropoffNote: vague ? null : order.dropoffNote,
    contents: order.contents,
    size: order.size,
    weightGrams: order.weightGrams,
    vehicle: order.vehicle,
    items: order.items,
    itemsTotal: order.itemsTotal,
    fee: order.fee,
    total: order.itemsTotal + order.fee,
    payer: order.payer,
    distanceMeters: order.distanceMeters,
    durationSeconds: order.durationSeconds,
    // Le bout du trajet, c'est la porte du client.
    route: vague ? { type: 'LineString', coordinates: [] } : order.route,
    carRoute: order.carRoute,
    courier: courier && {
      id: courier.userId,
      name: row.courierName!,
      phone: phone(row.courierPhone),
      vehicle: courier.vehicle,
      model: courier.model,
      plate: courier.plate,
      deliveries,
      simulated: courier.simulated,
    },
    courierPosition:
      live && courier?.position && courier.positionAt
        ? {
            ...courier.position,
            heading: courier.heading,
            speed: courier.speed,
            at: courier.positionAt.toISOString(),
          }
        : null,
    courierArrived:
      order.status === 'on_the_way' ? order.atDoorAt !== null : live && order.atPickupAt !== null,
    eta: live && arriveAt ? { arriveAt, stopsBefore: stopIndex } : null,
    handoverCode: viewer.role === 'client' && live ? order.handoverCode : null,
    prepMinutes: order.prepMinutes,
    readyAt: order.readyAt?.toISOString() ?? null,
    reason: order.reason,
    cashSettled: order.cashSettledAt !== null,
    events: events.map((event) => ({ type: event.type, at: event.at.toISOString() })),
    createdAt: order.createdAt.toISOString(),
    endedAt: order.endedAt?.toISOString() ?? null,
    demo: order.demo,
  };
}

/** Le quartier, à un kilomètre près. */
function blur({ latitude, longitude, area }: Place): Place {
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    latitude: round(latitude),
    longitude: round(longitude),
    label: area,
    area,
    landmark: null,
    plusCode: null,
  };
}

async function deliveriesOf(db: Database | Transaction, courierId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(orders)
    .where(and(eq(orders.courierId, courierId), eq(orders.status, 'delivered')));
  return row!.total;
}

const KIND_TITLES = { shop: 'Commande', parcel: 'Colis', goods: 'Marchandise' } as const;

/** « Riz au gras ×2, Bissap », ou ce que la personne a écrit pour un colis. */
export function contentsOf(order: Pick<Order, 'items' | 'contents' | 'kind'>): string {
  if (order.items.length === 0) return order.contents ?? KIND_TITLES[order.kind];
  return order.items
    .map(({ name, quantity }) => (quantity > 1 ? `${name} ×${quantity}` : name))
    .join(', ');
}

/** Une page de commandes, de la plus récente à la plus ancienne. */
export async function listOrders(
  db: Database,
  where: SQL | undefined,
  { cursor, limit }: { cursor?: string; limit: number },
): Promise<Page<OrderRow>> {
  const [rows, [all]] = await Promise.all([
    db
      .select({ order: orders, shopName: shops.name, motif: shops.motif })
      .from(orders)
      .leftJoin(shops, eq(shops.id, orders.shopId))
      .where(and(where, cursor ? lt(orders.createdAt, new Date(cursor)) : undefined))
      .orderBy(desc(orders.createdAt))
      .limit(limit + 1),
    db.select({ total: count() }).from(orders).leftJoin(shops, eq(shops.id, orders.shopId)).where(where),
  ]);
  const more = rows.length > limit;
  const kept = rows.slice(0, limit);
  return {
    rows: kept.map(({ order, shopName, motif }) => ({
      id: order.id,
      code: order.code,
      kind: order.kind,
      status: order.status,
      title: shopName ?? order.contents ?? KIND_TITLES[order.kind],
      motif: motif ?? 'parcel',
      dropoffLabel: order.dropoff.label,
      itemsTotal: order.itemsTotal,
      fee: order.fee,
      total: order.itemsTotal + order.fee,
      createdAt: order.createdAt.toISOString(),
      endedAt: order.endedAt?.toISOString() ?? null,
      demo: order.demo,
    })),
    next: more ? kept.at(-1)!.order.createdAt.toISOString() : null,
    total: all!.total,
  };
}

export const LIVE_STATUSES = ['placed', 'preparing', 'ready', 'on_the_way'] as const;
export const isLive = inArray(orders.status, [...LIVE_STATUSES]);
