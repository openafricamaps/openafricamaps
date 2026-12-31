import type { Map as MapLibreMap } from 'maplibre-gl';

type Layer = Parameters<MapLibreMap['addLayer']>[0];

export const ZONES = 'oam-sdk-zones';
export const LINES = 'oam-sdk-lines';
export const MARKERS = 'oam-sdk-markers';
export const POSITIONS = 'oam-sdk-position';

/** From the bottom of the map to the top. */
export const SOURCES = [ZONES, LINES, MARKERS, POSITIONS] as const;
export type SourceId = (typeof SOURCES)[number];

/** What a click on a marker may touch: its point, its icon or its name. */
export const MARKER_LAYERS = [
  MARKERS,
  `${MARKERS}-icon`,
  `${MARKERS}-picture`,
  `${MARKERS}-label`,
];

/** Dark on a light colour, such as yellow, and white on the others. */
const ICON_COLOR = [
  'let',
  'rgb',
  ['to-rgba', ['to-color', ['get', 'color']]],
  [
    'case',
    [
      '>',
      [
        '+',
        ['*', 0.299, ['at', 0, ['var', 'rgb']]],
        ['*', 0.587, ['at', 1, ['var', 'rgb']]],
        ['*', 0.114, ['at', 2, ['var', 'rgb']]],
      ],
      170,
    ],
    '#241C19',
    '#FFFFFF',
  ],
];

/** The same drawing as in the other SDKs, from the bottom to the top. */
export function overlayLayers(dark: boolean): Layer[] {
  const outline = dark ? '#16110F' : '#FFFFFF';
  const ink = dark ? '#EDE6E4' : '#241C19';
  return [
    {
      id: ZONES,
      source: ZONES,
      type: 'fill',
      paint: {
        'fill-color': ['get', 'color'],
        'fill-opacity': ['get', 'opacity'],
      },
    },
    {
      id: `${ZONES}-outline`,
      source: ZONES,
      type: 'line',
      paint: { 'line-color': ['get', 'color'], 'line-width': 2 },
    },
    {
      id: `${LINES}-outline`,
      source: LINES,
      type: 'line',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': outline,
        'line-width': ['+', ['get', 'width'], 4],
      },
    },
    {
      id: LINES,
      source: LINES,
      type: 'line',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] },
    },
    {
      id: MARKERS,
      source: MARKERS,
      type: 'circle',
      filter: ['!', ['has', 'picture']],
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': ['get', 'radius'],
        'circle-stroke-color': outline,
        'circle-stroke-width': 2.5,
      },
    },
    {
      id: `${MARKERS}-icon`,
      source: MARKERS,
      type: 'symbol',
      filter: ['has', 'icon'],
      layout: {
        'icon-image': ['get', 'icon'],
        'icon-size': ['get', 'scale'],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'icon-color': ICON_COLOR as never },
    },
    // Apart: one layer cannot hold both images to colour and pictures.
    {
      id: `${MARKERS}-picture`,
      source: MARKERS,
      type: 'symbol',
      filter: ['has', 'picture'],
      layout: {
        'icon-image': ['get', 'picture'],
        'icon-size': ['get', 'scale'],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: `${MARKERS}-label`,
      source: MARKERS,
      type: 'symbol',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Medium'],
        'text-size': 13,
        'text-anchor': 'top',
        // Just under the point, whatever its size.
        'text-offset': [
          'interpolate',
          ['linear'],
          ['get', 'radius'],
          0,
          ['literal', [0, 0.28]],
          130,
          ['literal', [0, 10.28]],
        ],
        'text-optional': true,
      },
      paint: {
        'text-color': ink,
        'text-halo-color': outline,
        'text-halo-width': 1.5,
      },
    },
    {
      id: `${POSITIONS}-halo`,
      source: POSITIONS,
      type: 'circle',
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': 18,
        'circle-opacity': 0.2,
      },
    },
    {
      id: POSITIONS,
      source: POSITIONS,
      type: 'circle',
      paint: {
        'circle-color': ['get', 'color'],
        'circle-radius': 7,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 3,
      },
    },
  ];
}
