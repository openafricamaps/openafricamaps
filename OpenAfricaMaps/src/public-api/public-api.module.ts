import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

import { AdminBasemapController } from './controllers/admin-basemap.controller';
import { ConsoleModule } from '../console/console.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { RoutingModule } from './routing/routing.module';
import { RequestIdMiddleware } from '../common/middleware/request-id.middleware';
import { LegalController } from './controllers/legal.controller';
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
  imports: [PrismaModule, RedisModule, RoutingModule, ConsoleModule],
  controllers: [
    ...PUBLIC_API_CONTROLLERS,
    LegalController,
    AdminBasemapController,
  ],
  providers: [...PUBLIC_API_PROVIDERS],
  exports: [...PUBLIC_API_EXPORTS],
})
export class PublicApiModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
