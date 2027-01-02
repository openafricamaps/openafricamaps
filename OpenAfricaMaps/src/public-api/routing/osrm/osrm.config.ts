import type { ModeFallback, TransportMode } from '../routing.types';
import { setting } from '../../../settings/runtime-settings';

/** Value of `engine` in API responses. */
export const ENGINE = 'osrm';

export const PROFILE_BY_MODE: Record<TransportMode, string> = {
  driving: 'driving',
  motorcycle: 'driving',
  tricycle: 'driving',
  truck: 'driving',
  walking: 'foot',
  cycling: 'cycling',
};

/**
 * Fallback urban speeds (km/h) used only when a routing engine returns no
 * positive duration for a non-zero distance or to size radial isochrone grids.
 */
export const SPEED_KMH: Record<TransportMode, number> = {
  driving: 28,
  motorcycle: 35,
  /** Tricycle à moteur, souvent chargé : plus lent que la voiture en ville. */
  tricycle: 22,
  /** Poids lourd : le plus lent en ville (gabarit, démarrages, carrefours). */
  truck: 20,
  walking: 5,
  cycling: 15,
};

/** En deçà, une manœuvre de simple continuité est absorbée. */
export const MICRO_MANEUVER_MAX_METERS = 25;
/** En deçà, deux virages opposés deviennent une instruction combinée. */
export const COMBINED_MANEUVER_MAX_METERS = 45;

export const REQUEST_TIMEOUT_MS = 8000;

/**
 * A point farther than this from every road is outside the routes of the
 * installation. Without a limit, OSRM moved both ends of a trip in a country
 * that was not calculated onto the same far road, and answered 0 km.
 */
export const MAX_ROAD_DISTANCE_METERS = 50_000;

/** `radiuses` of OSRM, for `count` points given by the caller. */
export function roadRadiuses(count: number): string {
  return Array<number>(count).fill(MAX_ROAD_DISTANCE_METERS).join(';');
}

/** Instance OSRM locale de docker-compose.yml, construite depuis NOTRE graphe. */
export const DEFAULT_OSRM_URL = 'http://localhost:5001';

export function osrmBaseUrls(): string[] {
  const urls = splitList(process.env.OSRM_BASE_URL);
  return urls.length > 0 ? urls : [DEFAULT_OSRM_URL];
}

/** Address and `OAM_PROFILES` name of the engines that can be left out. */
const OPTIONAL_ENGINES = {
  motorcycle: { url: 'OSRM_MOTO_URL', profile: 'moto' },
  tricycle: { url: 'OSRM_TRICYCLE_URL', profile: 'tricycle' },
  truck: { url: 'OSRM_TRUCK_URL', profile: 'truck' },
  walking: { url: 'OSRM_FOOT_URL', profile: 'foot' },
  cycling: { url: 'OSRM_BIKE_URL', profile: 'bicycle' },
} as const;

/**
 * Addresses of the engine dedicated to a mode; empty when it has none.
 *
 * docker-compose.yml gives every address in advance, so `OAM_PROFILES` tells
 * which engines exist: calling one that was never started would slow down each
 * request. Without `OAM_PROFILES`, every address given is used.
 */
export function dedicatedEngineUrls(
  mode: keyof typeof OPTIONAL_ENGINES,
): string[] {
  const { url, profile } = OPTIONAL_ENGINES[mode];
  const enabled = splitList(setting('OAM_PROFILES')?.toLowerCase());
  if (enabled.length > 0 && !enabled.includes(profile)) return [];
  return splitList(process.env[url]);
}

/** Modes with an engine of their own in use: the car always, the others by choice. */
export function availableModes(): TransportMode[] {
  const optional = Object.keys(OPTIONAL_ENGINES) as Array<
    keyof typeof OPTIONAL_ENGINES
  >;
  return [
    'driving',
    ...optional.filter((mode) => dedicatedEngineUrls(mode).length > 0),
  ];
}

export interface RoutingEngine {
  mode: TransportMode;
  /** Its name in `OAM_PROFILES`. */
  profile: string;
  /** Main address; null when none is set. */
  url: string | null;
}

/** Every engine the service knows, in use or not. */
export function knownEngines(): RoutingEngine[] {
  return [
    { mode: 'driving', profile: 'car', url: osrmBaseUrls()[0] },
    ...Object.entries(OPTIONAL_ENGINES).map(([mode, { url, profile }]) => ({
      mode: mode as TransportMode,
      profile,
      url: splitList(process.env[url])[0] ?? null,
    })),
  ];
}

/**
 * Instances d'un mode, dans l'ordre de bascule.
 *
 * Motorized secondary profiles (moto, tricycle, truck) fall back to car when
 * dedicated instances are not enabled; walking and cycling NEVER fall back
 * to car (routing pedestrians on motorways would be unsafe).
 */
export function osrmBaseUrlsFor(mode: TransportMode): string[] {
  if (mode === 'driving') return osrmBaseUrls();
  const dedicated = dedicatedEngineUrls(mode);
  return mode === 'walking' || mode === 'cycling'
    ? dedicated
    : [...dedicated, ...osrmBaseUrls()];
}

/**
 * Avertissement quand `baseUrl`, l'instance qui a répondu, est celle de la
 * voiture alors qu'un autre mode motorisé était demandé. On regarde l'instance
 * qui a RÉPONDU, pas la configuration : un moteur camion installé mais en panne
 * bascule aussi sur la voiture.
 */
export function modeFallbackFor(
  mode: TransportMode,
  baseUrl: string,
): ModeFallback | undefined {
  if (mode === 'driving' || PROFILE_BY_MODE[mode] !== 'driving') {
    return undefined;
  }
  if (!osrmBaseUrls().includes(baseUrl)) return undefined;
  return {
    requested: mode,
    used: 'driving',
    message: `No "${mode}" routing engine answered: this result was computed for a car. Roads, restrictions and durations may not suit the requested vehicle.`,
  };
}

function splitList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function correctedSeconds(
  distanceMeters: number,
  mode: TransportMode,
): number {
  return Math.max(
    30,
    Math.round((distanceMeters / 1000 / SPEED_KMH[mode]) * 3600),
  );
}
