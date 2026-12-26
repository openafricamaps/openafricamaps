import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminTokenGuard } from '../common/guards/admin-token.guard';
import { engineAnswers } from '../public-api/routing/osrm/engine-check';
import { knownEngines } from '../public-api/routing/osrm/osrm.config';
import { SettingsService } from '../settings/settings.service';
import { ChangeSettingsDto } from './dto/settings.dto';

@ApiTags('Admin · Console')
@ApiBearerAuth()
@Controller('admin/console/settings')
@Throttle({ default: { ttl: 60_000, limit: 60 } })
@UseGuards(AdminTokenGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Settings and features that can change without a restart',
    description:
      'Each setting says where its value comes from: the administration, `.env` or the default. `engines` tells which travel modes have a routing engine that answers.',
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
        /** The one `OAM_UPDATE_WINDOW` is read in. */
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    };
  }

  @Patch()
  @ApiOperation({
    summary: 'Change settings or switch features on and off',
    description:
      'Applies everything or nothing. The API follows at once, the worker before its next job.',
  })
  async change(@Body() body: ChangeSettingsDto) {
    return { data: await this.settings.change(body) };
  }
}
