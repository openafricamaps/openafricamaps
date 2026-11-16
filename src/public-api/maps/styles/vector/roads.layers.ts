import type { Palette } from '../palette';
import { VECTOR_SOURCE } from '../style-constants';

export function vectorRoadsLayers(palette: Palette): unknown[] {
  return [
    // Le contour se dessine SOUS le remplissage de la voie : c'est ce qui donne
    // une route bordée plutôt qu'un trait plat.
    {
      id: 'road-casing',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: 11,
      filter: ['!=', ['get', 'class'], 'path'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.roadCasing,
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 18, 22],
      },
    },
    {
      id: 'road-minor',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: 12,
      filter: [
        'match',
        ['get', 'class'],
        ['minor', 'service', 'track'],
        true,
        false,
      ],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.roadMinor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 18, 14],
      },
    },
    {
      id: 'road-major',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: 8,
      filter: [
        'match',
        ['get', 'class'],
        ['primary', 'secondary', 'tertiary', 'trunk'],
        true,
        false,
      ],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.roadMajor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 18, 18],
      },
    },
    {
      id: 'road-motorway',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: 5,
      filter: ['==', ['get', 'class'], 'motorway'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': palette.roadMotorway,
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 18, 20],
      },
    },
  ];
}
