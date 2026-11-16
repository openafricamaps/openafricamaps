import { VECTOR_SOURCE } from '../style-constants';

/**
 * Flèches de direction au sol — MÊME LIMITE que les passages piétons : l'image
 * `lane-arrow-straight` doit exister dans le sprite servi, faute de quoi
 * MapLibre pose la couche sans rien dessiner, silencieusement.
 */
export function realisticLaneArrowLayer(minzoom = 17): unknown {
  return {
    id: 'road-lane-arrows',
    type: 'symbol',
    source: VECTOR_SOURCE,
    'source-layer': 'transportation',
    minzoom,
    filter: [
      'match',
      ['get', 'class'],
      ['motorway', 'trunk', 'primary'],
      true,
      false,
    ],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 120,
      'icon-image': 'lane-arrow-straight',
      'icon-size': 0.6,
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
    },
  };
}

/**
 * Style complet : décor neutre et clair (repris de `standard`), chaussées au
 * traitement « goudron réaliste » ci-dessus.
 *
 * Le décor n'est PAS reconstruit depuis `vectorLayers` : cette fonction-là
 * imbrique un casing puis un remplissage PAR CLASSE, alors que le rendu
 * réaliste exige que TOUS les casings passent avant TOUS les remplissages
 * (voir le commentaire de `realisticRoadLayers`). Dupliquer le décor neutre
 * ici — une vingtaine de lignes stables, non paramétrées par classe — coûte
 * moins qu'un paramètre de plus dans une fonction déjà utilisée par quatre
 * styles.
 */
