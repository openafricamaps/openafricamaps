import { layers, namedFlavor, type Flavor } from '@protomaps/basemaps';
import { adminAreaLayer, basemapSources } from './basemap-style';

/**
 * MapLibre styles for the Protomaps basemap (v4 schema):
 * - `light` and `dark` use the modern OpenAfricaMaps cartographic palette
 *   (minimalist white/slate road network inspired by Protomaps & Apple Maps,
 *   luminous aqua water, fresh mint parks, crisp contrast for African place
 *   names, and clean midnight dark mode).
 * - `white`, `grayscale` and `black` keep the neutral Protomaps utility themes.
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
  version?: string | null;
}

const NAMES: Record<ProtomapsTheme, string> = {
  light: 'OpenAfricaMaps Light',
  dark: 'OpenAfricaMaps Dark',
  white: 'Protomaps White',
  grayscale: 'Protomaps Grayscale',
  black: 'Protomaps Black',
};

const OAM_MODERN_FLAVORS: Partial<Record<ProtomapsTheme, Partial<Flavor>>> = {
  light: {
    background: '#dfe2e5',
    earth: '#ecebe8',
    water: '#7ad7e6',
    park_a: '#c6e5d0',
    park_b: '#9ed8b3',
    wood_a: '#cde2d2',
    wood_b: '#a7d8b0',
    scrub_a: '#d4e7cf',
    scrub_b: '#afd9be',
    sand: '#eae6dc',
    beach: '#efeae0',
    hospital: '#f0e2e2',
    school: '#ece8e1',
    industrial: '#dfdfe4',
    pedestrian: '#e8e7e2',
    aerodrome: '#e2e0e8',
    runway: '#f2f2f5',
    buildings: '#d7d5d0',
    pier: '#dfddd8',
    minor_service_casing: '#dcdad4',
    minor_casing: '#d5d3cd',
    link_casing: '#cfcdc7',
    major_casing_early: '#cfcdc7',
    major_casing_late: '#c9c7c0',
    highway_casing_early: '#c4c2bb',
    highway_casing_late: '#bebcb5',
    bridges_minor_casing: '#d2d0ca',
    bridges_major_casing: '#c7c5be',
    bridges_highway_casing: '#bebcb5',
    other: '#f2f1ee',
    minor_service: '#f2f1ee',
    minor_a: '#f5f4f1',
    minor_b: '#ffffff',
    link: '#ffffff',
    major: '#ffffff',
    highway: '#ffffff',
    bridges_other: '#f2f1ee',
    bridges_minor: '#ffffff',
    bridges_link: '#ffffff',
    bridges_major: '#ffffff',
    bridges_highway: '#ffffff',
    railway: '#a7b1b3',
    boundaries: '#a5a1ad',
    roads_label_minor: '#6e757e',
    roads_label_minor_halo: '#ffffff',
    roads_label_major: '#4a515a',
    roads_label_major_halo: '#ffffff',
    ocean_label: '#3e7fa6',
    subplace_label: '#5a6068',
    subplace_label_halo: '#f4f3f0',
    city_label: '#2c3036',
    city_label_halo: '#ffffff',
    state_label: '#757c85',
    state_label_halo: '#f4f3f0',
    country_label: '#4a5058',
    address_label: '#757c85',
    address_label_halo: '#ffffff',
    landcover: {
      grassland: '#d8ead4',
      barren: '#f2ede1',
      urban_area: '#e4e3df',
      farmland: '#e2ecda',
      glacier: '#f7f8f9',
      scrub: '#e3ecd9',
      forest: '#c5e2cb',
    },
  },
  dark: {
    background: '#0e1217',
    earth: '#14191f',
    water: '#0c273a',
    park_a: '#162b24',
    park_b: '#132620',
    wood_a: '#142620',
    wood_b: '#11211c',
    scrub_a: '#172a24',
    scrub_b: '#142520',
    sand: '#1e2124',
    beach: '#22262a',
    hospital: '#251e24',
    school: '#1d2128',
    industrial: '#1f232b',
    pedestrian: '#1a2028',
    aerodrome: '#202430',
    runway: '#2a303d',
    buildings: '#212933',
    pier: '#1f2630',
    minor_service_casing: '#0e1217',
    minor_casing: '#0e1217',
    link_casing: '#0e1217',
    major_casing_early: '#0e1217',
    major_casing_late: '#0e1217',
    highway_casing_early: '#0b0e12',
    highway_casing_late: '#0b0e12',
    bridges_minor_casing: '#0e1217',
    bridges_major_casing: '#0b0e12',
    bridges_highway_casing: '#0b0e12',
    other: '#222a33',
    minor_service: '#222a33',
    minor_a: '#252e38',
    minor_b: '#2d3743',
    link: '#384350',
    major: '#384350',
    highway: '#465362',
    bridges_other: '#252e38',
    bridges_minor: '#2d3743',
    bridges_link: '#3b4755',
    bridges_major: '#3e4a58',
    bridges_highway: '#4d5b6b',
    railway: '#3e4954',
    boundaries: '#596375',
    roads_label_minor: '#7e8c9c',
    roads_label_minor_halo: '#0e1217',
    roads_label_major: '#a4b2c2',
    roads_label_major_halo: '#0e1217',
    ocean_label: '#63a7d4',
    subplace_label: '#a8b5c4',
    subplace_label_halo: '#0e1217',
    city_label: '#e6ecf2',
    city_label_halo: '#0e1217',
    state_label: '#7d8a99',
    state_label_halo: '#0e1217',
    country_label: '#c5d0dc',
    address_label: '#7e8c9c',
    address_label_halo: '#0e1217',
    landcover: {
      grassland: '#172a24',
      barren: '#1c2026',
      urban_area: '#1a2028',
      farmland: '#192421',
      glacier: '#26313d',
      scrub: '#182722',
      forest: '#142620',
    },
  },
};

function resolveFlavor(theme: ProtomapsTheme): Flavor {
  const base = namedFlavor(theme);
  const custom = OAM_MODERN_FLAVORS[theme];
  if (!custom) return base;
  return {
    ...base,
    ...custom,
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
    sources: basemapSources(options.baseUrl, 15, attribution, options),
    layers: allLayers,
  };
}
