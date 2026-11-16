import type { Palette } from '../palette';
import { FONT_BOLD, FONT_REGULAR, VECTOR_SOURCE } from '../style-constants';

export function vectorLabelsLayers(palette: Palette): unknown[] {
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
        'text-color': palette.label,
        'text-halo-color': palette.labelHalo,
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
        // Une capitale ne s'écrit pas comme un quartier : la taille suit le
        // rang du lieu, sinon toutes les étiquettes se valent.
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
