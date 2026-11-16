import { dataPath } from '../../tools/data-dir';

/**
 * OSRM datasets: one versioned directory per profile (see
 * `tools/versioned-dir.ts`):
 *
 *   data/osrm/<profile>/<version>/<profile>.osrm.*
 *   data/osrm/<profile>/current
 *
 * `docker/osrm/serve.sh` watches `current` and restarts osrm-routed on the
 * new files: a few seconds without routing, during which the API answers 503.
 */

/** Profiles with a Lua file in docker/osrm/. */
export const KNOWN_PROFILES = ['car', 'moto', 'tricycle', 'truck'] as const;
export type OsrmProfile = (typeof KNOWN_PROFILES)[number];

/** Profiles to build, from OAM_PROFILES (comma-separated). Default: all. */
export function enabledProfiles(
  raw: string | undefined = process.env.OAM_PROFILES,
): OsrmProfile[] {
  if (!raw?.trim()) return [...KNOWN_PROFILES];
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
