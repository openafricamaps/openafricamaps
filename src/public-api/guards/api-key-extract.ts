import type { PublicRequest } from './public-request.types';

export interface ExtractedApiKey {
  readonly key: string;
  readonly source: 'header' | 'query';
}

/**
 * Returns the key presented with the request and its transport channel, or null.
 *
 * `Authorization: Bearer <key>` is the recommended channel. `?key=` is accepted
 * only for browser-loaded resources (`tiles`, `styles`, `offline`) where
 * headers cannot be attached natively.
 */
export function extractApiKeyWithSource(
  req: PublicRequest,
): ExtractedApiKey | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const key = header.slice(7).trim();
    return key === '' ? null : { key, source: 'header' };
  }
  const queryKey = req.query?.key;
  if (typeof queryKey === 'string' && queryKey.trim() !== '') {
    return { key: queryKey.trim(), source: 'query' };
  }
  return null;
}

/** Returns the key presented with the request, or null. */
export function extractApiKey(req: PublicRequest): string | null {
  return extractApiKeyWithSource(req)?.key ?? null;
}

export function clientIp(req: PublicRequest): string {
  // `trust proxy` is configured in bootstrap: Express already resolves
  // X-Forwarded-For into `req.ip` when the deployment sits behind a proxy.
  return req.ip ?? 'unknown';
}
