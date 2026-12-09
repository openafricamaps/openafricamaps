import { layers, namedFlavor } from '@protomaps/basemaps';
import { adminAreaLayer, basemapSources } from './basemap-style';

/**
 * MapLibre styles for the Protomaps basemap (v4 schema), using the clean
 * modern Protomaps flavors (`light`, `dark`, `white`, `grayscale`, `black`)
 * paired with our COD-AB boundaries overlay (`admin-area`) and self-hosted
 * glyphs and sprites under `/static/maps/`.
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

const LABELS: Record<ProtomapsTheme, string> = {
  light: 'Light',
  dark: 'Dark',
  white: 'White',
  grayscale: 'Grayscale',
  black: 'Black',
};

export function buildProtomapsStyle(
  options: ProtomapsStyleOptions,
): Record<string, unknown> {
  const flavor = namedFlavor(options.theme);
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
    name: `Protomaps ${LABELS[options.theme]}`,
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
