import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import type { Page, Quote, Ride, RideSummary } from '@contract';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { fields, Filter, Id, Input, spot } from '../common/zod-pipe.js';
import { QuotesService } from './quotes.service.js';
import { RidesService } from './rides.service.js';

const trip = z.object({ from: spot, to: spot });
const order = z.object({
  quoteId: z.uuid({ error: 'Devis incorrect.' }),
  note: fields.note.nullish().transform((note) => note ?? null),
});
const cancel = z.object({ reason: fields.reason.default('Sans raison') });
const rating = z.object({
  stars: z.number({ error: 'Choisissez de 1 à 5 étoiles.' }).int().min(1).max(5),
  comment: fields.note.nullish().transform((comment) => comment ?? null),
});
const page = z.object({ before: fields.cursor });

@Controller()
export class RidesController {
  constructor(
    private readonly quotes: QuotesService,
    private readonly rides: RidesService,
  ) {}

  @Roles('client')
  @Post('quotes')
  quote(@CurrentUser() user: Identity, @Input(trip) input: z.infer<typeof trip>): Promise<Quote> {
    return this.quotes.quote(user.id, input.from, input.to);
  }

  @Roles('client')
  @Post('rides')
  order(@CurrentUser() user: Identity, @Input(order) input: z.infer<typeof order>): Promise<Ride> {
    return this.rides.order(user.id, input.quoteId, input.note);
  }

  @Roles('client', 'driver')
  @Get('rides')
  history(
    @CurrentUser() user: Identity,
    @Filter(page) input: z.infer<typeof page>,
  ): Promise<Page<RideSummary>> {
    return this.rides.history(user, input.before);
  }

  /** Répond `{ ride: null }` sans course en cours : un corps vide ne se lit pas en JSON. */
  @Roles('client', 'driver')
  @Get('rides/active')
  async active(@CurrentUser() user: Identity): Promise<{ ride: Ride | null }> {
    return { ride: await this.rides.active(user) };
  }

  @Get('rides/:id')
  get(@CurrentUser() user: Identity, @Id() id: string): Promise<Ride> {
    return this.rides.get(user, id);
  }

  @Get('rides/:id/eta')
  eta(@CurrentUser() user: Identity, @Id() id: string): Promise<{ seconds: number | null }> {
    return this.rides.eta(user, id);
  }

  @Roles('client', 'driver')
  @HttpCode(200)
  @Post('rides/:id/cancel')
  cancel(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(cancel) input: z.infer<typeof cancel>,
  ): Promise<Ride> {
    return this.rides.cancel(user, id, input.reason);
  }

  @Roles('client')
  @HttpCode(200)
  @Post('rides/:id/rating')
  rate(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(rating) input: z.infer<typeof rating>,
  ): Promise<Ride> {
    return this.rides.rate(user.id, id, input.stars, input.comment);
  }
}
