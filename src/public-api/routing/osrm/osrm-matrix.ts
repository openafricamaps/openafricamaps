import type { MatrixRequest, MatrixResult } from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import { correctedSeconds } from './osrm.config';

/**
 * Matrice des distances et durées — service `/table` d'OSRM.
 *
 * `sources` et `destinations` désignent des indices dans la liste unique de
 * coordonnées envoyée : OSRM n'accepte pas deux listes séparées. Origines
 * puis destinations, dans cet ordre, et les indices suivent.
 */
export async function osrmMatrix(
  request: MatrixRequest,
  callOsrm: OsrmServiceCall,
  engine: string,
): Promise<MatrixResult> {
  const all = [...request.origins, ...request.destinations];
  const coords = all.map((p) => `${p.longitude},${p.latitude}`).join(';');

  const sources = request.origins.map((_, i) => i).join(';');
  const destinations = request.destinations
    .map((_, i) => request.origins.length + i)
    .join(';');

  const query = new URLSearchParams({
    sources,
    destinations,
    annotations: 'duration,distance',
  });

  const payload = await callOsrm<{
    code?: string;
    durations?: Array<Array<number | null>>;
    distances?: Array<Array<number | null>>;
  }>('table', request.mode, coords, query);

  // OSRM renvoie les durées de son propre modèle de vitesse ; on applique la
  // même correction que sur les itinéraires, sinon une matrice et un
  // itinéraire entre les deux mêmes points ne s'accorderaient pas.
  const distances = payload.distances ?? [];
  const durations = (payload.durations ?? []).map((row, i) =>
    row.map((value, j) => {
      if (value === null || value === undefined) return null;
      const meters = distances[i]?.[j];
      if (typeof meters !== 'number') return Math.round(value);
      // Le plancher de 30 s vaut pour un TRAJET, pas pour la diagonale :
      // annoncer « 30 secondes » pour aller d'un point à lui-même fausserait
      // tout calcul de proximité bâti sur la matrice.
      return meters === 0 ? 0 : correctedSeconds(meters, request.mode);
    }),
  );

  return {
    durations,
    distances: distances.map((row) =>
      row.map((v) => (typeof v === 'number' ? Math.round(v) : null)),
    ),
    engine,
  };
}
