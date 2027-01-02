/**
 * Geofabrik publishes once a day, from several servers that date the same file
 * up to a few minutes apart.
 */
const SAME_PUBLICATION_MS = 60 * 60 * 1000;

export function isNewerPublication(remote: Date, local: Date): boolean {
  return remote.getTime() - local.getTime() > SAME_PUBLICATION_MS;
}

export function isSamePublication(a: Date, b: Date): boolean {
  return !isNewerPublication(a, b) && !isNewerPublication(b, a);
}
