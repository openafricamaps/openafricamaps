import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { FleetService } from './admin/fleet.service.js';
import { StatsService } from './admin/stats.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { BY_ADDRESS, RateLimitGuard } from './auth/rate-limit.guard.js';
import { TokensService } from './auth/tokens.service.js';
import { CleanupService } from './cleanup.service.js';
import { ErrorFilter } from './common/error-filter.js';
import { config } from './config.js';
import { DbModule } from './db/db.module.js';
import { DriverController } from './drivers/driver.controller.js';
import { DriverService } from './drivers/driver.service.js';
import { PositionsService } from './drivers/positions.service.js';
import { GeoController } from './geo/geo.controller.js';
import { HealthController } from './health.controller.js';
import { LiveGateway } from './live/live.gateway.js';
import { LiveService } from './live/live.service.js';
import { OamService } from './oam/oam.service.js';
import { DispatchService } from './rides/dispatch.service.js';
import { QuotesService } from './rides/quotes.service.js';
import { RidesController } from './rides/rides.controller.js';
import { RidesService } from './rides/rides.service.js';

@Module({
  imports: [
    DbModule,
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      useFactory: () => ({ secret: config().JWT_SECRET, signOptions: { algorithm: 'HS256' } }),
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const usual = { ttl: 60_000, limit: 240 * config().RATE_LIMIT_FACTOR };
        return [usual, { ...usual, name: BY_ADDRESS }];
      },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    GeoController,
    RidesController,
    DriverController,
    AdminController,
  ],
  providers: [
    // Dans cet ordre : on sait d'abord qui appelle, puis on compte ses appels.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
    TokensService,
    AuthService,
    OamService,
    LiveService,
    LiveGateway,
    PositionsService,
    DriverService,
    QuotesService,
    DispatchService,
    RidesService,
    AdminService,
    StatsService,
    FleetService,
    CleanupService,
  ],
})
export class AppModule {}
