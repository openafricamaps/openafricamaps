import { VECTOR_SOURCE } from '../style-constants';
import { realisticLaneArrowLayer } from './lane-arrows.layer';
import { realisticRoadLayers } from './realistic-roads';
import { palette } from './realistic.colors';

export function realisticBaseLayers(): unknown[] {
  return [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': palette.background },
    },
    {
      id: 'landuse_residential',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'landuse',
      filter: ['==', ['get', 'class'], 'residential'],
      paint: { 'fill-color': palette.background, 'fill-opacity': 1 },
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
    // Le goudron : casings, remplissages, marquage axial, liserés de voie,
    // passages piétons. Voir `realisticRoadLayers` pour l'ordre et ses raisons.
    ...realisticRoadLayers(),
    realisticLaneArrowLayer(),
  ];
}
