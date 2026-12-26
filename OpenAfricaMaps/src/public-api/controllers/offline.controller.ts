import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import type { PublicRequest } from '../guards/api-key.guard';
import { OfflinePacksService } from '../offline/offline-packs.service';
import { publicBaseUrl } from '../public-base-url';
import { sendRangedFile } from './ranged-file';
import { Feature } from '../decorators/feature.decorator';
import { API } from '../api-catalog';

const CACHE_CONTROL = 'public, max-age=86400';

@ApiTags(API.offlineMaps)
@Controller('maps/offline')
@PublicApiEndpoint()
@Feature('offlineMaps')
@EndpointScope('offline')
export class PublicOfflineController {
  constructor(private readonly offline: OfflinePacksService) {}

  @Get('packs')
  @ApiOperation({
    summary: 'List downloadable offline packs (PMTiles map, SQLite search)',
  })
  async list(@Req() req: PublicRequest) {
    const base = publicBaseUrl(req);
    const packs = await this.offline.listPacks();
    return {
      data: packs.map((pack) => ({
        ...pack,
        downloadUrl: `${base}/maps/offline/packs/${pack.id}/download`,
        // Packs built before the search database existed have none.
        ...(pack.search
          ? { searchUrl: `${base}/maps/offline/packs/${pack.id}/search` }
          : {}),
      })),
      meta: { count: packs.length },
    };
  }

  @Get('packs/:id/download')
  @ApiParam({ name: 'id', example: 'bamako' })
  @ApiOperation({
    summary: 'Download an offline PMTiles archive (supports HTTP Range)',
  })
  async download(
    @Param('id') id: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.offline.resolveDownload(id);
    sendRangedFile(req, res, {
      ...file,
      contentType: 'application/vnd.pmtiles',
      cacheControl: CACHE_CONTROL,
    });
  }

  @Get('packs/:id/search')
  @ApiParam({ name: 'id', example: 'bamako' })
  @ApiOperation({
    summary: 'Download the search database of a pack (supports HTTP Range)',
    description:
      'SQLite file with the localities, streets and places of the pack: FTS5 index on names, R-Tree on positions. 404 for packs built without one.',
  })
  async search(
    @Param('id') id: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.offline.resolveSearch(id);
    sendRangedFile(req, res, {
      ...file,
      contentType: 'application/vnd.sqlite3',
      cacheControl: CACHE_CONTROL,
    });
  }
}
