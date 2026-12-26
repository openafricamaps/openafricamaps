import type { RouteIntersection, RouteLane } from '../route-maneuver.types';
import type { OsrmIntersection, OsrmLane } from './osrm.types';

/**
 * Carrefours d'une étape vers le contrat public.
 *
 * `undefined` — jamais `[]` — quand OSRM n'en signale aucun : un tableau vide
 * laisserait croire à une ligne droite sans le moindre croisement, ce que
 * l'absence de la donnée ne permet pas d'affirmer.
 */
export function normalizeIntersections(
  raw?: OsrmIntersection[],
): RouteIntersection[] | undefined {
  if (!raw || raw.length === 0) return undefined;

  const intersections = raw
    .filter((i) => Array.isArray(i.location) && Array.isArray(i.bearings))
    .map((i) => ({
      location: { latitude: i.location![1], longitude: i.location![0] },
      bearings: i.bearings!.filter(
        (b) => typeof b === 'number' && Number.isFinite(b),
      ),
      lanes: normalizeLanes(i.lanes),
    }));

  return intersections.length > 0 ? intersections : undefined;
}

export function normalizeLanes(raw?: OsrmLane[]): RouteLane[] | undefined {
  if (!raw || raw.length === 0) return undefined;

  const lanes = raw
    .filter((l) => Array.isArray(l.indications))
    .map((l) => ({
      indications: l.indications!.filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      ),
      valid: l.valid === true,
    }));

  return lanes.length > 0 ? lanes : undefined;
}
