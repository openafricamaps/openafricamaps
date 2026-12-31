import { join } from 'node:path';
import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminTokenGuard } from '../common/guards/admin-token.guard';
import { engineAnswers } from '../public-api/routing/osrm/engine-check';
import { knownEngines } from '../public-api/routing/osrm/osrm.config';
import { GeoJobLauncherService } from '../geo-ops/countries/geo-job-launcher.service';
import { SettingsService } from '../settings/settings.service';
import { dataPath } from '../tools/data-dir';
import { configuredProvider, readBasemapMeta } from '../tools/basemap-meta';
import { basemapInUse } from '../tools/basemap-in-use';
import { ChangeSettingsDto } from './dto/settings.dto';

@ApiTags('Admin · Console')
@ApiBearerAuth()
@Controller('admin/console/settings')
@Throttle({ default: { ttl: 60_000, limit: 60 } })
@UseGuards(AdminTokenGuard)
export class SettingsController {
  constructor(
    private readonly settings: SettingsService,
    private readonly jobs: GeoJobLauncherService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Settings and features that can change without a restart',
    description:
      'Each setting says where its value comes from: the administration, `.env` or the default. `engines` tells which travel modes have a routing engine that answers, `basemap` who made the map in service, `basemapBuilding` whether another one is on its way.',
  })
  async read() {
    // Another instance may have changed them a moment ago.
    await this.settings.refresh();
    const engines = await Promise.all(
      knownEngines().map(async ({ mode, profile, url }) => ({
        mode,
        profile,
        answers: url !== null && (await engineAnswers(url, 1500)),
      })),
    );
    return {
      data: {
        ...this.settings.view(),
        engines,
        ...(await this.basemapState()),
        /** The one `OAM_UPDATE_WINDOW` is read in. */
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    };
  }

  @Patch()
  @ApiOperation({
    summary: 'Change settings or switch features on and off',
    description:
      'Applies everything or nothing. The API follows at once, the worker before its next job. Choosing a basemap provider that has no map yet starts its build; the former map stays in service until the end.',
  })
  async change(@Body() body: ChangeSettingsDto) {
    const view = await this.settings.change(body);
    if (body.settings && 'OAM_BASEMAP_PROVIDER' in body.settings) {
      const served = await basemapInService();
      if (served?.provider !== configuredProvider()) {
        await this.jobs.startMissingBasemap();
      }
    }
    return { data: { ...view, ...(await this.basemapState()) } };
  }

  private async basemapState() {
    return {
      basemap: await basemapInService(),
      basemapBuilding: await this.jobs.tilesBuildActive(),
    };
  }
}

/** `null` until a map is built, or when its label cannot be read. */
async function basemapInService() {
  const root = dataPath('tiles');
  const version = await basemapInUse();
  if (!version) return null;
  const meta = await readBasemapMeta(join(root, version)).catch(() => null);
  return meta && { version, provider: meta.provider, builtAt: meta.builtAt };
}
