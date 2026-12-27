import { Controller, Delete, Get, HttpCode, Patch, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import type { Motif, Order, OrderRow, OwnShop, Page, Product, Sales } from '@contract';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import { fields, Filter, Id, Input, maybe, page, spot, words } from '../common/zod-pipe.js';
import { shopKind } from '../db/schema.js';
import { OrdersService } from '../orders/orders.service.js';
import { MerchantService } from './merchant.service.js';

export const MOTIFS = [
  'rice', 'to', 'grill', 'fish', 'attieke', 'stew', 'bread', 'cake', 'juice', 'milk', 'eggs',
  'tomato', 'onion', 'mango', 'plantain', 'greens', 'sack', 'oil', 'soap', 'cement', 'tools', 'parcel',
] as const satisfies readonly Motif[];

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Écrivez l’heure comme 08:30.');
const hours = z
  .array(z.array(z.object({ from: clock, to: clock })).max(3))
  .length(7, 'Il faut sept jours.');
const motif = z.enum(MOTIFS, { error: 'Choisissez une image.' });

const shop = z.object({
  name: words('Le nom du commerce', 60, 2),
  kind: z.enum(shopKind.enumValues, { error: 'Choisissez un type de commerce.' }),
  motif,
  description: maybe('La description', 160),
  phone: fields.phone,
  spot,
  hours,
  prepMinutes: z.number().int().min(0).max(180),
  zoneMinutes: z.number().int().min(5).max(40),
});
const paused = z.object({ paused: z.boolean() });
const product = z.object({
  name: words('Le nom du produit', 60, 2),
  description: maybe('La description', 160),
  price: z.number({ error: 'Le prix manque.' }).int().min(0).max(10_000_000),
  section: words('Le rayon', 30, 2),
  weightGrams: z.number().int().min(0).max(1_500_000),
  motif,
  available: z.boolean().default(true),
});
const available = z.object({ available: z.boolean() });
const accept = z.object({ prepMinutes: z.number().int().min(0).max(180) });
const refuse = z.object({ reason: words('La raison', 200, 2) });
const sales = z.object({
  days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30)])).default(7),
});
const history = page.extend({
  owed: z
    .enum(['0', '1'])
    .default('0')
    .transform((value) => value === '1'),
});

@Roles('merchant')
@Controller('merchant')
export class MerchantController {
  constructor(
    private readonly merchant: MerchantService,
    private readonly orders: OrdersService,
  ) {}

  @Get('shop')
  async shop(@CurrentUser() user: Identity): Promise<{ shop: OwnShop | null }> {
    return { shop: await this.merchant.shop(user) };
  }

  @Put('shop')
  save(@CurrentUser() user: Identity, @Input(shop) input: z.infer<typeof shop>): Promise<OwnShop> {
    return this.merchant.save(user, input);
  }

  @Put('shop/paused')
  pause(
    @CurrentUser() user: Identity,
    @Input(paused) input: z.infer<typeof paused>,
  ): Promise<OwnShop> {
    return this.merchant.pause(user, input.paused);
  }

  @Post('products')
  add(
    @CurrentUser() user: Identity,
    @Input(product) input: z.infer<typeof product>,
  ): Promise<Product> {
    return this.merchant.addProduct(user, input);
  }

  @Put('products/:id')
  change(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(product) input: z.infer<typeof product>,
  ): Promise<Product> {
    return this.merchant.changeProduct(user, id, input);
  }

  @Patch('products/:id/available')
  available(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(available) input: z.infer<typeof available>,
  ): Promise<Product> {
    return this.merchant.changeProduct(user, id, input);
  }

  @HttpCode(204)
  @Delete('products/:id')
  async remove(@CurrentUser() user: Identity, @Id() id: string): Promise<void> {
    await this.merchant.changeProduct(user, id, { removedAt: new Date() });
  }

  /** La photo elle-même, en corps de la requête, avec son type `image/…`. */
  @Put('products/:id/photo')
  photo(@CurrentUser() user: Identity, @Id() id: string, @Req() request: Request): Promise<Product> {
    if (!Buffer.isBuffer(request.body)) {
      throw new ApiError(400, 'BAD_IMAGE', 'Envoyez une photo JPEG, PNG ou WebP.', 'photo');
    }
    return this.merchant.setPhoto(user, id, request.body);
  }

  @Delete('products/:id/photo')
  removePhoto(@CurrentUser() user: Identity, @Id() id: string): Promise<Product> {
    return this.merchant.setPhoto(user, id, null);
  }

  @Get('orders/live')
  live(@CurrentUser() user: Identity): Promise<Order[]> {
    return this.merchant.live(user);
  }

  @Get('orders')
  history(
    @CurrentUser() user: Identity,
    @Filter(history) at: z.infer<typeof history>,
  ): Promise<Page<OrderRow>> {
    return this.merchant.history(user, at);
  }

  @Get('orders/:id')
  read(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.read(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/accept')
  accept(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(accept) input: z.infer<typeof accept>,
  ): Promise<Order> {
    return this.orders.accept(id, user, input.prepMinutes);
  }

  @HttpCode(200)
  @Post('orders/:id/refuse')
  refuse(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(refuse) input: z.infer<typeof refuse>,
  ): Promise<Order> {
    return this.orders.refuse(id, user, input.reason);
  }

  @HttpCode(200)
  @Post('orders/:id/ready')
  ready(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.ready(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/search')
  searchAgain(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.searchAgain(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/settle')
  settle(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.settle(id, user);
  }

  @Get('sales')
  sales(@CurrentUser() user: Identity, @Filter(sales) input: z.infer<typeof sales>): Promise<Sales> {
    return this.merchant.sales(user, input.days);
  }
}
