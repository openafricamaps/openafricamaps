import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  configuredProvider,
  type BasemapMeta,
  type BasemapProvider,
} from '../../tools/basemap-meta';
import { PublicApiError } from '../public-api.errors';
import { PublicGeoService } from '../public-geo.service';
import { BasemapReader } from './basemap.reader';
import { buildStyle, type StyleTheme } from './basemap-style';
import {
  buildProtomapsStyle,
  PROTOMAPS_THEMES,
  type ProtomapsTheme,
} from './protomaps-style';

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

/** Map styles and tiles: the basemap (PMTiles) and the boundaries overlay (PostGIS). */
@Injectable()
export class MapsService {
  constructor(
    private readonly geo: PublicGeoService,
    private readonly basemap: BasemapReader,
    private readonly prisma: PrismaService,
  ) {}

  async activeProvider(): Promise<BasemapProvider> {
    const basemap = await this.basemap.basemap();
    return basemap?.meta.provider ?? fallbackMeta().provider;
  }

  async catalogue(baseUrl: string) {
    const provider = await this.activeProvider();
    return stylesForProvider(provider).map((style) => ({
      ...style,
      url: `${baseUrl}/maps/styles/${style.id}`,
    }));
  }

  async style(
    rawId: string,
    baseUrl: string,
    options: { lang?: string | null; key?: string | null },
  ): Promise<Record<string, unknown>> {
    const provider = await this.activeProvider();
    const theme = resolveStyleId(rawId, provider);
    if (!theme) {
      const available = stylesForProvider(provider).map((s) => s.id);
      throw PublicApiError.notFound(
        `Style "${rawId}" is not available for the active ${provider} basemap. Available styles: ${available.join(', ')}.`,
      );
    }
    const assetsUrl = new URL(baseUrl).origin;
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
    const [countries, basemap] = await Promise.all([
      this.geo.listCountries(),
      this.basemap.basemap(),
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
      glyphs: `${origin}/static/maps/fonts/{fontstack}/{range}.pbf`,
      ...(meta.provider === 'protomaps'
        ? { sprites: `${origin}/static/maps/sprites/protomaps/{flavor}` }
        : {}),
      coverage: { countries: countries.map((c) => c.code) },
    };
  }

  /** Administrative boundaries of READY countries as a vector tile, or null when empty. */
  async adminTile(z: number, x: number, y: number): Promise<Buffer | null> {
    const rows = await this.prisma.$queryRaw<Array<{ tile: Buffer | null }>>`
      SELECT admin_area_tiles(${z}::int, ${x}::int, ${y}::int) AS tile`;
    const tile = rows[0]?.tile;
    return tile && tile.length > 0 ? Buffer.from(tile) : null;
  }
}
