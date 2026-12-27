import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import type {
  MapMatchPoint,
  MapMatchRequest,
  MapMatchResult,
  MatchedSegment,
} from '../routing-operations.types';
import type { OsrmServiceCall } from './osrm-client';
import type { OsrmLeg } from './osrm.types';
import { ENGINE } from './osrm.config';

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
): Promise<MapMatchResult> {
  const { kept, seconds } = onePerSecond(request.path);
  const path = kept.map((index) => request.path[index]);
  const coords = path.map((p) => `${p.longitude},${p.latitude}`).join(';');

  const query = new URLSearchParams({
    geometries: 'geojson',
    overview: 'full',
    annotations: 'false',
  });

  if (seconds) query.set('timestamps', seconds.join(';'));

  // `radiuses` dit au moteur jusqu'où chercher autour de chaque point. Sans
  // précision fournie, 20 m est le compromis usuel en ville : assez large
  // pour absorber le bruit GPS, assez serré pour ne pas sauter de rue.
  query.set(
    'radiuses',
    path
      .map((p) => Math.min(50, Math.max(5, p.accuracyMeters ?? 20)))
      .join(';'),
  );

  const { payload, modeFallback } = await callOsrm<{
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

  const matchings = payload.matchings ?? [];
  if (matchings.length === 0) {
    throw PublicApiError.unprocessable(
      PublicErrorCode.NO_ROUTE_FOUND,
      "Cette trace n'a pu être recalée sur aucune route. Vérifiez l'ordre des points et leur espacement.",
    );
  }

  // Un `tracepoint` nul signale un point que le moteur a écarté : trop loin
  // du réseau, ou incohérent avec ses voisins. Le taire serait mentir sur ce
  // qui a été recalé.
  const points = (payload.tracepoints ?? []).flatMap((tp, index) => {
    if (!tp?.location) return [];
    return [
      {
        location: { latitude: tp.location[1], longitude: tp.location[0] },
        offsetMeters:
          typeof tp.distance === 'number' ? Math.round(tp.distance) : null,
        streetName: tp.name?.trim() ? tp.name : null,
        sourceIndex: kept[index],
      },
    ];
  });

  // OSRM coupe la trace en plusieurs `matchings` dès qu'elle devient incohérente
  // (tunnel, perte de signal, long arrêt). Ne garder que le premier ferait
  // disparaître tout le reste du trajet.
  const segments = matchings.map((matching): MatchedSegment => ({
    geometry: {
      type: 'LineString',
      coordinates: matching.geometry?.coordinates ?? [],
    },
    distanceMeters: Math.round(matching.distance ?? 0),
    confidence:
      typeof matching.confidence === 'number' ? matching.confidence : null,
  }));

  return {
    points,
    geometry: {
      type: 'LineString',
      coordinates: segments.flatMap((s) => s.geometry.coordinates),
    },
    segments,
    distanceMeters: Math.round(
      matchings.reduce((sum, m) => sum + (m.distance ?? 0), 0),
    ),
    confidence: overallConfidence(segments),
    engine: ENGINE,
    modeFallback,
  };
}

/**
 * OSRM ne compte qu'en secondes entières. Il écarte les points d'une même
 * seconde, et parfois leurs voisins, puis coupe la trace là où il en manque :
 * la distance rendue tombe de moitié. Un point par seconde lui suffit ; les
 * autres n'ont pas de position recalée, ce que `sourceIndex` permet de voir.
 *
 * Décaler ces points d'une seconde, ou taire toutes les heures, garderait tout
 * mais compterait les allers-retours du bruit GPS comme de la route.
 */
function onePerSecond(path: readonly MapMatchPoint[]): {
  /** Indices des points gardés. */
  kept: number[];
  seconds?: number[];
} {
  const all = path.map((_, index) => index);
  const seconds = path.map((p) => Math.floor(p.timestamp ?? NaN));
  if (seconds.some(Number.isNaN)) return { kept: all };
  const kept = all.filter((i) => i === 0 || seconds[i] > seconds[i - 1]);
  // La même seconde partout : l'heure n'apprend rien.
  if (kept.length < 2) return { kept: all };
  return { kept, seconds: kept.map((i) => seconds[i]) };
}

/** Moyenne pondérée par la distance : un bref segment douteux ne condamne pas la trace. */
function overallConfidence(segments: MatchedSegment[]): number | null {
  const known = segments.filter((s) => s.confidence !== null);
  if (known.length === 0) return null;
  if (known.length === 1) return known[0].confidence;
  const weight = (s: MatchedSegment) => Math.max(1, s.distanceMeters);
  const total = known.reduce((sum, s) => sum + weight(s), 0);
  return (
    known.reduce((sum, s) => sum + (s.confidence ?? 0) * weight(s), 0) / total
  );
}
