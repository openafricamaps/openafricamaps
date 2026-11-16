import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisAtomicService } from './redis-atomic.service';
import { RedisConnection } from './redis-connection';
import { RedisGeoService } from './redis-geo.service';
import { RedisService } from './redis.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    RedisConnection,
    RedisService,
    RedisAtomicService,
    RedisGeoService,
  ],
  exports: [RedisService, RedisAtomicService, RedisGeoService],
})
export class RedisModule {}
