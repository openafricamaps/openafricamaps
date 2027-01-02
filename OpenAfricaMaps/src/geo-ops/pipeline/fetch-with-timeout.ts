import { setTimeout as wait } from 'node:timers/promises';
import { fetchCheckingRedirects } from '../../common/utils/safe-fetch.util';

const RETRY_DELAYS_MS = [2_000, 8_000];
/** A server given longer than this sends a large file: it is asked once. */
const LONG_WAIT_MS = 60_000;

/** Tries again after a network cut, an error of the server or its silence. */
export async function fetchWithTimeout(
  url: string,
  ms: number,
): Promise<Response> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      const response = await fetchOnce(url, ms);
      if (response.status < 500) return response;
      await response.body?.cancel();
    } catch (error) {
      const silent = (error as Error).name === 'AbortError';
      if (silent && ms > LONG_WAIT_MS) throw error;
    }
    await wait(delay);
  }
  return fetchOnce(url, ms);
}

async function fetchOnce(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetchCheckingRedirects(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent':
          'OpenAfricaMaps/1.0 (+https://github.com/openafricamaps/openafricamaps)',
      },
    });
  } finally {
    clearTimeout(t);
  }
}
