import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { BY_ADDRESS, RateLimitGuard } from './auth/rate-limit.guard.js';
import { TokensService } from './auth/tokens.service.js';
import { CleanupService } from './cleanup.service.js';
import { ErrorFilter } from './common/error-filter.js';
import { config } from './config.js';
import { CouriersController } from './couriers/couriers.controller.js';
import { CouriersService } from './couriers/couriers.service.js';
import { PositionsService } from './couriers/positions.service.js';
import { ToursService } from './couriers/tours.service.js';
import { DbModule } from './db/db.module.js';
import { GeoController } from './geo/geo.controller.js';
import { HealthController } from './health.controller.js';
import { ImagesController } from './images/images.controller.js';
import { ImagesService } from './images/images.service.js';
import { LiveGateway } from './live/live.gateway.js';
import { LiveService } from './live/live.service.js';
import { OamService } from './oam/oam.service.js';
import { DispatchService } from './orders/dispatch.service.js';
import { OrdersController } from './orders/orders.controller.js';
import { OrdersService } from './orders/orders.service.js';
import { QuotesService } from './orders/quotes.service.js';
import { MerchantController } from './shops/merchant.controller.js';
import { MerchantService } from './shops/merchant.service.js';
import { ShopsController } from './shops/shops.controller.js';
import { ShopsService } from './shops/shops.service.js';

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
    ShopsController,
    ImagesController,
    GeoController,
    OrdersController,
    MerchantController,
    CouriersController,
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
    ImagesService,
    ShopsService,
    MerchantService,
    QuotesService,
    ToursService,
    DispatchService,
    OrdersService,
    PositionsService,
    CouriersService,
    AdminService,
    CleanupService,
  ],
})
export class AppModule {}
