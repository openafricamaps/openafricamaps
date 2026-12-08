export async function fetchWithTimeout(
  url: string,
  ms: number,
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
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
