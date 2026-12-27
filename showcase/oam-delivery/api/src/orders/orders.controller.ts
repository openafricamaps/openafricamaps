import { Controller, Delete, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Address, Order, OrderRow, Page, Quote } from '@contract';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import { fields, Filter, Id, Input, maybe, page, spot, words } from '../common/zod-pipe.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { addresses } from '../db/schema.js';
import { OamService } from '../oam/oam.service.js';
import { OrdersService } from './orders.service.js';
import { quoteInput, QuotesService } from './quotes.service.js';

const order = z.object({
  quoteId: fields.id,
  recipient: z
    .object({ name: fields.name, phone: fields.phone })
    .nullish()
    .transform((person) => person ?? null),
  contents: maybe('Le contenu', 120),
  payer: z.enum(['sender', 'recipient']).default('recipient'),
});
const cancel = z.object({ reason: maybe('La raison', 200) });
const address = spot.extend({ label: words('Le nom de l’adresse', 40) });
const MOST_ADDRESSES = 20;

@Roles('client')
@Controller()
export class OrdersController {
  constructor(
    private readonly quotes: QuotesService,
    private readonly orders: OrdersService,
    private readonly oam: OamService,
    @Inject(DB) private readonly db: Database,
  ) {}

  @Post('quotes')
  quote(
    @CurrentUser() user: Identity,
    @Input(quoteInput) input: z.infer<typeof quoteInput>,
  ): Promise<Quote> {
    return this.quotes.quote(user.id, input);
  }

  @Post('orders')
  create(@CurrentUser() user: Identity, @Input(order) input: z.infer<typeof order>): Promise<Order> {
    return this.orders.create(user, input);
  }

  @Get('orders')
  list(
    @CurrentUser() user: Identity,
    @Filter(page) at: z.infer<typeof page>,
  ): Promise<Page<OrderRow>> {
    return this.orders.list(user, at);
  }

  @Get('orders/active')
  active(@CurrentUser() user: Identity): Promise<Order[]> {
    return this.orders.active(user);
  }

  @Get('orders/:id')
  read(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.read(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/cancel')
  cancel(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(cancel) input: z.infer<typeof cancel>,
  ): Promise<Order> {
    return this.orders.cancel(id, user, input.reason);
  }

  @HttpCode(200)
  @Post('orders/:id/search')
  searchAgain(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.searchAgain(id, user);
  }

  // Le carnet d'adresses

  @Get('addresses')
  async addresses(@CurrentUser() user: Identity): Promise<Address[]> {
    const rows = await this.db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, user.id))
      .orderBy(asc(addresses.createdAt));
    return rows.map(({ id, label, place, note }) => ({ id, label, place, note }));
  }

  @Post('addresses')
  async addAddress(
    @CurrentUser() user: Identity,
    @Input(address) input: z.infer<typeof address>,
  ): Promise<Address> {
    const [kept] = await this.db
      .select({ total: count() })
      .from(addresses)
      .where(eq(addresses.userId, user.id));
    if (kept!.total >= MOST_ADDRESSES) {
      throw ApiError.conflict('TOO_MANY_ADDRESSES', 'Effacez une adresse avant d’en ajouter une.');
    }
    const [row] = await this.db
      .insert(addresses)
      .values({
        userId: user.id,
        label: input.label,
        place: await this.oam.describe(input),
        note: input.note,
      })
      .returning();
    const { id, label, place, note } = row!;
    return { id, label, place, note };
  }

  @HttpCode(204)
  @Delete('addresses/:id')
  async removeAddress(@CurrentUser() user: Identity, @Id() id: string): Promise<void> {
    await this.db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, user.id)));
  }
}
