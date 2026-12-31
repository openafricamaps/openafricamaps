/**
 * MapLibre styles of the OpenAfricaMaps basemap.
 *
 * The basemap follows the OpenMapTiles schema (layers `water`, `landcover`,
 * `transportation`, `place`, `poi`…), as produced by Planetiler, so any
 * OpenMapTiles-compatible style also works with it. These two styles, light
 * and dark, are generated from one definition and a palette.
 *
 * Labels: `name:<lang>` when a language is asked for, then `name` (in the
 * local script — Arabic, Ethiopic, Latin…), then `name:latin` when OSM lacks a
 * local name or uses another script. The bundled Noto Sans fonts include
 * Latin, Arabic, Ethiopic, Tifinagh, N'Ko and Vai ranges.
 */

export type StyleTheme = 'light' | 'dark';

export interface StyleOptions {
  theme: StyleTheme;
  /** Public base URL of the API, e.g. https://maps.example.org/v1. */
  baseUrl: string;
  /** Origin serving /static/maps (fonts, sprite). */
  assetsUrl: string;
  /** Preferred label language (ISO 639-1), e.g. "fr". */
  lang?: string | null;
  /** API key to append to tile URLs, when keys are required. */
  key?: string | null;
  /** Version of the basemap in service. */
  version?: string | null;
}

interface Palette {
  background: string;
  water: string;
  waterLine: string;
  wood: string;
  grass: string;
  farmland: string;
  sand: string;
  park: string;
  residential: string;
  industrial: string;
  building: string;
  buildingOutline: string;
  aeroway: string;
  roadCasing: string;
  motorway: string;
  trunk: string;
  primary: string;
  secondary: string;
  minor: string;
  track: string;
  rail: string;
  boundary: string;
  adminArea: string;
  text: string;
  textMuted: string;
  textHalo: string;
  waterText: string;
  poi: string;
}

const PALETTES: Record<StyleTheme, Palette> = {
  light: {
    background: '#ecebe8',
    water: '#7ad7e6',
    waterLine: '#65c6d8',
    wood: '#c5e2cb',
    grass: '#d4e7cf',
    farmland: '#e2ecda',
    sand: '#eae6dc',
    park: '#b8e3c6',
    residential: '#e4e3df',
    industrial: '#dfdfe4',
    building: '#d7d5d0',
    buildingOutline: '#c9c6c0',
    aeroway: '#e2e0e8',
    roadCasing: '#d2d0ca',
    motorway: '#ffffff',
    trunk: '#ffffff',
    primary: '#ffffff',
    secondary: '#f7f7f5',
    minor: '#f2f1ee',
    track: '#c4beb5',
    rail: '#a7b1b3',
    boundary: '#a5a1ad',
    adminArea: '#b0acb8',
    text: '#2c3036',
    textMuted: '#636a73',
    textHalo: '#ffffff',
    waterText: '#3e7fa6',
    poi: '#5b6470',
  },
  dark: {
    background: '#14191f',
    water: '#0c273a',
    waterLine: '#143a54',
    wood: '#142620',
    grass: '#172a24',
    farmland: '#192421',
    sand: '#1e2124',
    park: '#162b24',
    residential: '#1a2028',
    industrial: '#1f232b',
    building: '#212933',
    buildingOutline: '#2a3440',
    aeroway: '#202430',
    roadCasing: '#0e1217',
    motorway: '#465362',
    trunk: '#3f4b59',
    primary: '#384350',
    secondary: '#2d3743',
    minor: '#252e38',
    track: '#3a4048',
    rail: '#3e4954',
    boundary: '#596375',
    adminArea: '#465063',
    text: '#e6ecf2',
    textMuted: '#99a6b5',
    textHalo: '#0e1217',
    waterText: '#63a7d4',
    poi: '#9fb0c2',
  },
};

const FONT_REGULAR = ['Noto Sans Regular'];
const FONT_MEDIUM = ['Noto Sans Medium'];
const FONT_ITALIC = ['Noto Sans Italic'];

/** Every font a style may request: checked against assets/maps/fonts. */
export const STYLE_FONTS = [FONT_REGULAR[0], FONT_MEDIUM[0], FONT_ITALIC[0]];

/** Width of a road line, by zoom. */
function width(base: number, z18: number): unknown {
  return ['interpolate', ['exponential', 1.6], ['zoom'], 6, base, 18, z18];
}

function nameField(lang?: string | null): unknown {
  const fallbacks = [
    ['get', 'name'],
    ['get', 'name:latin'],
  ];
  return lang
    ? ['coalesce', ['get', `name:${lang}`], ...fallbacks]
    : ['coalesce', ...fallbacks];
}

/** `version` makes a new basemap a new address, for the caches on the way. */
export function tileAddress(
  url: string,
  { key, version }: Pick<StyleOptions, 'key' | 'version'>,
): string {
  const query = [
    key && `key=${encodeURIComponent(key)}`,
    version && `v=${encodeURIComponent(version)}`,
  ].filter(Boolean);
  return query.length > 0 ? `${url}?${query.join('&')}` : url;
}

