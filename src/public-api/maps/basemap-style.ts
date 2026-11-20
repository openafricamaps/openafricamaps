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
    background: '#f4f1ea',
    water: '#a9cfe8',
    waterLine: '#8bbbdc',
    wood: '#cfe0b8',
    grass: '#dde8c8',
    farmland: '#ece8d2',
    sand: '#f0e4c4',
    park: '#cfe6b8',
    residential: '#ece7df',
    industrial: '#e6e0e4',
    building: '#ddd5ca',
    buildingOutline: '#cbc1b4',
    aeroway: '#e0dce8',
    roadCasing: '#c9c0b3',
    motorway: '#f2a65a',
    trunk: '#f7c57f',
    primary: '#fbd98d',
    secondary: '#fdf0b8',
    minor: '#ffffff',
    track: '#b8a58a',
    rail: '#a8a29e',
    boundary: '#9b7fa6',
    adminArea: '#b5a1bd',
    text: '#2f2a24',
    textMuted: '#6b6259',
    textHalo: '#ffffff',
    waterText: '#3d6e91',
    poi: '#8a6d4e',
  },
  dark: {
    background: '#1d2125',
    water: '#0f2a3d',
    waterLine: '#1b3d55',
    wood: '#21302a',
    grass: '#24302a',
    farmland: '#262b26',
    sand: '#2e2b24',
    park: '#203227',
    residential: '#24282c',
    industrial: '#2a2629',
    building: '#2e3338',
    buildingOutline: '#383e44',
    aeroway: '#2b2a33',
    roadCasing: '#15181b',
    motorway: '#b06a2c',
    trunk: '#8f6a3a',
    primary: '#6f6346',
    secondary: '#545048',
    minor: '#3f444a',
    track: '#5b4f40',
    rail: '#55524f',
    boundary: '#8d7a99',
    adminArea: '#5f5368',
    text: '#e7e3dc',
    textMuted: '#a7a097',
    textHalo: '#121416',
    waterText: '#7fb1d6',
    poi: '#c9b08f',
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

export function withKey(url: string, key?: string | null): string {
  return key ? `${url}?key=${encodeURIComponent(key)}` : url;
}

export function basemapSources(
  baseUrl: string,
  maxzoom: number,
  attribution: string,
  key?: string | null,
): Record<string, unknown> {
  return {
    basemap: {
      type: 'vector',
      tiles: [withKey(`${baseUrl}/tiles/basemap/{z}/{x}/{y}.pbf`, key)],
      maxzoom,
      attribution,
    },
    oam: {
      type: 'vector',
      tiles: [withKey(`${baseUrl}/tiles/admin/{z}/{x}/{y}.pbf`, key)],
      minzoom: 5,
      maxzoom: 14,
      attribution: 'Boundaries: OCHA COD-AB',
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
    metadata: { 'openafricamaps:theme': options.theme },
    center: [2, 8],
    zoom: 3,
    glyphs: `${options.assetsUrl}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sprite: `${options.assetsUrl}/static/maps/sprites/oam/${options.theme}`,
    sources: basemapSources(options.baseUrl, 14, attribution, options.key),
    layers,
  };
}

export interface SatelliteStyleOptions {
  assetsUrl: string;
  satelliteTiles: string[];
  maxzoom: number;
  attribution: string;
}

export interface HybridStyleOptions extends SatelliteStyleOptions {
  baseUrl: string;
  lang?: string | null;
  key?: string | null;
}

export function buildSatelliteStyle(
  options: SatelliteStyleOptions,
): Record<string, unknown> {
  return {
    version: 8,
    name: 'OpenAfricaMaps Satellite',
    metadata: { 'openafricamaps:theme': 'satellite' },
    center: [2, 8],
    zoom: 3,
    glyphs: `${options.assetsUrl}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sprite: `${options.assetsUrl}/static/maps/sprites/oam/dark`,
    sources: {
      satellite: {
        type: 'raster',
        tiles: [options.satelliteTiles[0]],
        tileSize: 256,
        maxzoom: options.maxzoom,
        attribution: options.attribution,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#090d14' },
      },
      {
        id: 'satellite-imagery',
        type: 'raster',
        source: 'satellite',
        paint: { 'raster-resampling': 'linear' },
      },
    ],
  };
}

export function buildHybridStyle(
  options: HybridStyleOptions,
): Record<string, unknown> {
  const name = nameField(options.lang);
  const vectorAttribution =
    '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>';
  const sources = {
    satellite: {
      type: 'raster',
      tiles: [options.satelliteTiles[0]],
      tileSize: 256,
      maxzoom: options.maxzoom,
      attribution: options.attribution,
    },
    ...basemapSources(options.baseUrl, 14, vectorAttribution, options.key),
  };

  const halo = '#0f172a';
  const roads: Array<[string[], string, number, number, number]> = [
    [['motorway'], 'rgba(245, 158, 11, 0.9)', 5, 1.2, 18],
    [['trunk'], 'rgba(251, 191, 36, 0.85)', 5, 1, 16],
    [['primary'], 'rgba(253, 224, 71, 0.85)', 7, 0.8, 14],
    [['secondary', 'tertiary'], 'rgba(255, 255, 255, 0.72)', 9, 0.5, 11],
    [['minor', 'service'], 'rgba(255, 255, 255, 0.55)', 12, 0.3, 8],
  ];

  const layers: unknown[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#090d14' },
    },
    {
      id: 'satellite-imagery',
      type: 'raster',
      source: 'satellite',
      paint: { 'raster-resampling': 'linear' },
    },
    ...roads.map(([classes, color, minzoom, w6, w18]) => ({
      id: `hybrid-road-${classes[0]}`,
      type: 'line',
      source: 'basemap',
      'source-layer': 'transportation',
      minzoom,
      filter: ['in', ['get', 'class'], ['literal', classes]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width(w6, w18) },
    })),
    adminAreaLayer('rgba(245, 158, 11, 0.7)'),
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
        'line-color': 'rgba(248, 250, 252, 0.85)',
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 10, 2.5],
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
        'text-color': '#f1f5f9',
        'text-halo-color': halo,
        'text-halo-width': 1.8,
      },
    },
    placeLabel('place-neighbourhood', ['suburb', 'neighbourhood', 'quarter'], 12, FONT_REGULAR, 11, 14, '#e2e8f0', halo, name),
    placeLabel('place-village', ['village', 'hamlet'], 11, FONT_REGULAR, 11, 14, '#f8fafc', halo, name),
    placeLabel('place-town', ['town'], 8, FONT_REGULAR, 12, 17, '#ffffff', halo, name),
    placeLabel('place-city', ['city'], 4, FONT_MEDIUM, 13, 22, '#ffffff', halo, name),
    placeLabel('place-country', ['country'], 2, FONT_MEDIUM, 11, 16, '#f8fafc', halo, name, 8),
  ];

  return {
    version: 8,
    name: 'OpenAfricaMaps Hybrid',
    metadata: { 'openafricamaps:theme': 'hybrid' },
    center: [2, 8],
    zoom: 3,
    glyphs: `${options.assetsUrl}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sprite: `${options.assetsUrl}/static/maps/sprites/oam/dark`,
    sources,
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
