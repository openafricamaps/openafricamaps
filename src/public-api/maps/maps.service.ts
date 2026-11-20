import { createHash } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import {
  configuredProvider,
  type BasemapMeta,
  type BasemapProvider,
} from '../../tools/basemap-meta';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';
import { PublicGeoService } from '../public-geo.service';
import { BasemapReader } from './basemap.reader';
import {
  buildHybridStyle,
  buildSatelliteStyle,
  buildStyle,
  type StyleTheme,
} from './basemap-style';
import {
  renderStaticMapSvg,
  type StaticMapRequest,
} from './static-map.renderer';
import {
  rasterizeStaticSvg,
  type StaticMapFormat,
} from './static-map.raster';
import {
  buildProtomapsHybridStyle,
  buildProtomapsStyle,
  PROTOMAPS_THEMES,
  type ProtomapsTheme,
} from './protomaps-style';
import { SatelliteReader } from './satellite.reader';

export interface MapStyleDescriptor {
  id: string;
  name: string;
  description: string;
}

export const OAM_STYLES: MapStyleDescriptor[] = [
  {
    id: 'light',
    name: 'Light',
    description: 'Light basemap, readable in full sun.',
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Same map on a dark palette, for night use.',
  },
];

export const PROTOMAPS_STYLES: MapStyleDescriptor[] = [
  {
    id: 'light',
    name: 'Light',
    description: 'Protomaps light basemap.',
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Protomaps dark basemap, for night use.',
  },
  {
    id: 'white',
    name: 'White',
    description: 'Clean white canvas for data overlays.',
  },
  {
    id: 'grayscale',
    name: 'Grayscale',
    description: 'Neutral monochrome basemap for overlays.',
  },
  {
    id: 'black',
    name: 'Black',
    description: 'High-contrast black basemap for night overlays.',
  },
];

/** Former OpenAfricaMaps style ids, still accepted for OAM basemaps. */
const OAM_STYLE_ALIASES: Record<string, StyleTheme> = {
  standard: 'light',
  black: 'dark',
};

export function stylesForProvider(
  provider: BasemapProvider,
): MapStyleDescriptor[] {
  return provider === 'protomaps' ? PROTOMAPS_STYLES : OAM_STYLES;
}

export function resolveStyleId(
  raw: string,
  provider: BasemapProvider = 'oam',
): string | null {
  const id = raw.replace(/\.json$/i, '').toLowerCase();
  if (provider === 'protomaps') {
    return (PROTOMAPS_THEMES as readonly string[]).includes(id) ? id : null;
  }
  if (id === 'light' || id === 'dark') return id;
  return OAM_STYLE_ALIASES[id] ?? null;
}

function fallbackMeta(): Pick<BasemapMeta, 'provider' | 'schema' | 'maxzoom'> {
  let provider: BasemapProvider = 'oam';
  try {
    provider = configuredProvider();
  } catch {
    provider = 'oam';
  }
  return provider === 'protomaps'
    ? { provider: 'protomaps', schema: 'protomaps-v4', maxzoom: 15 }
    : { provider: 'oam', schema: 'openmaptiles', maxzoom: 14 };
}

const ADMIN_TILE_TTL_SECONDS = 3600;
const ADMIN_TILE_LRU_LIMIT = 500;

const SATELLITE_STYLES: MapStyleDescriptor[] = [
  {
    id: 'satellite',
    name: 'Satellite',
    description: 'Cloudless satellite raster imagery.',
  },
  {
    id: 'hybrid',
    name: 'Hybrid',
    description:
      'Satellite imagery overlaid with roads, borders and multilingual labels.',
  },
];

/** Map styles and tiles: the basemap (PMTiles) and the boundaries overlay (PostGIS). */
@Injectable()
export class MapsService {
  private readonly adminTileLru = new Map<string, Buffer | null>();

  constructor(
    private readonly geo: PublicGeoService,
    private readonly basemap: BasemapReader,
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
    @Optional() private readonly satellite?: SatelliteReader,
  ) {}

  async activeProvider(): Promise<BasemapProvider> {
    const basemap = await this.basemap.basemap();
    return basemap?.meta.provider ?? fallbackMeta().provider;
  }

