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
   * The key exactly as presented, or null in open mode. Never log it, and
   * never write it in an answer: see `addressKey`.
   */
  presentedKey: string | null;
  /**
   * The key to write in the addresses given to the client. Null for a secret
   * key sent in a header: addresses end up in logs, where it must not go.
   */
  addressKey: string | null;
}

export type PublicRequest = Request & {
  requestId?: string;
  apiContext?: PublicApiContext;
};
