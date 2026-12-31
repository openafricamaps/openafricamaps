import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { Me, Session } from '@contract';
import { fields, Input, words } from '../common/zod-pipe.js';
import { config } from '../config.js';
import { VEHICLES } from '../domain/load.js';
import { CurrentUser, Public, type Identity } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { BY_ADDRESS } from './rate-limit.guard.js';
import { TokensService } from './tokens.service.js';

const account = z.object({ name: fields.name, phone: fields.phone, password: fields.password });
const plate = words('La plaque', 16, 2).transform((text) => text.toUpperCase().replace(/\s+/g, ' '));
const courierAccount = account.extend({
  vehicle: z.enum(VEHICLES, { error: 'Choisissez un véhicule.' }),
  model: words('Le modèle', 40, 2),
  plate,
  licence: words('Le numéro de pièce', 32, 2),
});
const login = z.object({ phone: fields.phone, password: z.string().max(128) });
const refresh = z.object({ refreshToken: z.string().min(20).max(100) });
const rename = z.object({ name: fields.name });
const password = z.object({ current: z.string().max(128), next: fields.password });

/**
 * Dix essais par minute, par adresse et par numéro ; cent par adresse, tous
 * numéros confondus : beaucoup de téléphones partagent celle de leur opérateur.
 */
const strict = () =>
  Throttle({
    default: { ttl: 60_000, limit: () => 10 * config().RATE_LIMIT_FACTOR },
    [BY_ADDRESS]: { ttl: 60_000, limit: () => 100 * config().RATE_LIMIT_FACTOR },
  });

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
  ) {}

  @Public()
  @strict()
  @Post('auth/register')
  register(@Input(account) input: z.infer<typeof account>): Promise<Session> {
    return this.auth.register(input, 'client');
  }

  @Public()
  @strict()
  @Post('auth/register-merchant')
  registerMerchant(@Input(account) input: z.infer<typeof account>): Promise<Session> {
    return this.auth.register(input, 'merchant');
  }

  @Public()
  @strict()
  @Post('auth/register-courier')
  registerCourier(
    @Input(courierAccount) input: z.infer<typeof courierAccount>,
  ): Promise<Session> {
    return this.auth.registerCourier(input);
  }

  @Public()
  @strict()
  @HttpCode(200)
  @Post('auth/login')
  login(@Input(login) input: z.infer<typeof login>): Promise<Session> {
    return this.auth.login(input.phone, input.password);
  }

  @Public()
  @HttpCode(200)
  @Post('auth/refresh')
  refresh(@Input(refresh) input: z.infer<typeof refresh>): Promise<Session> {
    return this.auth.refresh(input.refreshToken);
  }

  @Public()
  @HttpCode(204)
  @Post('auth/logout')
  logout(@Input(refresh) input: z.infer<typeof refresh>): Promise<void> {
    return this.tokens.revoke(input.refreshToken);
  }

  @Get('me')
  me(@CurrentUser() user: Identity): Promise<Me> {
    return this.auth.me(user.id);
  }

  @Patch('me')
  rename(
    @CurrentUser() user: Identity,
    @Input(rename) input: z.infer<typeof rename>,
  ): Promise<Me> {
    return this.auth.rename(user.id, input.name);
  }

  @strict()
  @HttpCode(200)
  @Post('me/password')
  password(
    @CurrentUser() user: Identity,
    @Input(password) input: z.infer<typeof password>,
  ): Promise<Session> {
    return this.auth.changePassword(user.id, input.current, input.next);
  }
}
