import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GeofenceService } from './geofence.service';
import { TrackingService } from './tracking.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';

@Module({
  imports: [PrismaModule],
  providers: [GeofenceService, WebhookDispatcherService, TrackingService],
  exports: [GeofenceService, WebhookDispatcherService, TrackingService],
})
export class TrackingModule {}
