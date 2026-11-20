import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ApiKeysService } from './api-keys.service';
import { ConsoleOverviewService } from './console-overview.service';
import { ConsoleController } from './console.controller';

@Module({
  imports: [PrismaModule],
  controllers: [ConsoleController],
  providers: [ApiKeysService, ConsoleOverviewService],
  exports: [ApiKeysService, ConsoleOverviewService],
})
export class ConsoleModule {}
