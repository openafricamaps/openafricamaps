import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { BadRequestException, Body, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { dataPath, relativeDataPath, TRAFFIC_FILE } from '../../tools/data-dir';
import { GeoJobLauncherService } from '../countries/geo-job-launcher.service';
import { TrafficSpeedsDto } from '../dto/traffic-speeds.dto';
import { GeoAdminController } from '../geo-admin-controller.decorator';

const MAX_TRAFFIC_SEGMENTS = 100_000;

export interface TrafficSpeedSegment {
  fromOsmNodeId: number | string;
  toOsmNodeId: number | string;
  speedKmh: number;
}

export interface TrafficSpeedsPayload {
  segments: TrafficSpeedSegment[];
  refresh?: boolean;
  rebuild?: boolean;
}

@ApiTags('Admin · Geo Routing')
@GeoAdminController()
export class GeoRoutingController {
  constructor(private readonly launcher: GeoJobLauncherService) {}

  @Post('routing/traffic-speeds')
  @ApiOperation({
    summary: 'Upload segment traffic speed overrides for OSRM customization',
    description:
      'Atomically writes data/traffic/traffic-overrides.csv. `refresh: true` then applies it to the datasets in service (fast); `rebuild: true` rebuilds them from the OSM extracts instead.',
  })
  async updateTrafficSpeeds(@Body() body: TrafficSpeedsDto) {
    if (!body || !Array.isArray(body.segments)) {
      throw new BadRequestException('`segments` array is required.');
    }
    if (body.segments.length > MAX_TRAFFIC_SEGMENTS) {
      throw new BadRequestException(
        `Too many segments (max ${MAX_TRAFFIC_SEGMENTS}).`,
      );
    }

    const lines: string[] = [];
    for (let i = 0; i < body.segments.length; i++) {
      const seg = body.segments[i];
      const fromId = Number(seg?.fromOsmNodeId);
      const toId = Number(seg?.toOsmNodeId);
      const speed = Number(seg?.speedKmh);
      if (
        !Number.isSafeInteger(fromId) ||
        fromId <= 0 ||
        !Number.isSafeInteger(toId) ||
        toId <= 0
      ) {
        throw new BadRequestException(
          `Segment #${i} has invalid OSM node IDs.`,
        );
      }
      if (!Number.isFinite(speed) || speed < 1 || speed > 150) {
        throw new BadRequestException(
          `Segment #${i} speedKmh must be between 1 and 150.`,
        );
      }
      lines.push(`${fromId},${toId},${Math.round(speed)}`);
    }

    const csvPath = dataPath('traffic', TRAFFIC_FILE);
    await mkdir(dirname(csvPath), { recursive: true });
    const tmpPath = `${csvPath}.tmp.${process.pid}`;
    await writeFile(
      tmpPath,
      lines.length > 0 ? `${lines.join('\n')}\n` : '',
      'utf8',
    );
    await rename(tmpPath, csvPath);

    // A rebuild applies the speeds too: it covers a refresh asked with it.
    const job = body.rebuild
      ? await this.launcher.startRoutingRebuild('api')
      : body.refresh
        ? await this.launcher.startTrafficRefresh('api')
        : null;

    return {
      updatedSegments: lines.length,
      filePath: relativeDataPath('traffic', TRAFFIC_FILE),
      ...(job ? { jobId: job.id } : {}),
    };
  }
}
