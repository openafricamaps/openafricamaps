import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type {
  MapMatchRequest,
  MapMatchResult,
} from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import type { OsrmLeg } from './osrm.types';

/**
 * Recalage d'une trace GPS sur le réseau — service `/match` d'OSRM.
 *
 * Les horodatages, quand la trace en porte, changent tout : ils permettent au
 * moteur d'écarter les sauts impossibles. Une trace sans temps se recale
 * quand même, avec une confiance moindre.
 */
export async function osrmMatch(
  request: MapMatchRequest,
  callOsrm: OsrmServiceCall,
  engine: string,
): Promise<MapMatchResult> {
  const coords = request.path
    .map((p) => `${p.longitude},${p.latitude}`)
    .join(';');

  const query = new URLSearchParams({
    geometries: 'geojson',
    overview: 'full',
    annotations: 'false',
  });

  const timestamps = request.path.map((p) => p.timestamp);
  if (timestamps.every((t) => typeof t === 'number')) {
    query.set('timestamps', timestamps.join(';'));
  }

  // `radiuses` dit au moteur jusqu'où chercher autour de chaque point. Sans
  // précision fournie, 20 m est le compromis usuel en ville : assez large
  // pour absorber le bruit GPS, assez serré pour ne pas sauter de rue.
  query.set(
    'radiuses',
    request.path
      .map((p) => Math.min(50, Math.max(5, p.accuracyMeters ?? 20)))
      .join(';'),
  );

  const payload = await callOsrm<{
    code?: string;
    matchings?: Array<{
      distance?: number;
      confidence?: number;
      geometry?: { coordinates?: [number, number][] };
      legs?: OsrmLeg[];
    }>;
    tracepoints?: Array<{
      location?: [number, number];
      distance?: number;
      name?: string;
      waypoint_index?: number;
    } | null>;
  }>('match', request.mode, coords, query);

  const matching = payload.matchings?.[0];
  if (!matching) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      "Cette trace n'a pu être recalée sur aucune route. Vérifiez l'ordre des points et leur espacement.",
    );
  }

  // Un `tracepoint` nul signale un point que le moteur a écarté : trop loin
  // du réseau, ou incohérent avec ses voisins. Le taire serait mentir sur ce
  // qui a été recalé.
  const points = (payload.tracepoints ?? []).flatMap((tp, sourceIndex) => {
    if (!tp?.location) return [];
    return [
      {
        location: { latitude: tp.location[1], longitude: tp.location[0] },
        offsetMeters:
          typeof tp.distance === 'number' ? Math.round(tp.distance) : null,
        streetName: tp.name?.trim() ? tp.name : null,
        sourceIndex,
      },
    ];
  });

  return {
    points,
    geometry: {
      type: 'LineString',
      coordinates: matching.geometry?.coordinates ?? [],
    },
    distanceMeters: Math.round(matching.distance ?? 0),
    confidence:
      typeof matching.confidence === 'number' ? matching.confidence : null,
    engine,
  };
}
