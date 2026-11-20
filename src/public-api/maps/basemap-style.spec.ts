import { existsSync } from 'fs';
import { join } from 'path';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { parseTile } from '../controllers/tiles.controller';
import {
  buildHybridStyle,
  buildSatelliteStyle,
  buildStyle,
  STYLE_FONTS,
  type StyleTheme,
} from './basemap-style';
import { resolveStyleId } from './maps.service';
import {
  buildProtomapsHybridStyle,
  buildProtomapsStyle,
  PROTOMAPS_THEMES,
  type ProtomapsTheme,
} from './protomaps-style';

const options = {
  baseUrl: 'https://maps.example.org/v1',
  assetsUrl: 'https://maps.example.org',
};

const AFRICAN_FONT_RANGES = [
  '0-255', // Basic Latin, Latin-1
  '256-511', // Latin Extended A/B (Bambara, Wolof, Hausa)
  '512-767', // IPA extensions (ɛ, ɔ)
  '768-1023', // Combining diacritics
  '1536-1791', // Arabic
  '1792-2047', // Arabic Supplement, N'Ko
  '2048-2303', // Arabic Extended-A/B (Ajami)
  '4608-4863', // Ethiopic
  '4864-5119', // Ethiopic Supplement
  '7680-7935', // Latin Extended Additional (Yoruba, Igbo, Ewe)
  '8192-8447', // General punctuation
  '8448-8703', // Symbols
  '11264-11519', // Latin Extended-C, Coptic
  '11520-11775', // Tifinagh, Ethiopic Extended
  '42240-42495', // Vai
  '42496-42751', // Vai, Bamum
  '42752-43007', // Latin Extended-D
  '43776-44031', // Ethiopic Extended-A, Latin Extended-E
  '64256-64511', // Arabic Presentation Forms-A
  '64512-64767',
  '64768-65023',
  '65024-65279', // Arabic Presentation Forms-B
];

describe('OpenAfricaMaps basemap styles', () => {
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

  it('prefers the requested language, then local script names, then Latin fallback', () => {
    const withLang = buildStyle({ ...options, theme: 'light', lang: 'fr' }) as {
      layers: Array<{ id: string; layout?: Record<string, unknown> }>;
    };
    const cityFr = withLang.layers.find((l) => l.id === 'place-city');
    expect(cityFr?.layout?.['text-field']).toEqual([
      'coalesce',
      ['get', 'name:fr'],
      ['get', 'name'],
      ['get', 'name:latin'],
    ]);

    const defaultLang = buildStyle({ ...options, theme: 'light' }) as {
      layers: Array<{ id: string; layout?: Record<string, unknown> }>;
    };
    const cityDefault = defaultLang.layers.find((l) => l.id === 'place-city');
    expect(cityDefault?.layout?.['text-field']).toEqual([
      'coalesce',
      ['get', 'name'],
      ['get', 'name:latin'],
    ]);
  });

  it('only requests fonts the API serves across African scripts', () => {
    const fontsDir = join(process.cwd(), 'assets', 'maps', 'fonts');
    for (const font of STYLE_FONTS) {
      for (const range of AFRICAN_FONT_RANGES) {
        expect(existsSync(join(fontsDir, font, `${range}.pbf`))).toBe(true);
      }
    }
  });

  it('bundles the OAM sprite files for light and dark themes', () => {
    const spritesDir = join(process.cwd(), 'assets', 'maps', 'sprites', 'oam');
    for (const theme of ['light', 'dark']) {
      for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) {
        expect(existsSync(join(spritesDir, `${theme}${suffix}`))).toBe(true);
      }
    }
  });
});

