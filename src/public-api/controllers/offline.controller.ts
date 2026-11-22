import { createReadStream } from 'node:fs';
import { Controller, Get, Header, Param, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import type { PublicRequest } from '../guards/api-key.guard';
import { OfflinePacksService } from '../offline/offline-packs.service';
import { publicBaseUrl } from '../public-base-url';

@ApiTags('Public · Offline Maps')
@Controller('offline')
@PublicApiEndpoint()
@EndpointScope('offline')
export class PublicOfflineController {
  constructor(private readonly offline: OfflinePacksService) {}

  @Get('packs')
  @ApiOperation({
    summary: 'List downloadable offline PMTiles packs',
  })
  async list(@Req() req: PublicRequest) {
    const base = publicBaseUrl(req);
    const packs = await this.offline.listPacks();
    return {
      data: packs.map((pack) => ({
        ...pack,
        downloadUrl: `${base}/offline/packs/${pack.id}/download`,
      })),
      meta: { count: packs.length },
    };
  }

  @Get('packs/:id/download')
  @Header('Accept-Ranges', 'bytes')
  @ApiParam({ name: 'id', example: 'bamako' })
  @ApiOperation({
    summary: 'Download an offline PMTiles archive (supports HTTP Range)',
  })
  async download(
    @Param('id') id: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const { meta, filePath, size } = await this.offline.resolveDownload(id);
    const etag = `"${meta.sha256}"`;
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    res.setHeader('ETag', etag);
    res.setHeader('Content-Type', 'application/vnd.pmtiles');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${meta.id}.pmtiles"`,
    );
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string') {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match || (!match[1] && !match[2])) {
        res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
        return;
      }
      let start: number;
      let end: number;
      if (!match[1]) {
        const suffix = Number.parseInt(match[2], 10);
        if (!Number.isInteger(suffix) || suffix <= 0) {
          res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
          return;
        }
        start = Math.max(0, size - suffix);
        end = size - 1;
      } else {
        start = Number.parseInt(match[1], 10);
        end = match[2]
          ? Math.min(size - 1, Number.parseInt(match[2], 10))
          : size - 1;
      }
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start > end ||
        start >= size
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(size));
    createReadStream(filePath).pipe(res);
  }
}
