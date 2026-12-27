import { sql, type SQL } from 'drizzle-orm';
import type { Point, Product, ShopCard } from '@contract';
import { config } from '../config.js';
import { pointText } from '../db/geo-types.js';
import { products, shops } from '../db/schema.js';
import { openState } from '../domain/hours.js';

type ShopRow = typeof shops.$inferSelect;
type ProductRow = typeof products.$inferSelect;

/** Distance au point demandé, et réponse à « est-ce que ça livre ici ? ». */
export function nearness(near: Point | null): {
  distanceMeters: SQL<number | null>;
  delivers: SQL<boolean | null>;
} {
  if (!near) return { distanceMeters: sql`null::int`, delivers: sql`null::boolean` };
  const point = sql`${pointText(near)}::geography`;
  return {
    distanceMeters: sql<number>`round(st_distance(${shops.position}, ${point}))::int`,
    delivers: sql<boolean>`coalesce(st_covers(${shops.zone}, ${point}), false)`,
  };
}

export function shopCard(
  shop: ShopRow,
  near: { distanceMeters: number | null; delivers: boolean | null } = {
    distanceMeters: null,
    delivers: null,
  },
  at = new Date(),
): ShopCard {
  const { open, closesAt, opensAt } = openState(shop.hours, at, config().SERVICE_TIME_ZONE);
  return {
    id: shop.id,
    name: shop.name,
    kind: shop.kind,
    motif: shop.motif,
    description: shop.description,
    place: shop.place,
    open: open && !shop.paused,
    paused: shop.paused,
    closesAt,
    opensAt,
    prepMinutes: shop.prepMinutes,
    distanceMeters: near.distanceMeters,
    delivers: near.delivers,
    demo: shop.demo,
  };
}

export function productView(product: ProductRow): Product {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    price: product.price,
    section: product.section,
    weightGrams: product.weightGrams,
    available: product.available,
    motif: product.motif,
    photo: product.imageId ? `/images/${product.imageId}` : null,
  };
}
