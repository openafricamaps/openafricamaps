import { dataPath } from '../../tools/data-dir';
import { setting } from '../../settings/runtime-settings';

/**
 * OSRM datasets: one versioned directory per profile (and optional shard).
 *
 *   data/osrm/<profile>/<version>/<profile>.osrm.*
 *   data/osrm/<region>/<profile>/<version>/<profile>.osrm.*
 */

/** Profiles with a Lua file in docker/osrm/. */
export const KNOWN_PROFILES = [
  'car',
  'moto',
  'tricycle',
  'truck',
  'foot',
  'bicycle',
] as const;
export type OsrmProfile = (typeof KNOWN_PROFILES)[number];

/** Profiles built by default (VPS-light footprint: car + moto). */
export const DEFAULT_PROFILES: readonly OsrmProfile[] = ['car', 'moto'];

/** Profiles to build, from OAM_PROFILES (comma-separated). Default: car, moto. */
export function enabledProfiles(
  raw: string | undefined = setting('OAM_PROFILES'),
): OsrmProfile[] {
  if (!raw?.trim()) return [...DEFAULT_PROFILES];
  const wanted = raw
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const unknown = wanted.filter(
    (p) => !(KNOWN_PROFILES as readonly string[]).includes(p),
  );
  if (unknown.length > 0) {
    throw new Error(
      `Unknown routing profile(s) in OAM_PROFILES: ${unknown.join(', ')}. ` +
        `Known: ${KNOWN_PROFILES.join(', ')}.`,
    );
  }
  return wanted as OsrmProfile[];
}

/** Root of the versioned datasets of a profile. */
export function profileRoot(profile: OsrmProfile): string {
  return dataPath('osrm', profile);
}
