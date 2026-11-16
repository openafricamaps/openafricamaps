import type { Palette } from '../palette';
import { VECTOR_SOURCE } from '../style-constants';

export function vectorBoundariesLayers(palette: Palette): unknown[] {
  return [
    {
      id: 'boundary',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'boundary',
      filter: ['<=', ['get', 'admin_level'], 4],
      paint: {
        'line-color': palette.boundary,
        'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 10, 1.6],
        'line-dasharray': [3, 2],
      },
    },
  ];
}
