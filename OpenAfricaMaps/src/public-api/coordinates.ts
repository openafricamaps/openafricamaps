/**
 * Convention de coordonnées de l'API publique.
 *
 * TOUJOURS « latitude,longitude », en décimal, dans cet ordre, partout.
 *
 * C'est l'ordre que les humains lisent et copient depuis n'importe quelle
 * carte. GeoJSON impose l'inverse en interne : la conversion reste strictement
 * confinée à la couche de sérialisation et n'est jamais exposée.
 *
 * Une coordonnée est UNE valeur, pas deux paramètres : `at=12.6392,-8.0028`
 * plutôt que `lat=…&lng=…`. Cela supprime d'un coup la classe d'erreurs
 * « j'ai inversé latitude et longitude ».
 *
 * Les types vivent dans `coordinates.types.ts`, les fonctions d'analyse dans
 * `coordinate-parsing.ts` ; ce fichier les réunit pour les appelants existants.
 */
export type { LatLng, BoundingBox } from './coordinates.types';
export {
  parseLatLng,
  parseOptionalLatLng,
  parseBbox,
} from './coordinate-parsing';

import type { LatLng } from './coordinates.types';

/** Coordonnée sérialisée. Même forme dans TOUTES les réponses. */
export function serializeLatLng(latitude: number, longitude: number): LatLng {
  return { latitude, longitude };
}
