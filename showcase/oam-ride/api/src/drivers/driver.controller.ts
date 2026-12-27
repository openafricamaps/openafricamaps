import { Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import type { DirectionsResult, OamEnvelope } from '@openafricamaps/sdk';
import { z } from 'zod';
import type { DriverProfile, Earnings, Offer, Ride } from '@contract';
import { vehicleInput } from '../auth/auth.controller.js';
import { CurrentUser, Roles, type Identity } from '../auth/auth.decorators.js';
import { ApiError } from '../common/api-error.js';
import { fields, Filter, Id, Input } from '../common/zod-pipe.js';
import { OamService } from '../oam/oam.service.js';
import { DispatchService } from '../rides/dispatch.service.js';
import { RidesService } from '../rides/rides.service.js';
import { DriverService } from './driver.service.js';
import { PositionsService, positionBatch, type PositionBatchInput } from './positions.service.js';

const at = z.object({ latitude: fields.latitude, longitude: fields.longitude });
const online = z.object({ online: z.boolean(), position: at.nullish() });
const week = z.object({ week: z.iso.date({ error: 'Semaine incorrecte.' }).optional() });
const reason = z.object({ reason: fields.reason.default('Sans raison') });
const pair = z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/, 'Position incorrecte.');
const guide = z.object({
  from: pair,
  to: pair,
  mode: z.enum(['motorcycle', 'driving']),
  destinationName: z.string().max(120).optional(),
});

@Roles('driver')
@Controller('driver')
export class DriverController {
  constructor(
    private readonly driver: DriverService,
    private readonly rides: RidesService,
    private readonly dispatch: DispatchService,
    private readonly positions: PositionsService,
    private readonly oam: OamService,
  ) {}

  @Get()
  profile(@CurrentUser() user: Identity): Promise<DriverProfile> {
    return this.driver.profile(user.id);
  }

  @Put('online')
  online(
    @CurrentUser() user: Identity,
    @Input(online) input: z.infer<typeof online>,
  ): Promise<DriverProfile> {
    return this.driver.setOnline(user.id, input.online, input.position ?? null);
  }

  @Put('vehicle')
  vehicle(
    @CurrentUser() user: Identity,
    @Input(vehicleInput) input: z.infer<typeof vehicleInput>,
  ): Promise<DriverProfile> {
    return this.driver.changeVehicle(user.id, input);
  }

  @Get('earnings')
  earnings(
    @CurrentUser() user: Identity,
    @Filter(week) input: z.infer<typeof week>,
  ): Promise<Earnings> {
    return this.driver.earnings(user.id, input.week);
  }

  /** La même chose que le message `positions`, pour vider une file quand le temps réel est coupé. */
  @HttpCode(200)
  @Post('positions')
  async send(
    @CurrentUser() user: Identity,
    @Input(positionBatch) batch: PositionBatchInput,
  ): Promise<{ saved: number }> {
    return { saved: await this.positions.save(user.id, batch) };
  }

  @Get('offer')
  async offer(@CurrentUser() user: Identity): Promise<{ offer: Offer | null }> {
    return { offer: await this.dispatch.pendingFor(user.id) };
  }

  @HttpCode(200)
  @Post('offers/:id/accept')
  accept(@CurrentUser() user: Identity, @Id() id: string): Promise<Ride> {
    return this.rides.accept(user.id, id);
  }

  @HttpCode(204)
  @Post('offers/:id/decline')
  decline(@CurrentUser() user: Identity, @Id() id: string): Promise<void> {
    return this.rides.decline(user.id, id);
  }

  @HttpCode(200)
  @Post('rides/:id/arrive')
  arrive(@CurrentUser() user: Identity, @Id() id: string): Promise<Ride> {
    return this.rides.arrive(user, id);
  }

  @HttpCode(200)
  @Post('rides/:id/start')
  start(@CurrentUser() user: Identity, @Id() id: string): Promise<Ride> {
    return this.rides.start(user, id);
  }

  @HttpCode(200)
  @Post('rides/:id/complete')
  complete(@CurrentUser() user: Identity, @Id() id: string): Promise<Ride> {
    return this.rides.complete(user, id);
  }

  @HttpCode(204)
  @Post('rides/:id/release')
  release(
    @CurrentUser() user: Identity,
    @Id() id: string,
    @Input(reason) input: z.infer<typeof reason>,
  ): Promise<void> {
    return this.rides.release(user, id, input.reason);
  }

  /**
   * Itinéraire guidé, pour `useNavigation`. Il passe par ici parce qu'une clé
   * publique n'a pas le droit de demander des trajets, et seulement pendant une
   * course, pour que personne ne se serve de la clé du serveur.
   */
  @Get('navigation')
  async navigation(
    @CurrentUser() user: Identity,
    @Filter(guide) input: z.infer<typeof guide>,
  ): Promise<OamEnvelope<DirectionsResult>> {
    if (!(await this.driver.engaged(user.id))) {
      throw new ApiError(403, 'NO_RIDE', 'Le guidage n’est ouvert que pendant une course.');
    }
    return this.oam.navigation({ ...input, lang: 'fr' });
  }
}
