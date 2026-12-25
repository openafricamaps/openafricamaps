import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ObservabilityModule } from '../observability/observability.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { SettingsModule } from '../settings/settings.module';

/** Configuration, global IP throttling, database, observability and cache. */
export const INFRASTRUCTURE_MODULES = [
  ConfigModule.forRoot({
    isGlobal: true,
    envFilePath: ['.env', '.env.local'],
  }),
  ThrottlerModule.forRoot([
    {
      ttl: parseInt(process.env.THROTTLE_TTL ?? '60', 10) * 1000,
      limit: parseInt(process.env.THROTTLE_LIMIT ?? '100', 10),
    },
  ]),
  PrismaModule,
  SettingsModule,
  RedisModule,
  ObservabilityModule,
];
