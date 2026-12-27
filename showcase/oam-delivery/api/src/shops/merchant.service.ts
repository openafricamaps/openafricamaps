import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Hours, Motif, Order, OrderRow, OwnShop, Page, Product, Sales, ShopKind } from '@contract';
import { audit } from '../admin/audit.js';
import type { Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import type { Spot } from '../common/zod-pipe.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { images, orders, products, shops } from '../db/schema.js';
import { metersBetween } from '../domain/geometry.js';
import { addDays, dayIn } from '../domain/local-time.js';
import { ImagesService } from '../images/images.service.js';
import { OamService } from '../oam/oam.service.js';
import { isLive, listOrders, readOrder } from '../orders/order-view.js';
import { productView, shopCard } from './shop-view.js';
import { ShopsService } from './shops.service.js';

const MOST_PRODUCTS = 200;

export interface ShopInput {
  name: string;
  kind: ShopKind;
  motif: Motif;
  description: string | null;
  phone: string;
  spot: Spot;
  hours: Hours;
  prepMinutes: number;
  zoneMinutes: number;
}
export type ProductInput = Pick<
  Product,
  'name' | 'description' | 'price' | 'section' | 'weightGrams' | 'motif' | 'available'
>;

/** Tout part du compte connecté : l'identifiant d'un autre commerce n'est jamais lu. */
@Injectable()
export class MerchantService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly shops: ShopsService,
    private readonly images: ImagesService,
    private readonly oam: OamService,
  ) {}

  async shop(owner: Identity): Promise<OwnShop | null> {
    const shop = await this.find(owner);
    if (!shop) return null;
    return {
      ...shopCard(shop),
      hours: shop.hours,
      products: await this.shops.productsOf(shop.id),
      review: shop.review,
      reviewNote: shop.reviewNote,
      phone: shop.phone,
      zoneMinutes: shop.zoneMinutes,
      zone: shop.zone,
    };
  }

  /** Crée l'établissement, ou le modifie. La zone est refaite si le lieu ou le temps change. */
  async save(owner: Identity, { spot, ...input }: ShopInput): Promise<OwnShop> {
    const before = await this.find(owner);
    const moved = !before || metersBetween(before.position, spot) > 1 || before.place.label !== spot.name;
    const newZone = moved || !before.zone || before.zoneMinutes !== input.zoneMinutes;
    const [place, zone] = await Promise.all([
      moved ? this.oam.describe(spot) : before.place,
      newZone ? this.oam.zone(spot, input.zoneMinutes) : before.zone,
    ]);
    const values = {
      ...input,
      place,
      zone,
      position: { latitude: spot.latitude, longitude: spot.longitude },
    };
    await this.db.transaction(async (tx) => {
      if (before) {
        await tx
          .update(shops)
          // Un dossier refusé, une fois corrigé, revient dans la file.
          .set({ ...values, review: before.review === 'refused' ? 'pending' : before.review })
          .where(eq(shops.id, before.id));
      } else {
        await tx.insert(shops).values({ ...values, ownerId: owner.id }).onConflictDoNothing();
        await audit(tx, owner.id, 'shop.created', input.name);
      }
    });
    return (await this.shop(owner))!;
  }

  async pause(owner: Identity, paused: boolean): Promise<OwnShop> {
    const shop = await this.mine(owner);
    await this.db.update(shops).set({ paused }).where(eq(shops.id, shop.id));
    return (await this.shop(owner))!;
  }

  async addProduct(owner: Identity, input: ProductInput): Promise<Product> {
    const shop = await this.mine(owner);
    const existing = await this.shops.productsOf(shop.id);
    if (existing.length >= MOST_PRODUCTS) {
      throw ApiError.conflict('TOO_MANY_PRODUCTS', `${MOST_PRODUCTS} produits au plus.`);
    }
    const [row] = await this.db.insert(products).values({ ...input, shopId: shop.id }).returning();
    return productView(row!);
  }

  async changeProduct(
    owner: Identity,
    productId: string,
    changes: Partial<ProductInput> & { imageId?: string | null; removedAt?: Date },
  ): Promise<Product> {
    const shop = await this.mine(owner);
    const [row] = await this.db
      .update(products)
      .set(changes)
      .where(
        and(eq(products.id, productId), eq(products.shopId, shop.id), isNull(products.removedAt)),
      )
      .returning();
    if (!row) throw ApiError.notFound('Produit introuvable.');
    return productView(row);
  }

  async setPhoto(owner: Identity, productId: string, upload: Buffer | null): Promise<Product> {
    const shop = await this.mine(owner);
    const imageId = upload ? await this.images.save(shop.id, upload) : null;
    const product = await this.changeProduct(owner, productId, { imageId });
    // L'ancienne photo ne sert plus à personne.
    await this.db
      .delete(images)
      .where(
        and(
          eq(images.shopId, shop.id),
          sql`not exists (select 1 from ${products} where ${products.imageId} = ${images}.id)`,
        ),
      );
    return product;
  }

  /** Les commandes en cours, la plus ancienne d'abord : c'est la suivante à préparer. */
  async live(owner: Identity): Promise<Order[]> {
    const shop = await this.mine(owner);
    const rows = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.shopId, shop.id), isLive))
      .orderBy(asc(orders.createdAt));
    const read = await Promise.all(rows.map(({ id }) => readOrder(this.db, id, owner)));
    return read.filter((order) => order !== null);
  }

  async history(
    owner: Identity,
    { owed, ...page }: { cursor?: string; limit: number; owed: boolean },
  ): Promise<Page<OrderRow>> {
    const shop = await this.mine(owner);
    return listOrders(
      this.db,
      and(
        eq(orders.shopId, shop.id),
        sql`${orders.endedAt} is not null`,
        owed ? and(eq(orders.status, 'delivered'), isNull(orders.cashSettledAt)) : undefined,
      ),
      page,
    );
  }

  async sales(owner: Identity, days: number): Promise<Sales> {
    const shop = await this.mine(owner);
    const zone = sql.raw(`'${config().SERVICE_TIME_ZONE}'`);
    const first = addDays(dayIn(config().SERVICE_TIME_ZONE, new Date()), 1 - days);
    const local = sql`(${orders.endedAt} at time zone ${zone})`;
    const kept = and(
      eq(orders.shopId, shop.id),
      sql`to_char(${local}, 'YYYY-MM-DD') >= ${first}`,
    );
    const sold = and(kept, eq(orders.status, 'delivered'));
    const [byDay, byProduct, byHour, [prep], [refused], [owed]] = await Promise.all([
      this.db
        .select({
          day: sql<string>`to_char(${local}, 'YYYY-MM-DD')`,
          amount: sql<number>`sum(${orders.itemsTotal})::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .where(sold)
        .groupBy(sql`1`),
      this.db.execute<{ name: string; quantity: number; amount: number }>(sql`
        select line->>'name' as name,
          sum((line->>'quantity')::int)::int as quantity,
          sum((line->>'quantity')::int * (line->>'unitPrice')::int)::int as amount
        from ${orders}, jsonb_array_elements(${orders.items}) as line
        where ${sold} group by 1 order by 3 desc limit 8`),
      this.db
        .select({
          hour: sql<number>`extract(hour from ${local})::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .where(sold)
        .groupBy(sql`1`),
      this.db
        .select({
          seconds: sql<number | null>`avg(extract(epoch from ${orders.readyAt} - ${orders.acceptedAt}))::int`,
        })
        .from(orders)
        .where(sold),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(orders)
        .where(and(kept, eq(orders.status, 'refused'))),
      this.db
        .select({ amount: sql<number>`coalesce(sum(${orders.itemsTotal}), 0)::int` })
        .from(orders)
        .where(
          and(
            eq(orders.shopId, shop.id),
            eq(orders.status, 'delivered'),
            isNull(orders.cashSettledAt),
          ),
        ),
    ]);
    const found = new Map(byDay.map((row) => [row.day, row]));
    const hours = Array.from({ length: 24 }, () => 0);
    for (const { hour, count } of byHour) hours[hour] = count;
    const amount = byDay.reduce((total, row) => total + row.amount, 0);
    const count = byDay.reduce((total, row) => total + row.count, 0);
    return {
      days: Array.from({ length: days }, (_, index) => {
        const day = addDays(first, index);
        return { day, amount: found.get(day)?.amount ?? 0, count: found.get(day)?.count ?? 0 };
      }),
      products: byProduct.rows,
      hours,
      amount,
      count,
      average: count ? Math.round(amount / count) : 0,
      refused: refused!.count,
      prepSeconds: prep!.seconds,
      owed: owed!.amount,
    };
  }

  private async find(owner: Identity) {
    const [shop] = await this.db.select().from(shops).where(eq(shops.ownerId, owner.id));
    return shop;
  }

  private async mine(owner: Identity) {
    const shop = await this.find(owner);
    if (!shop) throw ApiError.conflict('NO_SHOP', 'Décrivez d’abord votre commerce.');
    return shop;
  }
}
