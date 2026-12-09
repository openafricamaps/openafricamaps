import { layers, namedFlavor, type Flavor } from '@protomaps/basemaps';
import { adminAreaLayer, basemapSources } from './basemap-style';

/**
 * MapLibre styles for the Protomaps basemap (v4 schema), rendered with the
 * OpenAfricaMaps light/dark color palettes (warm sun-readable daylight and
 * high-contrast night), our COD-AB boundaries overlay (`admin-area`), and
 * self-hosted glyphs and sprites under `/static/maps/`.
 */

export const PROTOMAPS_THEMES = [
  'light',
  'dark',
  'white',
  'grayscale',
  'black',
] as const;

export type ProtomapsTheme = (typeof PROTOMAPS_THEMES)[number];

export interface ProtomapsStyleOptions {
  theme: ProtomapsTheme;
  baseUrl: string;
  assetsUrl: string;
  lang?: string | null;
  key?: string | null;
}

const NAMES: Record<ProtomapsTheme, string> = {
  light: 'OpenAfricaMaps Light',
  dark: 'OpenAfricaMaps Dark',
  white: 'Protomaps White',
  grayscale: 'Protomaps Grayscale',
  black: 'Protomaps Black',
};

/**
 * OpenAfricaMaps signature palettes mapped onto Protomaps v4 flavor tokens
 * (matches `PALETTES` in `basemap-style.ts` so `protomaps` and `oam` basemaps
 * share one recognizable visual identity).
 */
const OAM_FLAVOR_OVERRIDES: Partial<Record<ProtomapsTheme, Partial<Flavor>>> = {
  light: {
    background: '#f4f1ea',
    earth: '#f4f1ea',
    water: '#a9cfe8',
    park_a: '#cfe6b8',
    park_b: '#bddba2',
    wood_a: '#cfe0b8',
    wood_b: '#bdd4a3',
    scrub_a: '#dde8c8',
    scrub_b: '#cde0b5',
    sand: '#f0e4c4',
    beach: '#f3e8cb',
    hospital: '#efe1dc',
    school: '#efe9dd',
    industrial: '#e6e0e4',
    pedestrian: '#ece7df',
    aerodrome: '#e0dce8',
    runway: '#f4f1ea',
    buildings: '#ddd5ca',
    pier: '#ddd5ca',
    minor_service_casing: '#d5cdc0',
    minor_casing: '#c9c0b3',
    link_casing: '#c9a97c',
    major_casing_early: '#c9b48a',
    major_casing_late: '#c9b48a',
    highway_casing_early: '#c48341',
    highway_casing_late: '#c48341',
    tunnel_other_casing: '#d5cdc0',
    tunnel_minor_casing: '#c9c0b3',
    tunnel_link_casing: '#c9a97c',
    tunnel_major_casing: '#c9b48a',
    tunnel_highway_casing: '#c48341',
    bridges_other_casing: '#c9c0b3',
    bridges_minor_casing: '#c9c0b3',
    bridges_link_casing: '#c9a97c',
    bridges_major_casing: '#c9b48a',
    bridges_highway_casing: '#c48341',
    other: '#f7f3eb',
    minor_service: '#f7f3eb',
    minor_a: '#fdf0b8',
    minor_b: '#ffffff',
    link: '#f7c57f',
    major: '#fbd98d',
    highway: '#f2a65a',
    tunnel_other: '#efeae0',
    tunnel_minor: '#f5f0e6',
    tunnel_link: '#f7d4a3',
    tunnel_major: '#fce4b0',
    tunnel_highway: '#f5be85',
    bridges_other: '#f7f3eb',
    bridges_minor: '#ffffff',
    bridges_link: '#f7c57f',
    bridges_major: '#fbd98d',
    bridges_highway: '#f2a65a',
    railway: '#a8a29e',
    boundaries: '#9b7fa6',
    roads_label_minor: '#6b6259',
    roads_label_minor_halo: '#ffffff',
    roads_label_major: '#3f3830',
    roads_label_major_halo: '#ffffff',
    ocean_label: '#3d6e91',
    subplace_label: '#524a42',
    subplace_label_halo: '#ffffff',
    city_label: '#2f2a24',
    city_label_halo: '#ffffff',
    state_label: '#6b6259',
    state_label_halo: '#ffffff',
    country_label: '#2f2a24',
    address_label: '#6b6259',
    address_label_halo: '#ffffff',
    landcover: {
      grassland: '#dde8c8',
      barren: '#f0e4c4',
      urban_area: '#ece7df',
      farmland: '#ece8d2',
      glacier: '#f7f7f7',
      scrub: '#e5e6c5',
      forest: '#cfe0b8',
    },
  },
  dark: {
    background: '#1d2125',
    earth: '#1d2125',
    water: '#0f2a3d',
    park_a: '#203227',
    park_b: '#1c2d23',
    wood_a: '#21302a',
    wood_b: '#1d2b25',
    scrub_a: '#24302a',
    scrub_b: '#1f2b25',
    sand: '#2e2b24',
    beach: '#332f27',
    hospital: '#2f2528',
    school: '#2b2926',
    industrial: '#2a2629',
    pedestrian: '#24282c',
    aerodrome: '#2b2a33',
    runway: '#383743',
    buildings: '#2e3338',
    pier: '#2e3338',
    minor_service_casing: '#15181b',
    minor_casing: '#15181b',
    link_casing: '#15181b',
    major_casing_early: '#15181b',
    major_casing_late: '#15181b',
    highway_casing_early: '#15181b',
    highway_casing_late: '#15181b',
    tunnel_other_casing: '#15181b',
    tunnel_minor_casing: '#15181b',
    tunnel_link_casing: '#15181b',
    tunnel_major_casing: '#15181b',
    tunnel_highway_casing: '#15181b',
    bridges_other_casing: '#15181b',
    bridges_minor_casing: '#15181b',
    bridges_link_casing: '#15181b',
    bridges_major_casing: '#15181b',
    bridges_highway_casing: '#15181b',
    other: '#34393e',
    minor_service: '#34393e',
    minor_a: '#545048',
    minor_b: '#3f444a',
    link: '#8f6a3a',
    major: '#6f6346',
    highway: '#b06a2c',
    tunnel_other: '#2c3136',
    tunnel_minor: '#353a40',
    tunnel_link: '#72552e',
    tunnel_major: '#5a5039',
    tunnel_highway: '#8c5524',
    bridges_other: '#34393e',
    bridges_minor: '#3f444a',
    bridges_link: '#8f6a3a',
    bridges_major: '#6f6346',
    bridges_highway: '#b06a2c',
    railway: '#55524f',
    boundaries: '#8d7a99',
    roads_label_minor: '#a7a097',
    roads_label_minor_halo: '#121416',
    roads_label_major: '#dcd6cd',
    roads_label_major_halo: '#121416',
    ocean_label: '#7fb1d6',
    subplace_label: '#c8c1b7',
    subplace_label_halo: '#121416',
    city_label: '#e7e3dc',
    city_label_halo: '#121416',
    state_label: '#a7a097',
    state_label_halo: '#121416',
    country_label: '#e7e3dc',
    address_label: '#a7a097',
    address_label_halo: '#121416',
    landcover: {
      grassland: '#24302a',
      barren: '#2e2b24',
      urban_area: '#24282c',
      farmland: '#262b26',
      glacier: '#3a424a',
      scrub: '#272d25',
      forest: '#21302a',
    },
  },
};

