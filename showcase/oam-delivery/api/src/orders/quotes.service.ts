import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { OrderItem, Place, Quote, Tariff } from '@contract';
import { ApiError } from '../common/api-error.js';
import { fields, spot } from '../common/zod-pipe.js';
import { config } from '../config.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { pointText } from '../db/geo-types.js';
import { products, quotes, shops, tariffs, users } from '../db/schema.js';
import { feeFor } from '../domain/fee.js';
import { metersBetween } from '../domain/geometry.js';
import { openState } from '../domain/hours.js';
import { SIZE_LIMITS, SIZES, sizeOf, vehiclesFor } from '../domain/load.js';
import { OamService } from '../oam/oam.service.js';

const QUOTE_MINUTES = 10;
/** En dessous, il est plus simple d'y aller à pied. */
const TOO_CLOSE_METERS = 40;

export const quoteInput = z.discriminatedUnion(
  'kind',
  [
    z.object({
      kind: z.literal('shop'),
      shopId: fields.id,
      items: z
        .array(z.object({ productId: fields.id, quantity: z.number().int().min(1).max(50) }))
        .min(1, 'Le panier est vide.')
        .max(40),
      dropoff: spot,
    }),
    z.object({
      kind: z.enum(['parcel', 'goods']),
      pickup: spot,
      dropoff: spot,
      size: z.enum(SIZES as [string, ...string[]]).transform((size) => size as (typeof SIZES)[number]),
    }),
  ],
  { error: 'Dites ce qu’il faut livrer.' },
);
type QuoteInput = z.infer<typeof quoteInput>;

type Draft = Pick<
  typeof quotes.$inferInsert,
  'kind' | 'shopId' | 'pickup' | 'pickupNote' | 'items' | 'itemsTotal' | 'size' | 'weightGrams'
> & { shop: Quote['shop'] };

