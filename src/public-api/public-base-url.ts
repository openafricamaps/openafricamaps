import type { PublicRequest } from './guards/api-key.guard';

/**
 * Public URL of the API (`…/v1`), for links the client follows (styles,
 * tiles). `OAM_PUBLIC_URL` wins when set, e.g. behind a reverse proxy that
 * rewrites the host; otherwise it is derived from the request.
 */
export function publicBaseUrl(req: PublicRequest): string {
  const configured = process.env.OAM_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (configured) return `${configured}/v1`;
  const forwarded = req.headers['x-forwarded-proto'];
  const proto =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    'http';
  const host = req.headers.host ?? 'localhost';
  return `${proto}://${host}/v1`;
}
