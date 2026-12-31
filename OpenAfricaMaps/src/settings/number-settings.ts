import { setting } from './runtime-settings';

export interface NumberRule {
  fallback: number;
  min: number;
  max: number;
  /** Whole numbers only, unless this says otherwise. */
  decimals?: boolean;
}

/**
 * Numbers an operator may want to change. The highest values stay within what
 * the routing engine accepts (100 points per request) and what one request may
 * cost the machine.
 */
export const NUMBER_SETTINGS = {
  OAM_ETA_FACTOR: { fallback: 1, min: 0.5, max: 3, decimals: true },
  OAM_RUSH_FACTOR: { fallback: 1.35, min: 1, max: 3, decimals: true },
  OAM_RUSH_FACTOR_MOTO: { fallback: 1.15, min: 1, max: 3, decimals: true },
  OAM_RATE_LIMIT_PER_MINUTE: { fallback: 600, min: 0, max: 1_000_000 },
  OAM_DEFAULT_RADIUS_METERS: { fallback: 5000, min: 100, max: 50_000 },
  GEOCODING_LIMIT: { fallback: 6, min: 1, max: 20 },
  GEOCODING_CACHE_TTL_SECONDS: { fallback: 86_400, min: 60, max: 2_592_000 },
  OAM_MAX_BATCH_ITEMS: { fallback: 100, min: 1, max: 500 },
  OAM_MAX_WAYPOINTS: { fallback: 25, min: 2, max: 100 },
  OAM_MAX_TOUR_STOPS: { fallback: 50, min: 2, max: 100 },
  OAM_MAX_FLEET_VEHICLES: { fallback: 20, min: 1, max: 50 },
  OAM_MAX_FLEET_STOPS: { fallback: 80, min: 1, max: 99 },
  OAM_MAX_MATRIX_SIDE: { fallback: 25, min: 2, max: 100 },
  OAM_MAX_MATRIX_CELLS: { fallback: 300, min: 4, max: 10_000 },
  OAM_MAX_ISOCHRONE_MINUTES: { fallback: 60, min: 5, max: 120 },
  OAM_MAX_GEOFENCE_POINTS: { fallback: 100, min: 1, max: 1000 },
  OAM_MAX_GEOFENCE_ZONES: { fallback: 50, min: 1, max: 200 },
} as const satisfies Record<string, NumberRule>;

export type NumberSettingName = keyof typeof NUMBER_SETTINGS;

/** Why this text is not usable for the setting, or `null`. */
export function numberProblem(
  { min, max, decimals }: NumberRule,
  raw: string,
): string | null {
  const text = raw.trim();
  const value = Number(text);
  const written = decimals ? /^\d+(\.\d+)?$/.test(text) : /^\d+$/.test(text);
  return written && value >= min && value <= max
    ? null
    : `use a ${decimals ? '' : 'whole '}number from ${min} to ${max}`;
}

/** The number that applies now. A value of `.env` that is not usable is ignored. */
export function numberSetting(name: NumberSettingName): number {
  const rule: NumberRule = NUMBER_SETTINGS[name];
  const raw = setting(name);
  return raw === undefined || numberProblem(rule, raw) !== null
    ? rule.fallback
    : Number(raw);
}

/** What one request may hold (`GET /v1/capabilities`). */
export const currentLimits = () => ({
  batchItems: numberSetting('OAM_MAX_BATCH_ITEMS'),
  waypoints: numberSetting('OAM_MAX_WAYPOINTS'),
  tourStops: numberSetting('OAM_MAX_TOUR_STOPS'),
  fleetVehicles: numberSetting('OAM_MAX_FLEET_VEHICLES'),
  fleetStops: numberSetting('OAM_MAX_FLEET_STOPS'),
  matrixSide: numberSetting('OAM_MAX_MATRIX_SIDE'),
  matrixCells: numberSetting('OAM_MAX_MATRIX_CELLS'),
  isochroneMinutes: numberSetting('OAM_MAX_ISOCHRONE_MINUTES'),
  geofencePoints: numberSetting('OAM_MAX_GEOFENCE_POINTS'),
  geofenceZones: numberSetting('OAM_MAX_GEOFENCE_ZONES'),
});
