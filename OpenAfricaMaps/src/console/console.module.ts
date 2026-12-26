import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ApiKeysService } from './api-keys.service';
import { ConsoleOverviewService } from './console-overview.service';
import { ConsoleController } from './console.controller';
import { SettingsController } from './settings.controller';

@Module({
  imports: [PrismaModule],
  controllers: [ConsoleController, SettingsController],
  providers: [ApiKeysService, ConsoleOverviewService],
  exports: [ApiKeysService, ConsoleOverviewService],
})
export class ConsoleModule {}