  async catalogue(baseUrl: string) {
    const [provider, satAvailable] = await Promise.all([
      this.activeProvider(),
      this.satellite?.isAvailable() ?? Promise.resolve(false),
    ]);
    const list = [
      ...stylesForProvider(provider),
      ...(satAvailable ? SATELLITE_STYLES : []),
    ];
    return list.map((style) => ({
      ...style,
      url: `${baseUrl}/maps/styles/${style.id}`,
    }));
  }

  async style(
    rawId: string,
    baseUrl: string,
    options: { lang?: string | null; key?: string | null },
  ): Promise<Record<string, unknown>> {
    const cleanId = rawId.replace(/\.json$/i, '').toLowerCase();
    const assetsUrl = new URL(baseUrl).origin;
    const provider = await this.activeProvider();

    if (cleanId === 'satellite' || cleanId === 'hybrid') {
      const satDesc = await this.satellite?.descriptor(baseUrl, options.key);
      if (satDesc?.available && satDesc.tiles) {
        if (cleanId === 'satellite') {
          return buildSatelliteStyle({
            assetsUrl,
            satelliteTiles: [satDesc.tiles],
            maxzoom: satDesc.maxzoom,
            attribution: satDesc.attribution ?? '© OpenAfricaMaps',
          });
        }
        if (provider === 'protomaps') {
          return buildProtomapsHybridStyle({
            baseUrl,
            assetsUrl,
            satelliteTiles: [satDesc.tiles],
            satelliteMaxzoom: satDesc.maxzoom,
            satelliteAttribution: satDesc.attribution ?? '© OpenAfricaMaps',
            lang: options.lang,
            key: options.key,
          });
        }
        return buildHybridStyle({
          baseUrl,
          assetsUrl,
          satelliteTiles: [satDesc.tiles],
          maxzoom: satDesc.maxzoom,
          attribution: satDesc.attribution ?? '© OpenAfricaMaps',
          lang: options.lang,
          key: options.key,
        });
      }
    }

    const theme = resolveStyleId(rawId, provider);
    if (!theme) {
      const available = stylesForProvider(provider).map((s) => s.id);
      throw PublicApiError.notFound(
        `Style "${rawId}" is not available for the active ${provider} basemap. Available styles: ${available.join(', ')}.`,
      );
    }
    if (provider === 'protomaps') {
      return buildProtomapsStyle({
        theme: theme as ProtomapsTheme,
        baseUrl,
        assetsUrl,
        lang: options.lang,
        key: options.key,
      });
    }
    return buildStyle({
      theme: theme as StyleTheme,
      baseUrl,
      assetsUrl,
      lang: options.lang,
      key: options.key,
    });
  }

  async metadata(baseUrl: string): Promise<Record<string, unknown>> {
    const [countries, basemap, satDesc] = await Promise.all([
      this.geo.listCountries(),
      this.basemap.basemap(),
      this.satellite?.descriptor(baseUrl) ??
        Promise.resolve({
          available: false,
          tiles: null,
          maxzoom: 14,
          attribution: null,
        }),
    ]);
    const meta = basemap?.meta ?? fallbackMeta();
    const origin = new URL(baseUrl).origin;
    return {
      stylesUrl: `${baseUrl}/maps/styles`,
      basemap: {
        tiles: `${baseUrl}/tiles/basemap/{z}/{x}/{y}.pbf`,
        provider: meta.provider,
        schema: meta.schema,
        maxzoom: meta.maxzoom,
        version: basemap?.version ?? null,
        ...(basemap?.meta.bbox ? { bbox: basemap.meta.bbox } : {}),
      },
      overlay: {
        tiles: `${baseUrl}/tiles/admin/{z}/{x}/{y}.pbf`,
        layers: ['admin_area'],
      },
      satellite: satDesc,
      glyphs: `${origin}/static/maps/fonts/{fontstack}/{range}.pbf`,
      sprites:
        meta.provider === 'protomaps'
          ? `${origin}/static/maps/sprites/protomaps/{flavor}`
          : `${origin}/static/maps/sprites/oam/{flavor}`,
      coverage: { countries: countries.map((c) => c.code) },
    };
  }

