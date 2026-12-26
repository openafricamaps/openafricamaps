import { Body, Param, Post } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { GeoJobLauncherService } from '../countries/geo-job-launcher.service';
import { StartImportDto } from '../dto/geo-ops.dto';
import { GeoAdminController } from '../geo-admin-controller.decorator';

/** Starts the import jobs of a country. Each call enqueues and returns at once. */
@GeoAdminController()
export class GeoCountryJobsController {
  constructor(private readonly launcher: GeoJobLauncherService) {}

  @Post('countries/:countryId/import')
  @ApiOperation({
    summary: 'Import (or re-import) a country',
    description:
      'Always the whole country: boundaries, localities, streets and places. Re-running it updates the country to the latest OSM data. Takes no parameters.',
  })
  startImport(
    @Param('countryId') countryId: string,
    @Body() _body: StartImportDto,
  ) {
    return this.launcher.startImport(countryId);
  }

  @Post('countries/:countryId/boundaries')
  @ApiOperation({
    summary: 'Import (or re-import) administrative boundaries only',
    description: 'Routes and the basemap do not change and are not rebuilt.',
  })
  startBoundaries(@Param('countryId') countryId: string) {
    return this.launcher.startBoundaries(countryId);
  }

  @Post('routing-rebuild')
  @ApiOperation({
    summary: 'Rebuild routing (all imported countries, every profile)',
    description:
      'Also queued automatically after every successful country import.',
  })
  startRoutingRebuild() {
    return this.launcher.startRoutingRebuild();
  }

  @Post('tiles-build')
  @ApiOperation({
    summary: 'Rebuild the basemap (all imported countries)',
    description:
      'Also queued automatically after every successful country import.',
  })
  startTilesBuild() {
    return this.launcher.startTilesBuild();
  }
}
