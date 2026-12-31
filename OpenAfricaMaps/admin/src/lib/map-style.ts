import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

const SOURCE = 'data';
const OUTSIDE = 'outside';
const AREAS = 'data-areas';
const GROUPS = 'data-groups';
const POINTS = 'data-points';
/** What can be clicked, the most precise first. */
export const CLICKABLE = [POINTS, GROUPS, AREAS];
export const isGroup = (layer: string) => layer === GROUPS;

const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const AREAS_CREDIT = '<a href="https://data.humdata.org/dashboards/cod">OCHA COD-AB</a>';

const COLORS = {
  light: { main: '#c4502a', on: '#ffffff', ink: '#241c19', halo: '#ffffff', outside: '#f6f0ee' },
  dark: { main: '#e07b58', on: '#1c1613', ink: '#ede6e4', halo: '#16110f', outside: '#211a17' },
};

/**
 * The base map with the data on it, and nothing around the countries: `outside`
 * covers the rest of it. Addresses are paths: they become those of this page.
 */
export function styleWithData(base: StyleSpecification, tiles: string, outside: string, dark: boolean, origin: string): StyleSpecification {
  // The base map already names OpenStreetMap.
  const attribution = [Object.keys(base.sources).length === 0 && OSM_CREDIT, AREAS_CREDIT].filter(Boolean).join(' &middot; ');
  const color = COLORS[dark ? 'dark' : 'light'];
  const font = ['Noto Sans Medium'];
  const text = { 'text-font': font, 'text-size': 12 };
  const halo = { 'text-color': color.ink, 'text-halo-color': color.halo, 'text-halo-width': 1.5 };
  const layers: LayerSpecification[] = [
    { id: OUTSIDE, type: 'fill', source: OUTSIDE, 'source-layer': 'outside', paint: { 'fill-color': color.outside, 'fill-antialias': false } },
    { id: AREAS, type: 'fill', source: SOURCE, 'source-layer': 'areas', paint: { 'fill-color': color.main, 'fill-opacity': 0.07 } },
    { id: 'data-borders', type: 'line', source: SOURCE, 'source-layer': 'areas', paint: { 'line-color': color.main, 'line-width': ['match', ['get', 'level'], 1, 2, 1] } },
    {
      id: GROUPS, type: 'circle', source: SOURCE, 'source-layer': 'points', filter: ['has', 'count'],
      paint: {
        'circle-color': color.main,
        'circle-opacity': 0.9,
        'circle-radius': ['step', ['get', 'count'], 12, 100, 16, 1000, 20, 10000, 25],
        'circle-stroke-color': color.halo,
        'circle-stroke-width': 2,
      },
    },
    {
      id: POINTS, type: 'circle', source: SOURCE, 'source-layer': 'points', filter: ['!', ['has', 'count']],
      paint: { 'circle-color': color.main, 'circle-radius': 6, 'circle-stroke-color': color.halo, 'circle-stroke-width': 2 },
    },
    {
      id: 'data-counts', type: 'symbol', source: SOURCE, 'source-layer': 'points', filter: ['has', 'count'],
      layout: { ...text, 'text-field': ['number-format', ['get', 'count'], {}], 'text-allow-overlap': true },
      paint: { 'text-color': color.on },
    },
    {
      id: 'data-names', type: 'symbol', source: SOURCE, 'source-layer': 'points', filter: ['!', ['has', 'count']], minzoom: 12,
      layout: { ...text, 'text-field': ['get', 'name'], 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 10, 'text-optional': true },
      paint: halo,
    },
    {
      id: 'data-area-names', type: 'symbol', source: SOURCE, 'source-layer': 'areas',
      layout: { ...text, 'text-field': ['get', 'name'], 'text-max-width': 8 },
      paint: halo,
    },
  ];
  return {
    ...base,
    glyphs: origin + base.glyphs,
    sprite: origin + (base.sprite as string),
    sources: {
      ...Object.fromEntries(
        Object.entries(base.sources).map(([id, source]) => [
          id,
          'tiles' in source ? { ...source, tiles: source.tiles?.map((path) => origin + path) } : source,
        ]),
      ),
      [OUTSIDE]: { type: 'vector', tiles: [origin + outside], maxzoom: 14 },
      [SOURCE]: { type: 'vector', tiles: [origin + tiles], maxzoom: 14, attribution },
    },
    layers: [...base.layers, ...layers],
  };
}

/** The page of a place or a locality on OpenStreetMap, from its identifier here. */
export function osmLink(id: string): string | null {
  const [, type, number] = /^(n|w|r|node\/|way\/|relation\/)(\d+)$/.exec(id) ?? [];
  const name = { n: 'node', w: 'way', r: 'relation' }[type?.[0] ?? ''];
  return name ? `https://www.openstreetmap.org/${name}/${number}` : null;
}
