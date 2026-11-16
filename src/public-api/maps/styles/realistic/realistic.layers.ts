import { realisticBaseLayers } from './base.layers';
import { realisticBoundariesLayers } from './boundaries.layers';
import { realisticLabelsLayers } from './labels.layers';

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
export function realisticLayers(): unknown[] {
  return [
    ...realisticBaseLayers(),
    ...realisticBoundariesLayers(),
    ...realisticLabelsLayers(),
  ];
}