/** Le prix se décide ici, avec le trajet réel. Le téléphone ne fait que le montrer. */
@Injectable()
export class QuotesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly oam: OamService,
  ) {}

  async quote(clientId: string, input: QuoteInput): Promise<Quote> {
    const draft = input.kind === 'shop' ? await this.fromShop(input) : await this.fromPlace(input);
    if (metersBetween(draft.pickup, input.dropoff) < TOO_CLOSE_METERS) {
      throw new ApiError(422, 'SAME_PLACE', 'Le départ et l’arrivée sont au même endroit.');
    }
    const [dropoff, prices] = await Promise.all([
      this.oam.describe(input.dropoff),
      this.db.select().from(tariffs),
    ]);
    const fitting = vehiclesFor(prices, draft.weightGrams);
    if (fitting.length === 0) {
      throw new ApiError(422, 'TOO_HEAVY', 'Aucun véhicule ne porte cette charge.');
    }
    // Un commerce choisit le véhicule d'après le poids ; un expéditeur choisit lui-même.
    const offered = draft.kind === 'shop' ? fitting.slice(0, 1) : fitting.slice(0, 3);
    return this.store(clientId, draft, dropoff, input.dropoff.note, offered);
  }

  private async fromShop({ shopId, items, dropoff }: QuoteInput & { kind: 'shop' }): Promise<Draft> {
    const [found] = await this.db
      .select({
        shop: shops,
        delivers: sql<boolean>`coalesce(st_covers(${shops.zone}, ${pointText(dropoff)}::geography), false)`,
      })
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(and(eq(shops.id, shopId), eq(shops.review, 'approved'), eq(users.suspended, false)));
    if (!found) throw ApiError.notFound('Ce commerce n’est plus là.');
    const { shop, delivers } = found;
    assertOpen(shop);
    if (!delivers) {
      throw new ApiError(422, 'OUT_OF_ZONE', `${shop.name} ne livre pas jusque-là.`, 'dropoff');
    }
    const lines = await this.priceItems(shopId, items);
    const weightGrams = lines.reduce((sum, line) => sum + line.weightGrams * line.quantity, 0);
    return {
      kind: 'shop',
      shopId,
      shop: { id: shop.id, name: shop.name, motif: shop.motif },
      pickup: { ...shop.place, label: shop.name, landmark: shop.place.landmark ?? shop.place.label },
      items: lines.map(({ productId, name, unitPrice, quantity }) => ({
        productId,
        name,
        unitPrice,
        quantity,
      })),
      itemsTotal: lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
      weightGrams,
      size: sizeOf(weightGrams),
    };
  }

  private async fromPlace(input: Exclude<QuoteInput, { kind: 'shop' }>): Promise<Draft> {
    const [fromArea, toArea] = await this.oam.distanceToArea([input.pickup, input.dropoff]);
    const { AREA_MARGIN_METERS } = config();
    if (fromArea! > AREA_MARGIN_METERS || toArea! > AREA_MARGIN_METERS) {
      const field = fromArea! > AREA_MARGIN_METERS ? 'pickup' : 'dropoff';
      throw new ApiError(422, 'OUT_OF_AREA', 'Nous ne livrons pas encore jusque-là.', field);
    }
    return {
      kind: input.kind,
      shop: null,
      pickup: await this.oam.describe(input.pickup),
      pickupNote: input.pickup.note,
      items: [],
      itemsTotal: 0,
      size: input.size,
      weightGrams: SIZE_LIMITS[input.size],
    };
  }

  /** Les prix viennent de la base, jamais du panier envoyé. */
  async priceItems(
    shopId: string,
    items: { productId: string | null; quantity: number }[],
  ): Promise<(OrderItem & { weightGrams: number })[]> {
    const wanted = new Map<string, number>();
    for (const { productId, quantity } of items) {
      if (productId) wanted.set(productId, (wanted.get(productId) ?? 0) + quantity);
    }
    const rows = await this.db
      .select()
      .from(products)
      .where(
        and(
          eq(products.shopId, shopId),
          inArray(products.id, [...wanted.keys()]),
          isNull(products.removedAt),
        ),
      );
    if (rows.length < wanted.size) {
      throw ApiError.conflict('PRODUCT_GONE', 'Un produit du panier n’est plus vendu.');
    }
    const missing = rows.find((product) => !product.available);
    if (missing) throw ApiError.conflict('PRODUCT_GONE', `${missing.name} vient d’être épuisé.`);
    return rows.map((product) => ({
      productId: product.id,
      name: product.name,
      unitPrice: product.price,
      quantity: wanted.get(product.id)!,
      weightGrams: product.weightGrams,
    }));
  }

  private async store(
    clientId: string,
    { shop, ...draft }: Draft,
    dropoff: Place,
    dropoffNote: string | null,
    vehicles: Tariff[],
  ): Promise<Quote> {
    const trips = await Promise.all(
      vehicles.map((tariff) => this.oam.trip([draft.pickup, dropoff], tariff.vehicle)),
    );
    const expiresAt = new Date(Date.now() + QUOTE_MINUTES * 60_000);
    const rows = await this.db
      .insert(quotes)
      .values(
        vehicles.map((tariff, index) => {
          const trip = trips[index]!;
          const { fee, lines } = feeFor(tariff, trip.distanceMeters);
          return {
            ...draft,
            clientId,
            dropoff,
            dropoffNote,
            vehicle: tariff.vehicle,
            distanceMeters: trip.distanceMeters,
            durationSeconds: trip.durationSeconds,
            route: trip.geometry,
            carRoute: trip.carRoute,
            fee,
            feeLines: lines,
            expiresAt,
          };
        }),
      )
      .returning();
    return {
      kind: draft.kind,
      shop,
      pickup: draft.pickup,
      dropoff,
      items: draft.items,
      itemsTotal: draft.itemsTotal,
      weightGrams: draft.weightGrams,
      options: rows
        .map((row) => ({
          id: row.id,
          vehicle: row.vehicle,
          distanceMeters: row.distanceMeters,
          durationSeconds: row.durationSeconds,
          route: row.route,
          fee: row.fee,
          feeLines: row.feeLines,
          total: row.itemsTotal + row.fee,
          carRoute: row.carRoute,
        }))
        .sort((a, b) => a.fee - b.fee),
      expiresAt: expiresAt.toISOString(),
    };
  }
}

export function assertOpen(shop: typeof shops.$inferSelect): void {
  const { open, opensAt } = openState(shop.hours, new Date(), config().SERVICE_TIME_ZONE);
  if (open && !shop.paused) return;
  const back = !open && opensAt ? ` Il rouvre ${opensAt}.` : '';
  throw ApiError.conflict('SHOP_CLOSED', `${shop.name} est fermé pour le moment.${back}`);
}
