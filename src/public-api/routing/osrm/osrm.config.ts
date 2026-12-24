import type { ModeFallback, TransportMode } from '../routing.types';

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

/** Instance OSRM locale de docker-compose.yml, construite depuis NOTRE graphe. */
export const DEFAULT_OSRM_URL = 'http://localhost:5001';

export function osrmBaseUrls(): string[] {
  return splitUrls(process.env.OSRM_BASE_URL) ?? [DEFAULT_OSRM_URL];
}

export const DEFAULT_OSRM_MOTO_URL = 'http://localhost:5003';

export function osrmMotoUrls(): string[] {
  return splitUrls(process.env.OSRM_MOTO_URL) ?? [];
}

export const DEFAULT_OSRM_TRICYCLE_URL = 'http://localhost:5004';

export function osrmTricycleUrls(): string[] {
  return splitUrls(process.env.OSRM_TRICYCLE_URL) ?? [];
}

export const DEFAULT_OSRM_TRUCK_URL = 'http://localhost:5005';

export function osrmTruckUrls(): string[] {
  return splitUrls(process.env.OSRM_TRUCK_URL) ?? [];
}

export function osrmFootUrls(): string[] {
  return splitUrls(process.env.OSRM_FOOT_URL) ?? [];
}

export function osrmBikeUrls(): string[] {
  return splitUrls(process.env.OSRM_BIKE_URL) ?? [];
}

/**
 * Instances d'un mode, dans l'ordre de bascule.
 *
 * Motorized secondary profiles (moto, tricycle, truck) fall back to car when
 * dedicated instances are not configured; walking and cycling NEVER fall back
 * to car (routing pedestrians on motorways would be unsafe).
 */
export function osrmBaseUrlsFor(mode: TransportMode): string[] {
  if (mode === 'motorcycle') return [...osrmMotoUrls(), ...osrmBaseUrls()];
  if (mode === 'tricycle') return [...osrmTricycleUrls(), ...osrmBaseUrls()];
  if (mode === 'truck') return [...osrmTruckUrls(), ...osrmBaseUrls()];
  if (mode === 'walking') return osrmFootUrls();
  if (mode === 'cycling') return osrmBikeUrls();
  return osrmBaseUrls();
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

function splitUrls(raw: string | undefined): string[] | null {
  const urls = (raw ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  return urls.length > 0 ? urls : null;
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
