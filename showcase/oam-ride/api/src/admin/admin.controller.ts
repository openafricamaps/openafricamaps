import { Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import type {
  AdminDriver,
  AdminRide,
  AdminRideRow,
  AdminUser,
  AuditEntry,
  Fare,
  FareRule,
  FleetDriver,
  Overview,
  Page,
  Ride,
  Stats,
} from '@contract';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { fields, Filter, Id, Input } from '../common/zod-pipe.js';
import { priceOf } from '../domain/fare.js';
import { AdminService } from './admin.service.js';
import { FleetService } from './fleet.service.js';
import { StatsService } from './stats.service.js';

const page = z.coerce.number().int().min(1).max(10_000).default(1);
const q = z.string().trim().max(80).optional();
const kind = z.enum(['moto', 'car']);

const ridesFilter = z.object({
  page,
  q,
  kind: kind.optional(),
  status: z
    .enum(['searching', 'assigned', 'arrived', 'in_progress', 'completed', 'cancelled', 'unserved'])
    .optional(),
});
const driversFilter = z.object({
  q,
  review: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
});
const usersFilter = z.object({ page, q, role: z.enum(['client', 'driver', 'admin']).optional() });
const period = z.object({ days: z.coerce.number().int().min(1).max(366).default(30) });
const paged = z.object({ page });

const decision = z
  .object({
    review: z.enum(['approved', 'rejected', 'suspended']),
    note: fields.note.nullish().transform((note) => note ?? null),
  })
  // Le chauffeur lit cette phrase : refuser sans dire pourquoi le bloque.
  .refine((input) => input.review === 'approved' || input.note, {
    path: ['note'],
    message: 'Expliquez la raison au chauffeur.',
  });
const suspension = z.object({ suspended: z.boolean() });
const reason = z.object({ reason: fields.reason.min(3, 'Donnez une raison.') });

const amount = (label: string, max: number) =>
  z
    .number({ error: `${label} : un nombre entier.` })
    .int(`${label} : un nombre entier.`)
    .min(0, `${label} ne peut pas être négatif.`)
    .max(max, `${label} : ${max} au plus.`);
const fare = z.object({
  kind,
  base: amount('La prise en charge', 10_000),
  perKm: amount('Le kilomètre', 5_000),
  perMinute: amount('La minute', 1_000),
  minimum: amount('Le minimum', 20_000),
  nightPercent: amount('La majoration', 100),
});

/** Un trajet d'essai, pour voir un tarif avant de l'enregistrer. */
const trial = z.object({
  fare,
  distanceMeters: z.number().int().min(0).max(200_000),
  durationSeconds: z.number().int().min(0).max(36_000),
  night: z.boolean(),
});

@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly stats: StatsService,
    private readonly fleet: FleetService,
  ) {}

  @Get('overview')
  overview(): Promise<Overview> {
    return this.stats.overview();
  }

  @Get('stats')
  statistics(@Filter(period) input: z.infer<typeof period>): Promise<Stats> {
    return this.stats.stats(input.days);
  }

  @Get('fleet')
  online(): Promise<FleetDriver[]> {
    return this.fleet.online();
  }

  @Get('rides')
  rides(
    @Filter(ridesFilter) input: z.infer<typeof ridesFilter>,
  ): Promise<Page<AdminRideRow> & { total: number }> {
    return this.admin.listRides(input);
  }

  @Get('rides/:id')
  ride(@Id() id: string): Promise<AdminRide> {
    return this.admin.ride(id);
  }

  @HttpCode(200)
  @Post('rides/:id/cancel')
  cancel(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(reason) input: z.infer<typeof reason>,
  ): Promise<Ride> {
    return this.admin.cancelRide(user, id, input.reason);
  }

  @Get('drivers')
  drivers(@Filter(driversFilter) input: z.infer<typeof driversFilter>): Promise<AdminDriver[]> {
    return this.admin.listDrivers(input);
  }

  @Get('drivers/:id')
  driver(@Id() id: string): Promise<AdminDriver> {
    return this.admin.getDriver(id);
  }

  @Put('drivers/:id/review')
  review(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(decision) input: z.infer<typeof decision>,
  ): Promise<AdminDriver> {
    return this.admin.review(user, id, input.review, input.note);
  }

  @Get('users')
  users(
    @Filter(usersFilter) input: z.infer<typeof usersFilter>,
  ): Promise<Page<AdminUser> & { total: number }> {
    return this.admin.listUsers(input);
  }

  @HttpCode(204)
  @Put('users/:id/suspension')
  suspend(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(suspension) input: z.infer<typeof suspension>,
  ): Promise<void> {
    return this.admin.suspendUser(user, id, input.suspended);
  }

  @Get('fares')
  fares(): Promise<(FareRule & { updatedAt: string })[]> {
    return this.admin.fares();
  }

  @HttpCode(204)
  @Put('fares')
  changeFare(
    @CurrentUser() user: Identity,
    @Input(fare) input: z.infer<typeof fare>,
  ): Promise<void> {
    return this.admin.changeFare(user, input);
  }

  /** N'enregistre rien. Le calcul reste ici : la console n'en a pas de copie. */
  @HttpCode(200)
  @Post('fares/preview')
  tryFare(@Input(trial) input: z.infer<typeof trial>): Fare {
    const { fare: rule, night, ...trip } = input;
    return priceOf(rule, { ...trip, hour: night ? 23 : 12 });
  }

  @Get('audit')
  audit(@Filter(paged) input: z.infer<typeof paged>): Promise<Page<AuditEntry>> {
    return this.admin.journal(input.page);
  }
}