describe('Protomaps basemap styles', () => {
  it.each<ProtomapsTheme>(PROTOMAPS_THEMES)(
    'the %s style is a valid MapLibre style with COD-AB boundaries',
    (theme) => {
      const style = buildProtomapsStyle({
        ...options,
        theme,
        lang: 'fr',
      }) as Parameters<typeof validateStyleMin>[0] & {
        sprite: string;
        glyphs: string;
        sources: Record<string, { tiles: string[]; maxzoom: number }>;
        layers: Array<{ id: string; source?: string; type: string }>;
      };

      const errors = validateStyleMin(style);
      expect(errors.map((e) => e.message)).toEqual([]);
      expect(style.sources.basemap.maxzoom).toBe(15);
      expect(style.sources.oam.tiles[0]).toContain('/v1/tiles/admin/');
      expect(style.sprite).toBe(
        `https://maps.example.org/static/maps/sprites/protomaps/${theme}`,
      );
      expect(style.glyphs).toBe(
        'https://maps.example.org/static/maps/fonts/{fontstack}/{range}.pbf',
      );
      const adminIndex = style.layers.findIndex((l) => l.id === 'admin-area');
      const firstSymbol = style.layers.findIndex((l) => l.type === 'symbol');
      expect(adminIndex).toBeGreaterThan(-1);
      expect(adminIndex).toBeLessThan(firstSymbol);
    },
  );

  it('keeps label layers when no lang query parameter is given', () => {
    const style = buildProtomapsStyle({ ...options, theme: 'light' }) as {
      layers: Array<{ type: string }>;
    };
    expect(style.layers.some((l) => l.type === 'symbol')).toBe(true);
  });

  it('carries the API key in tile URLs', () => {
    const style = buildProtomapsStyle({
      ...options,
      theme: 'grayscale',
      key: 'a b&c',
    }) as { sources: Record<string, { tiles: string[] }> };
    expect(style.sources.basemap.tiles[0]).toMatch(/\?key=a%20b%26c$/);
    expect(style.sources.oam.tiles[0]).toMatch(/\?key=a%20b%26c$/);
  });

  it('bundles the v4 sprite files for every Protomaps flavor', () => {
    const spritesDir = join(
      process.cwd(),
      'assets',
      'maps',
      'sprites',
      'protomaps',
    );
    for (const theme of PROTOMAPS_THEMES) {
      for (const suffix of ['.json', '.png', '@2x.json', '@2x.png']) {
        expect(existsSync(join(spritesDir, `${theme}${suffix}`))).toBe(true);
      }
    }
  });
});

describe('style ids', () => {
  it('accepts the OAM ids and their former aliases on oam basemaps', () => {
    expect(resolveStyleId('light', 'oam')).toBe('light');
    expect(resolveStyleId('dark.json', 'oam')).toBe('dark');
    expect(resolveStyleId('standard', 'oam')).toBe('light');
    expect(resolveStyleId('black', 'oam')).toBe('dark');
    expect(resolveStyleId('white', 'oam')).toBeNull();
    expect(resolveStyleId('grayscale', 'oam')).toBeNull();
    expect(resolveStyleId('waze', 'oam')).toBeNull();
  });

  it('accepts the five Protomaps flavors on protomaps basemaps', () => {
    for (const id of PROTOMAPS_THEMES) {
      expect(resolveStyleId(id, 'protomaps')).toBe(id);
      expect(resolveStyleId(`${id}.json`, 'protomaps')).toBe(id);
    }
    expect(resolveStyleId('standard', 'protomaps')).toBeNull();
    expect(resolveStyleId('waze', 'protomaps')).toBeNull();
  });
});

describe('parseTile', () => {
  it('accepts z/x/y with an optional extension', () => {
    expect(parseTile('3', '4', '5.pbf')).toEqual({ z: 3, x: 4, y: 5 });
    expect(parseTile('0', '0', '0')).toEqual({ z: 0, x: 0, y: 0 });
  });

  it('enforces maxzoom 14 by default and allows 15 for Protomaps', () => {
    expect(() => parseTile('2', '4', '0')).toThrow(/Invalid tile/);
    expect(() => parseTile('15', '0', '0')).toThrow(/Invalid tile/);
    expect(parseTile('15', '0', '0.pbf', 15)).toEqual({ z: 15, x: 0, y: 0 });
    expect(() => parseTile('16', '0', '0', 15)).toThrow(/Invalid tile/);
    expect(() => parseTile('a', '0', '0')).toThrow(/Invalid tile/);
  });

  it('builds valid MapLibre styles for satellite and hybrid modes', () => {
    const sat = buildSatelliteStyle({
      assetsUrl: options.assetsUrl,
      satelliteTiles: ['https://maps.example.org/v1/tiles/satellite/{z}/{x}/{y}'],
      maxzoom: 14,
      attribution: '© Sentinel-2',
    });
    expect(
      validateStyleMin(sat as Parameters<typeof validateStyleMin>[0]).map(
        (e) => e.message,
      ),
    ).toEqual([]);

    const hybOam = buildHybridStyle({
      ...options,
      satelliteTiles: ['https://maps.example.org/v1/tiles/satellite/{z}/{x}/{y}'],
      maxzoom: 14,
      attribution: '© Sentinel-2',
      lang: 'fr',
    });
    expect(
      validateStyleMin(hybOam as Parameters<typeof validateStyleMin>[0]).map(
        (e) => e.message,
      ),
    ).toEqual([]);

    const hybProto = buildProtomapsHybridStyle({
      ...options,
      satelliteTiles: ['https://maps.example.org/v1/tiles/satellite/{z}/{x}/{y}'],
      satelliteMaxzoom: 14,
      satelliteAttribution: '© Sentinel-2',
      lang: 'fr',
    });
    expect(
      validateStyleMin(hybProto as Parameters<typeof validateStyleMin>[0]).map(
        (e) => e.message,
      ),
    ).toEqual([]);
  });
});
