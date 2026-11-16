import { VECTOR_SOURCE } from '../style-constants';
import { bg, landcover, landuse, landuseOutline, water } from './drive.colors';

export function driveBaseLayers(): unknown[] {
  return [
    { id: 'background', type: 'background', paint: { 'background-color': bg } },
    {
      id: 'landcover',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'landcover',
      paint: { 'fill-color': landcover },
    },
    // `landuse` — zones d'usage humain (résidentiel, commercial…) — distinct de
    // `landcover` (couverture naturelle) dans le schéma OpenMapTiles. Fondu
    // dans la même famille bleu-gris : une vue de conduite ne cherche pas à
    // distinguer un quartier d'affaires d'un autre, seulement le bâti de la
    // chaussée.
    {
      id: 'landuse',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'landuse',
      paint: { 'fill-color': landuse },
    },
    {
      id: 'park',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'park',
      // Désaturé comme le reste : une vue de conduite AutoNavi ne verdit pas
      // les parcs, elle garde l'attention sur la chaussée.
      paint: { 'fill-color': landuse },
    },
    // Contours de parcelles/blocs. OpenMapTiles ne porte pas de couche
    // « parcels » dédiée : le bloc urbain lisible sur une vue de conduite est,
    // dans ce schéma, la polygonale `landuse` elle-même — on trace donc son
    // contour plutôt que son remplissage, en plus du remplissage déjà posé.
    {
      id: 'landuse-outline',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'landuse',
      minzoom: 13,
      paint: {
        'line-color': landuseOutline,
        'line-width': 0.6,
        'line-opacity': 0.8,
      },
    },
    {
      id: 'water',
      type: 'fill',
      source: VECTOR_SOURCE,
      'source-layer': 'water',
      paint: { 'fill-color': water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'waterway',
      minzoom: 8,
      paint: {
        'line-color': water,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 16, 4],
      },
    },
  ];
}
