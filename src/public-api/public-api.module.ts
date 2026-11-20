import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { ConsoleModule } from '../console/console.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { TrackingModule } from '../tracking/tracking.module';
import { TransitModule } from '../transit/transit.module';
import { RoutingModule } from './routing/routing.module';
import { RequestIdMiddleware } from '../common/middleware/request-id.middleware';
import { PUBLIC_API_CONTROLLERS } from './public-api.controllers';
import {
  PUBLIC_API_PROVIDERS,
  PUBLIC_API_EXPORTS,
} from './public-api.providers';

/**
 * The public API, served under the global `/v1` prefix.
 *
 * Guards, interceptors and filters are applied per controller through
 * `@PublicApiEndpoint()`, so internal routes (`/v1/admin/*`, `/v1/health`)
 * keep their own access rules.
 */
@Module({
  imports: [
    PrismaModule,
    RedisModule,
    RoutingModule,
    TransitModule,
    TrackingModule,
    ConsoleModule,
  ],
  controllers: [...PUBLIC_API_CONTROLLERS],
  providers: [...PUBLIC_API_PROVIDERS],
  exports: [...PUBLIC_API_EXPORTS],
})
export class PublicApiModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
