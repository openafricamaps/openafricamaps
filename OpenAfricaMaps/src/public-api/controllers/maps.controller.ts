import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { MapsService } from '../maps/maps.service';
import type { StyleTheme } from '../maps/basemap-style';
import {
  sanitizeMarkerColor,
  type StaticMarker,
} from '../maps/static-map.renderer';
import type { StaticMapFormat } from '../maps/static-map.raster';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { EndpointScope } from '../decorators/endpoint-scope.decorator';
import { RateLimitCost } from '../decorators/rate-limit-cost.decorator';
import type { PublicRequest } from '../guards/api-key.guard';
import { publicBaseUrl } from '../public-base-url';
import { parseLatLng } from '../coordinates';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { Feature } from '../decorators/feature.decorator';
import { API } from '../api-catalog';
import { keepAnswer } from './cache-policy';

@Controller('maps')
@PublicApiEndpoint()
@EndpointScope('styles')
export class PublicMapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('styles')
  @ApiTags(API.mapTiles)
  @ApiOperation({
    summary: 'List the map styles available for the active basemap',
  })
  async catalogue(@Req() req: PublicRequest) {
    const styles = await this.maps.catalogue(publicBaseUrl(req));
    return { data: styles, meta: { count: styles.length } };
  }

  @Get('metadata')
  @ApiTags(API.mapTiles)
  @ApiOperation({
    summary: 'Low-level map configuration',
    description:
      'Tile URLs, provider, schema and coverage, for clients that build their own style.',
  })
  async metadata(@Req() req: PublicRequest) {
    return { data: await this.maps.metadata(publicBaseUrl(req)) };
  }

  @Get('styles/:id')
  @ApiTags(API.mapTiles)
  @ApiOperation({
    summary: 'Get a MapLibre style',
    description:
      'A `style.json` to pass to `new maplibregl.Map({ style })`. Tile URLs carry your key when it is a public one, or when you sent it as `?key=`. With a secret key in the `Authorization` header they do not: send the same header for the tiles.',
  })
  @ApiParam({
    name: 'id',
    enum: ['light', 'dark', 'white', 'grayscale', 'black'],
    description:
      'Style identifier from GET /maps/styles (oam: light, dark; protomaps: light, dark, white, grayscale, black).',
  })
  @ApiQuery({
    name: 'lang',
    required: false,
    example: 'fr',
    description:
      'Preferred label language; falls back to local and Latin-script names.',
  })
  async style(
    @Param('id') id: string,
    @Query('lang') lang: string | undefined,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    const language =
      lang && /^[a-z]{2,3}$/i.test(lang) ? lang.toLowerCase() : null;
    const presentedKey = req.apiContext?.presentedKey ?? null;
    const styleJson = await this.maps.style(id, publicBaseUrl(req), {
      lang: language,
      key: req.apiContext?.addressKey ?? null,
    });
    res.setHeader('Vary', 'Authorization');
    res.setHeader(
      'Cache-Control',
      presentedKey ? 'private, no-store' : 'public, max-age=300',
    );
    res.json(styleJson);
  }

  @Get('static')
  @ApiTags(API.staticMaps)
  @Feature('staticMaps')
  @RateLimitCost(5)
  @ApiOperation({
    summary: 'Render a static map (SVG, PNG or WebP)',
    description:
      'Server-side snapshot rendered directly from the active PMTiles basemap, with optional markers, route polyline overlays, retina scale and PNG/WebP rasterization.',
  })
  @ApiQuery({ name: 'center', required: true, example: '12.6392,-8.0028' })
  @ApiQuery({ name: 'zoom', required: false, example: '13' })
  @ApiQuery({ name: 'size', required: false, example: '600x400' })
  @ApiQuery({ name: 'theme', required: false, enum: ['light', 'dark'] })
  @ApiQuery({ name: 'format', required: false, enum: ['svg', 'png', 'webp'] })
  @ApiQuery({ name: 'scale', required: false, enum: ['1', '2'] })
  @ApiQuery({ name: 'quality', required: false, example: '85' })
  @ApiQuery({
    name: 'markers',
    required: false,
    example: '12.6392,-8.0028,#E63946,A',
  })
  @ApiQuery({
    name: 'path',
    required: false,
    example: '12.6392,-8.0028;12.65,-7.99',
  })
  async staticMap(
    @Query('center') centerRaw: string | undefined,
    @Query('zoom') zoomRaw: string | undefined,
    @Query('size') sizeRaw: string | undefined,
    @Query('theme') themeRaw: string | undefined,
    @Query('format') formatRaw: string | undefined,
    @Query('scale') scaleRaw: string | undefined,
    @Query('quality') qualityRaw: string | undefined,
    @Query('markers') markersRaw: string | undefined,
    @Query('path') pathRaw: string | undefined,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    if (!centerRaw || centerRaw.trim() === '') {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        'Query parameter "center" (lat,lng) is required.',
        'center',
      );
    }
    const center = parseLatLng(centerRaw, 'center');
    const zoom = parseZoom(zoomRaw);
    const { width, height } = parseSize(sizeRaw);
    const theme = parseTheme(themeRaw);
    const format = parseFormat(formatRaw);
    const scale = parseScale(scaleRaw);
    const quality = parseQuality(qualityRaw);
    const markers = parseMarkers(markersRaw);
    const path = parsePath(pathRaw);

    const rendered = await this.maps.renderStaticMapImage({
      centerLat: center.latitude,
      centerLng: center.longitude,
      zoom,
      width,
      height,
      theme,
      format,
      scale,
      quality,
      markers,
      path,
    });
    res.setHeader('ETag', rendered.etag);
    keepAnswer(req, res, 300);
    const ifNoneMatch = req.headers['if-none-match'];
    if (
      typeof ifNoneMatch === 'string' &&
      ifNoneMatch
        .split(',')
        .map((s) => s.trim().replace(/^W\//, ''))
        .some((s) => s === '*' || s === rendered.etag)
    ) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', rendered.contentType);
    if (rendered.contentType.startsWith('image/svg+xml')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    res.send(rendered.body);
  }
}

function parseZoom(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return 13;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 18) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "zoom" must be a number between 0 and 18.',
      'zoom',
    );
  }
  return value;
}

