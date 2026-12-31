import type { StyleSpecification } from 'maplibre-gl';
import { expect, it } from 'vitest';
import { osmLink, styleWithData } from '@/lib/map-style';

it('draws the data over the base map, from the address of the page only', () => {
  const base = {
    version: 8, glyphs: '/static/{fontstack}/{range}.pbf', sprite: '/static/dark',
    sources: { basemap: { type: 'vector', tiles: ['/v1/admin/geo/map/basemap/{z}/{x}/{y}'] } },
    layers: [{ id: 'background', type: 'background' }],
  } as StyleSpecification;
  const style = styleWithData(base, '/v1/admin/geo/map/tiles/places/{z}/{x}/{y}?q=a', '/v1/admin/geo/map/tiles/outside/{z}/{x}/{y}', false, 'https://maps.example.org');
  expect(style.glyphs).toBe('https://maps.example.org/static/{fontstack}/{range}.pbf');
  const tiles = Object.values(style.sources).flatMap((source) => ('tiles' in source ? source.tiles! : []));
  expect(tiles).toHaveLength(3);
  expect(tiles.every((url) => url.startsWith('https://maps.example.org/v1/admin/'))).toBe(true);
  // The surroundings hide the base map, never the data.
  expect(style.layers.slice(0, 2).map(({ id }) => id)).toEqual(['background', 'outside']);
});

it('links to OpenStreetMap what comes from it', () => {
  expect(osmLink('n3463825461')).toBe('https://www.openstreetmap.org/node/3463825461');
  expect(osmLink('relation/12584570')).toBe('https://www.openstreetmap.org/relation/12584570');
  for (const id of ['custom:hub-1', '', 'overture:n12', 'n12"']) expect(osmLink(id)).toBeNull();
});
