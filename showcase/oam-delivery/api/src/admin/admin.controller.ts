import { Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { Filter, Id, Input, maybe, page, words } from '../common/zod-pipe.js';
import { orderKind, orderStatus, review as reviews, role } from '../db/schema.js';
import { VEHICLES } from '../domain/load.js';
import { OrdersService } from '../orders/orders.service.js';
import { AdminService } from './admin.service.js';

const text = z.string().trim().max(60).optional();
const stats = z.object({
  days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30)])).default(30),
});
const orderFilter = page.extend({
  status: z.enum(orderStatus.enumValues).optional(),
  kind: z.enum(orderKind.enumValues).optional(),
  q: text,
});
const userFilter = page.extend({ role: z.enum(role.enumValues).optional(), q: text });
const reviewFilter = z.object({ review: z.enum(reviews.enumValues).optional() });
const reason = z.object({ reason: words('La raison', 200, 3) });
/** Un refus s'explique : la personne lira cette phrase. */
const review = z
  .object({ review: z.enum(['approved', 'refused']), note: maybe('La raison', 200) })
  .refine((input) => input.review === 'approved' || input.note, {
    message: 'Dites pourquoi, la personne le lira.',
    path: ['note'],
  });
const suspend = z.object({ suspended: z.boolean(), reason: maybe('La raison', 200) });
const amount = (max: number) => z.number({ error: 'Un nombre manque.' }).int().min(0).max(max);
const tariff = z.object({
  vehicle: z.enum(VEHICLES),
  base: amount(100_000),
  includedMeters: amount(50_000),
  perKm: amount(20_000),
  maxOrders: amount(30).min(1),
  maxWeightGrams: amount(10_000_000).min(1_000),
});

@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly orders: OrdersService,
  ) {}

  @Get('stats')
  stats(@Filter(stats) input: z.infer<typeof stats>) {
    return this.admin.stats(input.days);
  }

  @Get('orders')
  list(@Filter(orderFilter) input: z.infer<typeof orderFilter>) {
    return this.admin.orders(input);
  }

  @Get('orders/live')
  live(@CurrentUser() user: Identity) {
    return this.admin.liveOrders(user);
  }

  @Get('orders/:id')
  read(@CurrentUser() user: Identity, @Id() id: string) {
    return this.orders.read(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/cancel')
  cancel(@CurrentUser() user: Identity, @Id() id: string, @Input(reason) input: z.infer<typeof reason>) {
    return this.orders.cancelByAdmin(id, user, input.reason);
  }

  @HttpCode(200)
  @Post('orders/:id/close')
  close(@CurrentUser() user: Identity, @Id() id: string, @Input(reason) input: z.infer<typeof reason>) {
    return this.orders.closeByAdmin(id, user, input.reason);
  }

  @Get('shops')
  shops(@Filter(reviewFilter) input: z.infer<typeof reviewFilter>) {
    return this.admin.shops(input.review);
  }

  @HttpCode(204)
  @Post('shops/:id/review')
  reviewShop(@CurrentUser() user: Identity, @Id() id: string, @Input(review) input: z.infer<typeof review>) {
    return this.admin.reviewShop(user, id, input.review, input.note);
  }

  @Get('couriers')
  couriers(@Filter(reviewFilter) input: z.infer<typeof reviewFilter>) {
    return this.admin.couriers(input.review);
  }

  @HttpCode(204)
  @Post('couriers/:id/review')
  reviewCourier(@CurrentUser() user: Identity, @Id() id: string, @Input(review) input: z.infer<typeof review>) {
    return this.admin.reviewCourier(user, id, input.review, input.note);
  }

  @Get('users')
  users(@Filter(userFilter) input: z.infer<typeof userFilter>) {
    return this.admin.users(input);
  }

  @HttpCode(204)
  @Post('users/:id/suspended')
  suspend(@CurrentUser() user: Identity, @Id() id: string, @Input(suspend) input: z.infer<typeof suspend>) {
    return this.admin.suspend(user, id, input.suspended, input.reason);
  }

  @Get('tariffs')
  tariffs() {
    return this.admin.tariffs();
  }

  @Put('tariffs')
  setTariff(@CurrentUser() user: Identity, @Input(tariff) input: z.infer<typeof tariff>) {
    return this.admin.setTariff(user, input);
  }

  @Get('audit')
  audit(@Filter(page) input: z.infer<typeof page>) {
    return this.admin.audit(input);
  }
}
