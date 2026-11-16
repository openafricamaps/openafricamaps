import { Module } from '@nestjs/common';

import { RedisModule } from '../../redis/redis.module';
import { RoutingService } from './routing.service';
import { OsrmRoutingProvider } from './osrm.provider';

/** The routing engine (OSRM), separate from the HTTP surface that exposes it. */
@Module({
  imports: [RedisModule],
  providers: [RoutingService, OsrmRoutingProvider],
  exports: [RoutingService, OsrmRoutingProvider],
})
export class RoutingModule {}
