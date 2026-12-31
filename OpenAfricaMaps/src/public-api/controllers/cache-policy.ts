import type { Response } from 'express';
import type { PublicRequest } from '../guards/public-request.types';

/** How long a browser may show its copy while it fetches a newer one. */
const STALE_SECONDS = 86_400;

/**
 * Lets a successful answer be kept. One obtained with a key is `private`: a
 * CDN would otherwise give it to callers without a key, or whose key was
 * revoked. Errors are never kept, see the exception filters.
 */
export function keepAnswer(
  req: PublicRequest,
  res: Response,
  seconds: number,
): void {
  const scope = req.apiContext?.presentedKey ? 'private' : 'public';
  res.vary('Authorization');
  res.setHeader(
    'Cache-Control',
    `${scope}, max-age=${seconds}, stale-while-revalidate=${STALE_SECONDS}`,
  );
}