export function basemapSources(
  baseUrl: string,
  maxzoom: number,
  attribution: string,
  { key, version }: Pick<StyleOptions, 'key' | 'version'>,
): Record<string, unknown> {
  return {
    basemap: {
      type: 'vector',
      tiles: [
        tileAddress(`${baseUrl}/maps/tiles/basemap/{z}/{x}/{y}.pbf`, {
          key,
          version,
        }),
      ],
      maxzoom,
      attribution,
    },
    oam: {
      type: 'vector',
      tiles: [
        tileAddress(`${baseUrl}/maps/tiles/admin/{z}/{x}/{y}.pbf`, { key }),
      ],
      minzoom: 5,
      maxzoom: 14,
      attribution:
        '<a href="https://data.humdata.org/dashboards/cod">OCHA COD-AB</a>',
    },
  };
}

export function adminAreaLayer(color: string): Record<string, unknown> {
  return {
    id: 'admin-area',
    type: 'line',
    source: 'oam',
    'source-layer': 'admin_area',
    minzoom: 7,
    filter: ['>=', ['get', 'level'], 2],
    paint: {
      'line-color': color,
      'line-width': 0.8,
      'line-dasharray': [3, 2],
    },
  };
}

export function buildStyle(options: StyleOptions): Record<string, unknown> {
  const p = PALETTES[options.theme];
  const name = nameField(options.lang);
  const roads: Array<[string[], string, number, number, number]> = [
    // classes, color, min zoom, width at z6, width at z18
    [['motorway'], p.motorway, 5, 1.2, 22],
    [['trunk'], p.trunk, 5, 1, 20],
    [['primary'], p.primary, 7, 0.8, 18],
    [['secondary', 'tertiary'], p.secondary, 9, 0.5, 15],
    [['minor', 'service'], p.minor, 12, 0.3, 11],
  ];

  const layers: unknown[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': p.background },
    },
    landcover('landcover-wood', ['wood', 'forest'], p.wood),
    landcover('landcover-grass', ['grass', 'scrub'], p.grass),
    landcover('landcover-farmland', ['farmland'], p.farmland),
    landcover('landcover-sand', ['sand', 'bare_rock'], p.sand),
    {
      id: 'landuse-residential',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'landuse',
      minzoom: 10,
      filter: [
        'in',
        ['get', 'class'],
        ['literal', ['residential', 'suburb', 'neighbourhood']],
      ],
      paint: { 'fill-color': p.residential },
    },
    {
      id: 'landuse-industrial',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'landuse',
      minzoom: 11,
      filter: [
        'in',
        ['get', 'class'],
        ['literal', ['industrial', 'commercial', 'retail', 'railway']],
      ],
      paint: { 'fill-color': p.industrial },
    },
    {
      id: 'park',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'park',
      paint: { 'fill-color': p.park, 'fill-opacity': 0.8 },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'water',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: { 'fill-color': p.water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: 'basemap',
      'source-layer': 'waterway',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: {
        'line-color': p.waterLine,
        // One zoom interpolation, with the class picked at each stop:
        // MapLibre forbids a zoom curve nested inside `match`.
        'line-width': [
          'interpolate',
          ['exponential', 1.6],
          ['zoom'],
          6,
          ['match', ['get', 'class'], 'river', 0.6, 0.3],
          18,
          ['match', ['get', 'class'], 'river', 8, 3],
        ],
      },
    },
    {
      id: 'aeroway',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'aeroway',
      minzoom: 10,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': p.aeroway },
    },
    {
      id: 'building',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-color': p.building,
        'fill-outline-color': p.buildingOutline,
      },
    },
    {
      id: 'road-track',
      type: 'line',
      source: 'basemap',
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['in', ['get', 'class'], ['literal', ['track', 'path']]],
      paint: {
        'line-color': p.track,
        'line-width': width(0.3, 2.5),
        'line-dasharray': [2, 1.5],
      },
    },
    {
      id: 'rail',
      type: 'line',
      source: 'basemap',
      'source-layer': 'transportation',
      minzoom: 9,
      filter: ['==', ['get', 'class'], 'rail'],
      paint: { 'line-color': p.rail, 'line-width': width(0.5, 3) },
    },
    // Casings under every fill, so junctions read as one surface.
    ...roads.map(([classes, , minzoom, w6, w18]) => ({
      id: `road-casing-${classes[0]}`,
      type: 'line',
      source: 'basemap',
      'source-layer': 'transportation',
      minzoom,
      filter: ['in', ['get', 'class'], ['literal', classes]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': p.roadCasing,
        'line-width': width(w6 + 0.6, w18 + 3),
      },
    })),
    ...[...roads].reverse().map(([classes, color, minzoom, w6, w18]) => ({
      id: `road-${classes[0]}`,
      type: 'line',
      source: 'basemap',
      'source-layer': 'transportation',
      minzoom,
      filter: ['in', ['get', 'class'], ['literal', classes]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width(w6, w18) },
    })),
    adminAreaLayer(p.adminArea),
    {
      id: 'boundary-state',
      type: 'line',
      source: 'basemap',
      'source-layer': 'boundary',
      minzoom: 4,
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 4],
        ['!=', ['get', 'maritime'], 1],
      ],
      paint: {
        'line-color': p.boundary,
        'line-width': 1,
        'line-dasharray': [4, 2],
      },
    },
    {
      id: 'boundary-country',
      type: 'line',
      source: 'basemap',
      'source-layer': 'boundary',
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 2],
        ['!=', ['get', 'maritime'], 1],
      ],
      paint: {
        'line-color': p.boundary,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 10, 2.5],
      },
    },
    {
      id: 'water-name',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'water_name',
      // Regular rather than Italic: only Regular/Medium carry Arabic and Ethiopic glyphs.
      layout: {
        'text-field': name,
        'text-font': FONT_REGULAR,
        'text-size': 12,
      },
      paint: {
        'text-color': p.waterText,
        'text-halo-color': p.textHalo,
        'text-halo-width': 1.2,
      },
    },
    {
      id: 'road-name',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'transportation_name',
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'text-field': name,
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 14],
      },
      paint: {
        'text-color': p.textMuted,
        'text-halo-color': p.textHalo,
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'poi',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'poi',
      minzoom: 15,
      filter: ['<=', ['get', 'rank'], 20],
      layout: {
        'icon-image': [
          'match',
          ['get', 'class'],
          'hospital',
          'hospital',
          'pharmacy',
          'pharmacy',
          'fuel',
          'fuel',
          'restaurant',
          'restaurant',
          'cafe',
          'restaurant',
          'fast_food',
          'restaurant',
          'school',
          'school',
          'college',
          'school',
          'university',
          'school',
          'bank',
          'bank',
          'atm',
          'bank',
          'hotel',
          'hotel',
          'lodging',
          'hotel',
          'airport',
          'airport',
          'aerodrome',
          'airport',
          'place_of_worship',
          'place_of_worship',
          'market',
          'market',
          'marketplace',
          'market',
          'shop',
          'shop',
          'supermarket',
          'shop',
          '',
        ],
        'icon-size': 0.85,
        'icon-allow-overlap': false,
        'text-field': name,
        'text-font': FONT_REGULAR,
        'text-size': 11,
        'text-max-width': 8,
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
        'text-radial-offset': 0.8,
      },
      paint: {
        'text-color': p.poi,
        'text-halo-color': p.textHalo,
        'text-halo-width': 1.2,
      },
    },
    placeLabel(
      'place-neighbourhood',
      ['suburb', 'neighbourhood', 'quarter'],
      12,
      FONT_REGULAR,
      11,
      14,
      p.textMuted,
      p.textHalo,
      name,
    ),
    placeLabel(
      'place-village',
      ['village', 'hamlet'],
      11,
      FONT_REGULAR,
      11,
      14,
      p.text,
      p.textHalo,
      name,
    ),
    placeLabel(
      'place-town',
      ['town'],
      8,
      FONT_REGULAR,
      12,
      17,
      p.text,
      p.textHalo,
      name,
    ),
    placeLabel(
      'place-city',
      ['city'],
      4,
      FONT_MEDIUM,
      13,
      22,
      p.text,
      p.textHalo,
      name,
    ),
    placeLabel(
      'place-country',
      ['country'],
      2,
      FONT_MEDIUM,
      11,
      16,
      p.textMuted,
      p.textHalo,
      name,
      8,
    ),
  ];

  const attribution =
    '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
  return {
    version: 8,
    name: `OpenAfricaMaps ${options.theme === 'light' ? 'Light' : 'Dark'}`,
    metadata: {
      'openafricamaps:theme': options.theme,
      'openafricamaps:legal': `${options.assetsUrl}/legal`,
    },
    center: [2, 8],
    zoom: 3,
    glyphs: `${options.assetsUrl}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sprite: `${options.assetsUrl}/static/maps/sprites/oam/${options.theme}`,
    sources: basemapSources(options.baseUrl, 14, attribution, options),
    layers,
  };
}

function landcover(id: string, classes: string[], color: string): unknown {
  return {
    id,
    type: 'fill',
    source: 'basemap',
    'source-layer': 'landcover',
    filter: ['in', ['get', 'class'], ['literal', classes]],
    paint: { 'fill-color': color, 'fill-opacity': 0.7 },
  };
}

function placeLabel(
  id: string,
  classes: string[],
  minzoom: number,
  font: string[],
  size: number,
  sizeMax: number,
  color: string,
  halo: string,
  name: unknown,
  maxzoom = 24,
): unknown {
  return {
    id,
    type: 'symbol',
    source: 'basemap',
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: {
      'text-field': name,
      'text-font': font,
      'text-size': [
        'interpolate',
        ['linear'],
        ['zoom'],
        minzoom,
        size,
        16,
        sizeMax,
      ],
      'text-max-width': 8,
    },
    paint: {
      'text-color': color,
      'text-halo-color': halo,
      'text-halo-width': 1.5,
    },
  };
}
