import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Point, Shop, ShopCard, ShopKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { products, shops, users } from '../db/schema.js';
import { nearness, productView, shopCard } from './shop-view.js';

export interface ShopSearch {
  near: Point | null;
  q?: string;
  kind?: ShopKind;
  /** Ne garder que ceux qui livrent à ce point. */
  delivering: boolean;
  open: boolean;
  bounds?: [number, number, number, number];
}

/** Au-delà, une liste ne se lit plus : la recherche ou la carte prend le relais. */
const MOST = 60;

@Injectable()
export class ShopsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Les commerces validés, du plus proche au plus loin. */
  async search({ near, q, kind, delivering, open, bounds }: ShopSearch): Promise<ShopCard[]> {
    const { distanceMeters, delivers } = nearness(near);
    const filters: (SQL | undefined)[] = [
      eq(shops.review, 'approved'),
      eq(users.suspended, false),
      kind && eq(shops.kind, kind),
      delivering && near ? sql`${delivers}` : undefined,
      bounds &&
        sql`${shops.position} && st_makeenvelope(${bounds[0]}, ${bounds[1]}, ${bounds[2]}, ${bounds[3]}, 4326)::geography`,
    ];
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      filters.push(
        or(
          ilike(shops.name, like),
          ilike(shops.description, like),
          sql`${shops.place}->>'label' ilike ${like}`,
          sql`exists (select 1 from ${products} where ${products.shopId} = ${shops.id}
            and ${products.removedAt} is null and ${products.name} ilike ${like})`,
        ),
      );
    }
    const rows = await this.db
      .select({ shop: shops, distanceMeters, delivers })
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(and(...filters))
      .orderBy(near ? asc(distanceMeters) : asc(shops.name))
      .limit(MOST);
    const cards = rows.map(({ shop, ...near }) => shopCard(shop, near));
    // À distance égale près, un commerce fermé n'aide personne à midi.
    return open ? cards.filter((card) => card.open) : cards.sort((a, b) => Number(b.open) - Number(a.open));
  }

  async read(shopId: string, near: Point | null): Promise<Shop> {
    const [found] = await this.db
      .select({ shop: shops, ...nearness(near) })
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(and(eq(shops.id, shopId), eq(shops.review, 'approved'), eq(users.suspended, false)));
    if (!found) throw ApiError.notFound('Ce commerce n’est plus là.');
    const { shop, ...where } = found;
    return { ...shopCard(shop, where), hours: shop.hours, products: await this.productsOf(shopId) };
  }

  async productsOf(shopId: string) {
    const rows = await this.db
      .select()
      .from(products)
      .where(and(eq(products.shopId, shopId), isNull(products.removedAt)))
      .orderBy(asc(products.rank));
    return rows.map(productView);
  }
}
