import { realisticLaneArrowLayer } from '../realistic/lane-arrows.layer';
import { realisticRoadLayers } from '../realistic/realistic-roads';
import { VECTOR_SOURCE } from '../style-constants';
import { building, buildingOutline, laneOptions } from './drive.colors';

export function driveBuildingsLayers(): unknown[] {
  return [
    // Bâtiments : REMPLISSAGE PLAT, jamais `fill-extrusion`. La couleur est
    // volontairement proche du fond — c'est le pitch de la caméra qui donne le
    // relief, pas le volume des bâtiments.
    {
      id: 'building',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'building',
      minzoom: 13,
      paint: { 'fill-color': building },
    },
    {
      id: 'building-outline',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'line-color': buildingOutline,
        'line-width': 0.5,
        'line-opacity': 0.7,
      },
    },
    // Le goudron — casings, remplissages, marquage axial, liserés de voie,
    // passages piétons. Marquages détaillés dès z16, pas z17 : la demande ici
    // est explicitement « 15-16 », plus tôt que pour le style `realistic`.
    ...realisticRoadLayers(laneOptions),
    realisticLaneArrowLayer(16),
  ];
}
