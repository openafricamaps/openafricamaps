import { FONT_BOLD, FONT_REGULAR, VECTOR_SOURCE } from '../style-constants';
import { palette } from './realistic.colors';

export function realisticLabelsLayers(): unknown[] {
  return [
    {
      id: 'road-label',
      type: 'symbol',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation_name',
      minzoom: 13,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FONT_REGULAR,
        'text-size': 11,
        'symbol-placement': 'line',
      },
      paint: {
        'text-color': '#e8edf6',
        'text-halo-color': '#161e2b',
        'text-halo-width': 1.2,
      },
    },
    {
      id: 'water-label',
      type: 'symbol',
      source: VECTOR_SOURCE,
      'source-layer': 'water_name',
      minzoom: 6,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FONT_REGULAR,
        'text-size': 12,
      },
      paint: {
        'text-color': palette.waterLabel,
        'text-halo-color': palette.labelHalo,
        'text-halo-width': 1,
      },
    },
    {
      id: 'place-label',
      type: 'symbol',
      source: VECTOR_SOURCE,
      'source-layer': 'place',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FONT_BOLD,
        'text-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          4,
          ['match', ['get', 'class'], 'city', 13, 10],
          14,
          ['match', ['get', 'class'], 'city', 20, 13],
        ],
      },
      paint: {
        'text-color': palette.label,
        'text-halo-color': palette.labelHalo,
        'text-halo-width': 1.4,
      },
    },
  ];
}
