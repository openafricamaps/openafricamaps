import { Get, Param, ParseEnumPipe, Post, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { GeoJobStatus, GeoJobType } from '@prisma/client';
import { GeoAdminController } from '../geo-admin-controller.decorator';
import { GeoJobsService } from '../geo-jobs.service';
import { GeoJobLifecycleService } from '../jobs/geo-job-lifecycle.service';

@GeoAdminController()
export class GeoJobsController {
  constructor(
    private readonly jobs: GeoJobsService,
    private readonly lifecycle: GeoJobLifecycleService,
  ) {}

  @Get('jobs')
  @ApiOperation({ summary: 'Travaux en cours et récents' })
  listJobs(
    @Query('countryId') countryId?: string,
    @Query('type', new ParseEnumPipe(GeoJobType, { optional: true }))
    type?: GeoJobType,
    @Query('status', new ParseEnumPipe(GeoJobStatus, { optional: true }))
    status?: GeoJobStatus,
    @Query('limit') limit?: string,
  ) {
    return this.jobs.list({
      countryId,
      type,
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('jobs/active')
  @ApiOperation({
    summary: 'Travaux actifs, tous pays confondus',
    description:
      'Destiné au rafraîchissement périodique de l’interface de progression.',
  })
  listActiveJobs() {
    return this.jobs.listActive();
  }

  @Get('jobs/:jobId')
  @ApiOperation({
    summary: 'État détaillé d’un travail — étapes, compteurs et journal',
  })
  findJob(@Param('jobId') jobId: string) {
    return this.jobs.findOne(jobId);
  }

  @Post('jobs/:jobId/cancel')
  @ApiOperation({
    summary: 'Annuler un travail EN ATTENTE',
    description:
      'Un travail déjà en cours ne peut pas être annulé : l’interrompre laisserait la base à moitié écrite.',
  })
  cancelJob(@Param('jobId') jobId: string) {
    return this.lifecycle.cancel(jobId);
  }

  // AdminArea a déjà sa propre lecture (GET /geography/areas) — pas de
  // doublon ici. Roads réutilise le MÊME moteur de requête que l'API
  // publique (`RoadsService`, injecté depuis `PublicApiModule`) : même code,
  // deux frontières d'authentification (session admin ici, clé API
  // là-bas) — pas une seconde implémentation, comme `/admin/places` vs
  // `/places`. Waterway/WaterBody/GreenArea n'avaient AUCUN endpoint avant
  // celui-ci : seuls les scripts de synchro OSM les écrivaient.
}
