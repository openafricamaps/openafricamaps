import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GtfsImporter } from './gtfs.importer';
import { TransitService } from './transit.service';

@Module({
  imports: [PrismaModule],
  providers: [GtfsImporter, TransitService],
  exports: [GtfsImporter, TransitService],
})
export class TransitModule {}
