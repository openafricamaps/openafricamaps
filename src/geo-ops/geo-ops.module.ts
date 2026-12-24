import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';

import { GeoCountriesController } from './controllers/geo-countries.controller';
import { GeoCountryJobsController } from './controllers/geo-country-jobs.controller';
import { GeoCustomPlacesController } from './controllers/geo-custom-places.controller';
import { GeoRoutingController } from './controllers/geo-routing.controller';
import { GeoJobsController } from './controllers/geo-jobs.controller';
import { CustomPlacesService } from './places/custom-places.service';
import { OfflinePackBuilder } from './offline/offline-pack.builder';
import { OverturePlacesEngine } from './engines/overture-places.engine';
import { BuildingImportService } from './buildings/building-import.service';
import { GeoCountryAdminService } from './countries/geo-country-admin.service';
import { GeoCountryQueryService } from './countries/geo-country-query.service';
import { GeoJobLauncherService } from './countries/geo-job-launcher.service';
import { GeoJobsService } from './geo-jobs.service';
import { GeoPipelineService } from './geo-pipeline.service';
import { GeoJobRunner } from './geo-job.runner';
import { GeoJobExecutorService } from './jobs/geo-job-executor.service';
import { GeoJobLifecycleService } from './jobs/geo-job-lifecycle.service';
import { GeoJobLogService } from './jobs/geo-job-log.service';
import { GeoJobProgressService } from './jobs/geo-job-progress.service';
import { GeoJobQueueService } from './jobs/geo-job-queue.service';
import { GeoJobRecoveryService } from './jobs/geo-job-recovery.service';
import { PbfPlacesEngine } from './engines/pbf-places.engine';
import { CountryBoundariesService } from './country-boundaries.service';
import { UpdateCheckService } from './schedule/update-check.service';

/**
 * Internal import surface (`/v1/admin/geo`) and the job runner.
 *
 *   controllers/        HTTP: enqueue a job and return, never compute
 *   countries/          countries, derived status, job launching
 *   jobs/               queue, progress, logs, lifecycle
 *   GeoJobRunner        claims and runs jobs in the background
 *   GeoPipelineService  runs a job step by step
 *   engines/            the actual work (osm2pgsql, osmium)
 */
@Module({
  imports: [PrismaModule],
  controllers: [
    GeoCountriesController,
    GeoCountryJobsController,
    GeoCustomPlacesController,
    GeoRoutingController,
    GeoJobsController,
  ],
  providers: [
    GeoCountryQueryService,
    GeoCountryAdminService,
    GeoJobLauncherService,
    GeoJobsService,
    GeoJobQueueService,
    GeoJobProgressService,
    GeoJobLogService,
    GeoJobLifecycleService,
    GeoJobRecoveryService,
    GeoJobExecutorService,
    GeoPipelineService,
    GeoJobRunner,
    CountryBoundariesService,
    UpdateCheckService,
    PbfPlacesEngine,
    OverturePlacesEngine,
    BuildingImportService,
    CustomPlacesService,
    OfflinePackBuilder,
  ],
  exports: [
    GeoJobsService,
    CountryBoundariesService,
    GeoJobLauncherService,
    GeoPipelineService,
    GeoJobLifecycleService,
    GeoCountryAdminService,
    GeoCountryQueryService,
    UpdateCheckService,
    GeoJobExecutorService,
    OverturePlacesEngine,
    BuildingImportService,
    CustomPlacesService,
    OfflinePackBuilder,
  ],
})
export class GeoOpsModule {}
