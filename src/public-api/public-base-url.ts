import type { PublicRequest } from './guards/api-key.guard';

const SAFE_HOST_HEADER =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*|\[[0-9a-f:]+\])(?::\d{1,5})?$/i;

/**
 * Public URL of the API (`…/v1`), for links the client follows (styles,
 * tiles). `OAM_PUBLIC_URL` wins when set (recommended in production); otherwise
 * it is derived from Express's trusted `req.protocol` and a strictly validated
 * `Host` header so spoofed headers cannot poison links or crash `new URL()`.
 */
export function publicBaseUrl(req: PublicRequest): string {
  const configured = process.env.OAM_PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (configured) return `${configured}/v1`;

  const rawProto = req.protocol?.trim().toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost =
    typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  const host = SAFE_HOST_HEADER.test(rawHost) ? rawHost : 'localhost';
  return `${proto}://${host}/v1`;
}
