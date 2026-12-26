import type { Request } from 'express';

/** Context attached to every public request by `ApiKeyGuard`. */
export interface PublicApiContext {
  requestId: string;
  /**
   * Stable, non-secret identifier of the caller: `key:<first 8 chars of the
   * key's SHA-256>` when a key was presented, `ip:<address>` otherwise. Used
   * for rate limiting and logs; never the key itself.
   */
  callerId: string;
  /**
   * The key exactly as presented, or null in open mode. Only `/js` and
   * `/embed` need it, to copy it into the code they generate for the browser.
   * Never log it.
   */
  presentedKey: string | null;
}

export type PublicRequest = Request & {
  requestId?: string;
  apiContext?: PublicApiContext;
};