function parseSize(raw: string | undefined): { width: number; height: number } {
  if (!raw || raw.trim() === '') return { width: 600, height: 400 };
  const match = /^(\d{2,4})x(\d{2,4})$/i.exec(raw.trim());
  if (!match) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "size" must be formatted as <width>x<height> (e.g. 600x400).',
      'size',
    );
  }
  const width = Math.max(64, Math.min(1280, Number.parseInt(match[1], 10)));
  const height = Math.max(64, Math.min(1280, Number.parseInt(match[2], 10)));
  return { width, height };
}

function parseTheme(raw: string | undefined): StyleTheme {
  if (!raw || raw.trim() === '') return 'light';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'light' || normalized === 'dark') return normalized;
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Parameter "theme" must be "light" or "dark".',
    'theme',
  );
}

function parseMarkers(raw: string | undefined): StaticMarker[] {
  if (!raw || raw.trim() === '') return [];
  const entries = raw
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (entries.length > 50) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Too many markers (maximum 50).',
      'markers',
    );
  }
  return entries.map((entry) => {
    const parts = entry.split(',');
    if (parts.length < 2) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Invalid marker "${entry}". Expected lat,lng[,color[,label]].`,
        'markers',
      );
    }
    const point = parseLatLng(`${parts[0]},${parts[1]}`, 'markers');
    const color = sanitizeMarkerColor(parts[2]);
    const label = parts.slice(3).join(',').trim() || undefined;
    return {
      lat: point.latitude,
      lng: point.longitude,
      color,
      ...(label ? { label } : {}),
    };
  });
}

function parsePath(raw: string | undefined): Array<readonly [number, number]> {
  if (!raw || raw.trim() === '') return [];
  const points = raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  if (points.length > 200) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Too many path vertices (maximum 200).',
      'path',
    );
  }
  return points.map((pair) => {
    const pt = parseLatLng(pair, 'path');
    return [pt.latitude, pt.longitude] as const;
  });
}

function parseFormat(raw: string | undefined): StaticMapFormat {
  if (!raw || raw.trim() === '') return 'svg';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'svg' || normalized === 'png' || normalized === 'webp') {
    return normalized;
  }
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Parameter "format" must be "svg", "png" or "webp".',
    'format',
  );
}

function parseScale(raw: string | undefined): 1 | 2 {
  if (!raw || raw.trim() === '') return 1;
  const val = Number(raw);
  if (val === 1 || val === 2) return val;
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Parameter "scale" must be 1 or 2.',
    'scale',
  );
}

function parseQuality(raw: string | undefined): number {
  if (!raw || raw.trim() === '') return 85;
  const val = Number(raw);
  if (!Number.isFinite(val) || val < 10 || val > 100) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Parameter "quality" must be between 10 and 100.',
      'quality',
    );
  }
  return Math.round(val);
}
