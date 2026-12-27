import 'server-only';
import { OamApiError, OamClient } from '@openafricamaps/sdk';
import { env } from '@/lib/env';
import { SourceUnavailable } from '@/sources/place-source';

let client: OamClient | undefined;

function oam(): OamClient {
  client ??= new OamClient({
    baseUrl: env().OAM_URL,
    apiKey: env().OAM_API_KEY,
    timeoutMs: 6_000,
    maxRetries: 1,
  });
  return client;
}

/** Après un échec, on n'attend pas le service à chaque requête. */
const PAUSE_MS = 4_000;
let downUntil = 0;

/**
 * Appelle OpenAfricaMaps. Un refus (400, 404) reste un `OamApiError` ; une
 * panne devient `SourceUnavailable`, que les pages savent montrer.
 */
export async function askOam<T>(ask: (client: OamClient) => Promise<T>): Promise<T> {
  if (Date.now() < downUntil) throw new SourceUnavailable('oam', 'pause après un échec');
  try {
    return await ask(oam());
  } catch (error) {
    if (error instanceof OamApiError && error.status >= 400 && error.status < 500 && error.status !== 429) {
      throw error;
    }
    downUntil = Date.now() + PAUSE_MS;
    throw new SourceUnavailable('oam', error);
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof OamApiError && error.status === 404;
}

// ── Réponses gardées en mémoire ─────────────────────────────────────────────

interface Entry {
  value: unknown;
  at: number;
}

const MAX_ENTRIES = 500;
const STALE_MS = 24 * 3600_000;
const entries = new Map<string, Entry>();

/**
 * Rend la réponse gardée si elle est récente, sinon la redemande. Pendant une
 * panne, la dernière réponse connue sert jusqu'à un jour.
 */
export async function remember<T>(key: string, freshMs: number, ask: () => Promise<T>): Promise<T> {
  const known = entries.get(key);
  if (known && Date.now() - known.at < freshMs) return known.value as T;
  try {
    const value = await ask();
    entries.delete(key);
    entries.set(key, { value, at: Date.now() });
    if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
    return value;
  } catch (error) {
    if (error instanceof SourceUnavailable && known && Date.now() - known.at < STALE_MS) {
      return known.value as T;
    }
    throw error;
  }
}
