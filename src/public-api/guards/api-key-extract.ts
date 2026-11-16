import type { PublicRequest } from './public-request.types';

/**
 * Returns the key presented with the request, or null.
 *
 * `Authorization: Bearer <key>` is the recommended channel. `?key=` is also
 * accepted because some resources (styles, tiles, `/js`, `/embed`) are loaded
 * by the browser itself and cannot carry a header. A key in a URL ends up in
 * logs and Referer headers: operators who expose keys to browsers should use
 * dedicated keys they can rotate.
 */
export function extractApiKey(req: PublicRequest): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const key = header.slice(7).trim();
    return key === '' ? null : key;
  }
  const queryKey = req.query?.key;
  if (typeof queryKey === 'string' && queryKey.trim() !== '') {
    return queryKey.trim();
  }
  return null;
}

export function clientIp(req: PublicRequest): string {
  // `trust proxy` is configured in bootstrap: Express already resolves
  // X-Forwarded-For into `req.ip` when the deployment sits behind a proxy.
  return req.ip ?? 'unknown';
}
