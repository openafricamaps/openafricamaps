import { existsSync } from 'fs';
import { join } from 'path';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { parseTile } from '../controllers/tiles.controller';
import { buildStyle, STYLE_FONTS, type StyleTheme } from './basemap-style';
import { resolveStyleId } from './maps.service';

const options = {
  baseUrl: 'https://maps.example.org/v1',
  assetsUrl: 'https://maps.example.org',
};

describe('basemap styles', () => {
  it.each<StyleTheme>(['light', 'dark'])(
    'the %s style is a valid MapLibre style',
    (theme) => {
      const errors = validateStyleMin(
        buildStyle({ ...options, theme }) as Parameters<
          typeof validateStyleMin
        >[0],
      );
      expect(errors.map((e) => e.message)).toEqual([]);
    },
  );

  it('points its sources at the API tiles', () => {
    const style = buildStyle({ ...options, theme: 'light' }) as {
      sources: Record<string, { tiles: string[]; attribution: string }>;
      glyphs: string;
    };
    expect(style.sources.basemap.tiles).toEqual([
      'https://maps.example.org/v1/tiles/basemap/{z}/{x}/{y}.pbf',
    ]);
    expect(style.sources.oam.tiles[0]).toContain('/v1/tiles/admin/');
    expect(style.sources.basemap.attribution).toContain('OpenStreetMap');
    expect(style.glyphs).toBe(
      'https://maps.example.org/static/maps/fonts/{fontstack}/{range}.pbf',
    );
  });

  it('carries the API key in tile URLs when one was presented', () => {
    const style = buildStyle({ ...options, theme: 'dark', key: 'a b&c' }) as {
      sources: Record<string, { tiles: string[] }>;
    };
    expect(style.sources.basemap.tiles[0]).toMatch(/\?key=a%20b%26c$/);
    expect(style.sources.oam.tiles[0]).toMatch(/\?key=a%20b%26c$/);
  });

  it('prefers the requested language, then Latin names', () => {
    const style = buildStyle({ ...options, theme: 'light', lang: 'fr' }) as {
      layers: Array<{ id: string; layout?: Record<string, unknown> }>;
    };
    const city = style.layers.find((l) => l.id === 'place-city');
    expect(city?.layout?.['text-field']).toEqual([
      'coalesce',
      ['get', 'name:fr'],
      ['get', 'name:latin'],
      ['get', 'name'],
    ]);
  });

  it('only requests fonts the API serves', () => {
    const fontsDir = join(process.cwd(), 'assets', 'maps', 'fonts');
    for (const font of STYLE_FONTS) {
      // Latin-1, plus the extended Latin ranges of Bambara, Wolof, Hausa,
      // Yoruba… (ɛ, ɔ, ɲ, ŋ, ẹ).
      for (const range of ['0-255', '256-511', '512-767', '7680-7935']) {
        expect(existsSync(join(fontsDir, font, `${range}.pbf`))).toBe(true);
      }
    }
  });
});

describe('style ids', () => {
  it('accepts the current ids and the former ones', () => {
    expect(resolveStyleId('light')).toBe('light');
    expect(resolveStyleId('dark.json')).toBe('dark');
    expect(resolveStyleId('standard')).toBe('light');
    expect(resolveStyleId('waze')).toBeNull();
  });
});

describe('parseTile', () => {
  it('accepts z/x/y with an optional extension', () => {
    expect(parseTile('3', '4', '5.pbf')).toEqual({ z: 3, x: 4, y: 5 });
    expect(parseTile('0', '0', '0')).toEqual({ z: 0, x: 0, y: 0 });
  });

  it('refuses tiles outside the grid or beyond zoom 14', () => {
    expect(() => parseTile('2', '4', '0')).toThrow(/Invalid tile/);
    expect(() => parseTile('15', '0', '0')).toThrow(/Invalid tile/);
    expect(() => parseTile('a', '0', '0')).toThrow(/Invalid tile/);
  });
});
