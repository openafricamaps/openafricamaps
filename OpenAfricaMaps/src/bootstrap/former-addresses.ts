import type { NextFunction, Request, Response } from 'express';

/**
 * Addresses used before the APIs were grouped by family. They keep answering,
 * and the `Link` header gives the new one.
 */
export const FORMER_ADDRESSES: ReadonlyArray<readonly [string, string]> = [
  ['countries', 'regions/countries'],
  ['areas', 'regions/areas'],
  ['localities', 'regions/localities'],
  ['geocode/autocomplete', 'places/autocomplete'],
  ['geocode', 'places/geocode'],
  ['search', 'places/search'],
  ['directions', 'routes/directions'],
  ['navigation', 'routes/navigation'],
  ['eta', 'routes/eta'],
  ['matrix', 'routes/matrix'],
  ['map-matching', 'routes/map-matching'],
  ['optimize', 'routes/optimize'],
  ['nearest', 'routes/nearest'],
  ['isochrone', 'routes/isochrone'],
  ['tiles', 'maps/tiles'],
  ['offline', 'maps/offline'],
];

/** New address of a former one, or `null`. The first match wins. */
export function currentAddress(url: string): string | null {
  for (const [former, current] of FORMER_ADDRESSES) {
    const prefix = `/v1/${former}`;
    if (!url.startsWith(prefix)) continue;
    const rest = url.slice(prefix.length);
    if (rest === '' || /^[/?]/.test(rest)) return `/v1/${current}${rest}`;
  }
  return null;
}

export function serveFormerAddresses(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const current = currentAddress(req.url);
  if (current) {
    req.url = current;
    // Path only: the query may carry a key.
    res.setHeader(
      'Link',
      `<${current.split('?')[0]}>; rel="successor-version"`,
    );
  }
  next();
}
