import type { TransportMode } from '../routing.types';
import { correctedSeconds } from './osrm.config';
import { setting } from '../../../settings/runtime-settings';

export interface DurationOptions {
  etaFactor?: number;
  congestion?: number;
  /** When true and distance is 0, return 0 rather than a minimum floor. */
  allowZero?: boolean;
}

/**
 * Resolves route/leg/matrix duration in seconds.
 *
 * Uses OSRM's calibrated Lua duration directly when positive (respecting
 * highway vs urban/unpaved road class speeds) multiplied by optional
 * `OAM_ETA_FACTOR` and historical peak-hour congestion. Falls back to the
 * West-African average-speed heuristic only if OSRM returned a missing/zero
 * duration for a non-zero distance.
 */
export function resolveDurationSeconds(
  rawDuration: number | null | undefined,
  distanceMeters: number,
  mode: TransportMode,
  options: DurationOptions = {},
): number {
  if (options.allowZero && distanceMeters === 0) return 0;

  const envFactor = Number(setting('OAM_ETA_FACTOR'));
  const etaFactor =
    options.etaFactor ??
    (Number.isFinite(envFactor) && envFactor > 0 ? envFactor : 1);
  const congestion =
    typeof options.congestion === 'number' &&
    Number.isFinite(options.congestion) &&
    options.congestion > 0
      ? options.congestion
      : 1;

  if (
    typeof rawDuration === 'number' &&
    Number.isFinite(rawDuration) &&
    rawDuration > 0
  ) {
    return Math.max(10, Math.round(rawDuration * etaFactor * congestion));
  }

  return Math.max(
    10,
    Math.round(correctedSeconds(distanceMeters, mode) * etaFactor * congestion),
  );
}
