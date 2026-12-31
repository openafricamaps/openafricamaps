import { fetchCheckingRedirects } from '../../common/utils/safe-fetch.util';

/** `allowedHostSuffixes` limits where a redirect may lead. */
export async function fetchWithTimeout(
  url: string,
  ms: number,
  allowedHostSuffixes?: readonly string[],
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetchCheckingRedirects(
      url,
      {
        signal: ctrl.signal,
        headers: {
          'User-Agent':
            'OpenAfricaMaps/1.0 (+https://github.com/openafricamaps/openafricamaps)',
        },
      },
      allowedHostSuffixes,
    );
  } finally {
    clearTimeout(t);
  }
}