function resolveFlavor(theme: ProtomapsTheme): Flavor {
  const base = namedFlavor(theme);
  const custom = OAM_FLAVOR_OVERRIDES[theme];
  if (!custom) return base;
  return {
    ...base,
    ...custom,
    ...(custom.pois ? { pois: custom.pois } : {}),
    ...(custom.landcover ? { landcover: custom.landcover } : {}),
  };
}

export function buildProtomapsStyle(
  options: ProtomapsStyleOptions,
): Record<string, unknown> {
  const flavor = resolveFlavor(options.theme);
  // @protomaps/basemaps omits every label layer when `lang` is undefined.
  const baseLayers = layers('basemap', flavor, {
    lang: options.lang || 'en',
  }) as Array<Record<string, unknown>>;

  const overlay = adminAreaLayer(flavor.boundaries);
  const boundariesIndex = baseLayers.findIndex((l) => l.id === 'boundaries');
  const firstSymbol = baseLayers.findIndex((l) => l.type === 'symbol');
  const insertAt =
    boundariesIndex >= 0
      ? boundariesIndex + 1
      : firstSymbol >= 0
        ? firstSymbol
        : baseLayers.length;
  const allLayers = [
    ...baseLayers.slice(0, insertAt),
    overlay,
    ...baseLayers.slice(insertAt),
  ];

  const attribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &middot; <a href="https://protomaps.com">Protomaps</a>';

  return {
    version: 8,
    name: NAMES[options.theme],
    metadata: {
      'openafricamaps:provider': 'protomaps',
      'openafricamaps:theme': options.theme,
      'openafricamaps:legal': `${options.assetsUrl}/legal`,
    },
    center: [2, 8],
    zoom: 3,
    glyphs: `${options.assetsUrl}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sprite: `${options.assetsUrl}/static/maps/sprites/protomaps/${options.theme}`,
    sources: basemapSources(options.baseUrl, 15, attribution, options.key),
    layers: allLayers,
  };
}
