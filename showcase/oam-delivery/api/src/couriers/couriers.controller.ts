import { Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import type { AvailableOrder, CourierState, Earnings, Order, OrderRow, Page, Tour } from '@contract';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { fields, Filter, Id, Input, page, words } from '../common/zod-pipe.js';
import { DispatchService } from '../orders/dispatch.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { CouriersService } from './couriers.service.js';
import { positionBatch, PositionsService } from './positions.service.js';
import { ToursService } from './tours.service.js';

const point = z.object({ latitude: fields.latitude, longitude: fields.longitude });
const online = z.object({ online: z.boolean(), position: point.nullish().transform((at) => at ?? null) });
const route = z.object({
  stopId: z.string().max(60),
  from: point,
});
const proof = z.object({
  code: z.string({ error: 'Le code manque.' }).regex(/^\d{4}$/, 'Le code a quatre chiffres.'),
});
const absent = z.object({ reason: words('La raison', 200) });

/** Chaque étape rend la tournée à jour : le téléphone n'a rien à deviner. */
@Roles('courier')
@Controller('courier')
export class CouriersController {
  constructor(
    private readonly couriers: CouriersService,
    private readonly orders: OrdersService,
    private readonly dispatch: DispatchService,
    private readonly tours: ToursService,
    private readonly positions: PositionsService,
  ) {}

  @Get()
  state(@CurrentUser() user: Identity): Promise<CourierState> {
    return this.couriers.state(user.id);
  }

  @Put('online')
  online(@CurrentUser() user: Identity, @Input(online) input: z.infer<typeof online>) {
    return this.couriers.setOnline(user.id, input.online, input.position);
  }

  /** Quand le temps réel est coupé, les positions passent par ici. */
  @HttpCode(200)
  @Post('positions')
  async save(@CurrentUser() user: Identity, @Input(positionBatch) batch: z.infer<typeof positionBatch>) {
    return { saved: await this.positions.save(user.id, batch) };
  }

  @Get('available')
  available(@CurrentUser() user: Identity): Promise<AvailableOrder[]> {
    return this.dispatch.board(user.id);
  }

  @Get('tour')
  tour(@CurrentUser() user: Identity): Promise<Tour> {
    return this.tours.read(user.id);
  }

  /** Refait le calcul depuis la position du moment. */
  @HttpCode(200)
  @Post('tour')
  recompute(@CurrentUser() user: Identity): Promise<Tour> {
    return this.tours.recompute(user.id);
  }

  @HttpCode(200)
  @Post('navigation')
  navigation(@CurrentUser() user: Identity, @Input(route) input: z.infer<typeof route>) {
    return this.couriers.navigation(user.id, input.stopId, input.from);
  }

  @Get('earnings')
  earnings(@CurrentUser() user: Identity): Promise<Earnings> {
    return this.couriers.earnings(user.id);
  }

  @Get('orders')
  history(
    @CurrentUser() user: Identity,
    @Filter(page) at: z.infer<typeof page>,
  ): Promise<Page<OrderRow>> {
    return this.couriers.history(user.id, at);
  }

  @Get('orders/:id')
  order(@CurrentUser() user: Identity, @Id() id: string): Promise<Order> {
    return this.orders.read(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/take')
  async take(@CurrentUser() user: Identity, @Id() id: string): Promise<Tour> {
    await this.orders.take(id, user);
    return this.tours.read(user.id);
  }

  @HttpCode(204)
  @Post('orders/:id/decline')
  decline(@CurrentUser() user: Identity, @Id() id: string): Promise<void> {
    return this.orders.decline(id, user);
  }

  @HttpCode(200)
  @Post('orders/:id/leave')
  async leave(@CurrentUser() user: Identity, @Id() id: string): Promise<Tour> {
    await this.orders.leave(id, user);
    return this.tours.read(user.id);
  }

  @HttpCode(200)
  @Post('orders/:id/at-pickup')
  async atPickup(@CurrentUser() user: Identity, @Id() id: string): Promise<Tour> {
    await this.orders.atPickup(id, user);
    return this.tours.read(user.id);
  }

  @HttpCode(200)
  @Post('orders/:id/pick-up')
  async pickUp(@CurrentUser() user: Identity, @Id() id: string): Promise<Tour> {
    await this.orders.pickUp(id, user);
    return this.tours.read(user.id);
  }

  @HttpCode(200)
  @Post('orders/:id/at-door')
  async atDoor(@CurrentUser() user: Identity, @Id() id: string): Promise<Tour> {
    await this.orders.atDoor(id, user);
    return this.tours.read(user.id);
  }

  @HttpCode(200)
  @Post('orders/:id/deliver')
  async deliver(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(proof) input: z.infer<typeof proof>,
  ): Promise<Tour> {
    await this.orders.deliver(id, user, input.code);
    return this.tours.read(user.id);
  }

  @HttpCode(200)
  @Post('orders/:id/return')
  async giveBack(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(absent) input: z.infer<typeof absent>,
  ): Promise<Tour> {
    await this.orders.giveBack(id, user, input.reason);
    return this.tours.read(user.id);
  }
}