  /** Administrative boundaries of READY countries as a vector tile (Redis + LRU cached). */
  async adminTile(z: number, x: number, y: number): Promise<Buffer | null> {
    const key = `oam:tiles:admin:${z}:${x}:${y}`;
    if (this.adminTileLru.has(key)) {
      const hit = this.adminTileLru.get(key) ?? null;
      // Refresh LRU position
      this.adminTileLru.delete(key);
      this.adminTileLru.set(key, hit);
      return hit;
    }

    if (this.redis) {
      const cached = await this.redis.get<string>(key);
      if (typeof cached === 'string') {
        const buf = cached === '' ? null : Buffer.from(cached, 'base64');
        this.rememberAdminTile(key, buf);
        return buf;
      }
    }

    const rows = await this.prisma.$queryRaw<Array<{ tile: Buffer | null }>>`
      SELECT admin_area_tiles(${z}::int, ${x}::int, ${y}::int) AS tile`;
    const raw = rows[0]?.tile;
    const tile = raw && raw.length > 0 ? Buffer.from(raw) : null;
    this.rememberAdminTile(key, tile);
    if (this.redis) {
      this.redis
        .set(key, tile ? tile.toString('base64') : '', ADMIN_TILE_TTL_SECONDS)
        .catch(() => {});
    }
    return tile;
  }

  /** Renders an SVG static map from the active basemap PMTiles plus optional overlays. */
  async renderStaticMap(req: StaticMapRequest): Promise<string> {
    const basemap = await this.basemap.basemap();
    if (!basemap) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'Basemap tiles are not ready yet.',
      );
    }
    return renderStaticMapSvg(
      req,
      async (z, x, y) => (await this.basemap.tile(z, x, y))?.data ?? null,
      basemap.meta.maxzoom,
    );
  }

  /** Renders SVG, PNG or WebP static maps with ETag and optional Redis raster caching. */
  async renderStaticMapImage(
    req: StaticMapRequest & {
      format?: StaticMapFormat;
      scale?: 1 | 2;
      quality?: number;
    },
  ): Promise<{ body: string | Buffer; contentType: string; etag: string }> {
    const basemap = await this.basemap.basemap();
    if (!basemap) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'Basemap tiles are not ready yet.',
      );
    }
    const format: StaticMapFormat = req.format ?? 'svg';
    const scale: 1 | 2 = req.scale === 2 ? 2 : 1;
    const quality = req.quality ?? 85;
    const digest = createHash('sha256')
      .update(
        JSON.stringify({
          v: basemap.version,
          centerLat: req.centerLat,
          centerLng: req.centerLng,
          zoom: req.zoom,
          width: req.width,
          height: req.height,
          theme: req.theme,
          markers: req.markers,
          path: req.path,
          format,
          scale,
          quality,
        }),
      )
      .digest('hex')
      .slice(0, 24);
    const etag = `"sm-${digest}"`;

    if (format === 'svg') {
      const svg = await renderStaticMapSvg(
        req,
        async (z, x, y) => (await this.basemap.tile(z, x, y))?.data ?? null,
        basemap.meta.maxzoom,
      );
      return {
        body: svg,
        contentType: 'image/svg+xml; charset=utf-8',
        etag,
      };
    }

    const contentType = format === 'png' ? 'image/png' : 'image/webp';
    const cacheKey = `oam:static-map:${digest}`;
    if (this.redis) {
      const cached = await this.redis.get<string>(cacheKey);
      if (typeof cached === 'string' && cached.length > 0) {
        return {
          body: Buffer.from(cached, 'base64'),
          contentType,
          etag,
        };
      }
    }

    const svg = await renderStaticMapSvg(
      req,
      async (z, x, y) => (await this.basemap.tile(z, x, y))?.data ?? null,
      basemap.meta.maxzoom,
    );
    const buffer = await rasterizeStaticSvg(svg, {
      format,
      width: req.width,
      height: req.height,
      scale,
      quality,
    });
    if (this.redis) {
      this.redis.set(cacheKey, buffer.toString('base64'), 300).catch(() => {});
    }
    return { body: buffer, contentType, etag };
  }

  private rememberAdminTile(key: string, value: Buffer | null): void {
    if (this.adminTileLru.size >= ADMIN_TILE_LRU_LIMIT) {
      const oldest = this.adminTileLru.keys().next();
      if (!oldest.done) this.adminTileLru.delete(oldest.value);
    }
    this.adminTileLru.set(key, value);
  }
}
