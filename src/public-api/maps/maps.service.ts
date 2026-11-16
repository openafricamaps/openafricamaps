import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PublicGeoService } from '../public-geo.service';
import { BasemapReader } from './basemap.reader';
import { buildStyle, type StyleTheme } from './basemap-style';

export interface MapStyleDescriptor {
  id: StyleTheme;
  name: string;
  description: string;
}

export const MAP_STYLES: MapStyleDescriptor[] = [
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

/** Former style ids, still accepted. */
const STYLE_ALIASES: Record<string, StyleTheme> = {
  standard: 'light',
  black: 'dark',
};

export function resolveStyleId(raw: string): StyleTheme | null {
  const id = raw.replace(/\.json$/i, '').toLowerCase();
  if (id === 'light' || id === 'dark') return id;
  return STYLE_ALIASES[id] ?? null;
}

/** Map styles and tiles: the basemap (PMTiles) and the boundaries overlay (PostGIS). */
@Injectable()
export class MapsService {
  constructor(
    private readonly geo: PublicGeoService,
    private readonly basemap: BasemapReader,
    private readonly prisma: PrismaService,
  ) {}

  catalogue(baseUrl: string) {
    return MAP_STYLES.map((style) => ({
      ...style,
      url: `${baseUrl}/maps/styles/${style.id}`,
    }));
  }

  style(
    theme: StyleTheme,
    baseUrl: string,
    options: { lang?: string | null; key?: string | null },
  ): Record<string, unknown> {
    return buildStyle({
      theme,
      baseUrl,
      assetsUrl: new URL(baseUrl).origin,
      lang: options.lang,
      key: options.key,
    });
  }

  async metadata(baseUrl: string): Promise<Record<string, unknown>> {
    const [countries, basemap] = await Promise.all([
      this.geo.listCountries(),
      this.basemap.basemap(),
    ]);
    return {
      stylesUrl: `${baseUrl}/maps/styles`,
      basemap: {
        tiles: `${baseUrl}/tiles/basemap/{z}/{x}/{y}.pbf`,
        schema: 'openmaptiles',
        maxzoom: 14,
        version: basemap?.version ?? null,
      },
      overlay: {
        tiles: `${baseUrl}/tiles/admin/{z}/{x}/{y}.pbf`,
        layers: ['admin_area'],
      },
      glyphs: `${new URL(baseUrl).origin}/static/maps/fonts/{fontstack}/{range}.pbf`,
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
