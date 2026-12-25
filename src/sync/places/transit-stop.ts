/** Bus stop, platform, stop position or station, as tagged in OpenStreetMap. */
export function isTransitStop(tags: Record<string, string>): boolean {
  return transitStopKey(tags) !== null;
}

/** The tag that makes it a stop: "highway=bus_stop", "public_transport=platform". */
export function transitStopKey(tags: Record<string, string>): string | null {
  if (tags.highway === 'bus_stop') return 'highway=bus_stop';
  const kind = tags.public_transport?.trim();
  return kind && kind !== 'no' ? `public_transport=${kind}` : null;
}
