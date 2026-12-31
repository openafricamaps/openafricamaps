import { Module } from '@nestjs/common';
import { GeoOpsModule } from '../geo-ops/geo-ops.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ApiKeysService } from './api-keys.service';
import { ConsoleOverviewService } from './console-overview.service';
import { ConsoleController } from './console.controller';
import { SettingsController } from './settings.controller';

@Module({
  imports: [PrismaModule, GeoOpsModule],
  controllers: [ConsoleController, SettingsController],
  providers: [ApiKeysService, ConsoleOverviewService],
  exports: [ApiKeysService, ConsoleOverviewService],
})
export class ConsoleModule {}
