import type { Palette } from '../palette';
import { VECTOR_SOURCE } from '../style-constants';

export function vectorBaseLayers(palette: Palette): unknown[] {
  return [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': palette.background },
    },
    {
      id: 'landcover',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'landcover',
      paint: { 'fill-color': palette.landcover, 'fill-opacity': 0.7 },
    },
    {
      id: 'park',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'park',
      paint: { 'fill-color': palette.park, 'fill-opacity': 0.6 },
    },
    {
      id: 'water',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'water',
      paint: { 'fill-color': palette.water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'waterway',
      minzoom: 8,
      paint: {
        'line-color': palette.water,
        // Le Niger doit rester visible au zoom régional, sans écraser la ville
        // au zoom rue : la largeur suit donc le zoom.
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 16, 4],
      },
    },
    {
      id: 'building',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-color': palette.building,
        'fill-outline-color': palette.buildingOutline,
      },
    },
  ];
}
