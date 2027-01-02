import type { MatrixRequest, MatrixResult } from '../routing-operations.types';
import { resolveDurationSeconds } from './duration';
import type { OsrmServiceCall } from './osrm-client';
import { ENGINE, roadRadiuses } from './osrm.config';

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
    radiuses: roadRadiuses(all.length),
  });

  const { payload, modeFallback } = await callOsrm<{
    code?: string;
    durations?: Array<Array<number | null>>;
    distances?: Array<Array<number | null>>;
  }>('table', request.mode, coords, query);

  const distances = payload.distances ?? [];
  const durations = (payload.durations ?? []).map((row, i) =>
    row.map((value, j) => {
      if (value === null || value === undefined) return null;
      const meters = distances[i]?.[j];
      const safeMeters = typeof meters === 'number' ? meters : 0;
      if (typeof meters !== 'number') return Math.round(value);
      return resolveDurationSeconds(value, safeMeters, request.mode, {
        allowZero: true,
        congestion: request.congestion,
      });
    }),
  );

  return {
    durations,
    distances: distances.map((row) =>
      row.map((v) => (typeof v === 'number' ? Math.round(v) : null)),
    ),
    engine: ENGINE,
    modeFallback,
  };
}
