import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GeoOpsModule } from './geo-ops/geo-ops.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { SettingsModule } from './settings/settings.module';

/**
 * The import worker: job runner and update scheduler, no HTTP server.
 * Also the context of the `oam` CLI.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
    PrismaModule,
    SettingsModule,
    RedisModule,
    GeoOpsModule,
  ],
})
export class WorkerModule {}
