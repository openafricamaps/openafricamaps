import { Module } from '@nestjs/common';

import { RedisModule } from '../../redis/redis.module';
import { RoutingService } from './routing.service';
import { OsrmRoutingProvider } from './osrm.provider';
import { ValhallaRoutingProvider } from './valhalla/valhalla.provider';

/** The routing engines (OSRM / Valhalla), separate from the HTTP surface that exposes them. */
@Module({
  imports: [RedisModule],
  providers: [RoutingService, OsrmRoutingProvider, ValhallaRoutingProvider],
  exports: [RoutingService, OsrmRoutingProvider, ValhallaRoutingProvider],
})
export class RoutingModule {}
