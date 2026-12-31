import { assertSafeExternalUrl } from './safe-url.util';

const MAX_REDIRECTS = 5;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/**
 * `fetch` that checks each redirect before following it: a data source that
 * was taken over could otherwise send the worker to an address of the private
 * network. The first address is the caller's to check, since an operator may
 * have set a mirror of their own; it may redirect to itself.
 */
export async function fetchCheckingRedirects(
  url: string,
  init: Omit<RequestInit, 'redirect'> = {},
  allowedHostSuffixes?: readonly string[],
): Promise<Response> {
  let current = new URL(url);
  for (let followed = 0; ; followed++) {
    const response = await fetch(current.href, { ...init, redirect: 'manual' });
    const location = response.headers.get('location');
    if (!REDIRECTS.has(response.status) || !location) return response;

    await response.body?.cancel();
    if (followed === MAX_REDIRECTS) {
      throw new Error(`Too many redirects from "${new URL(url).origin}".`);
    }
    const next = new URL(location, current);
    if (!isSameServer(current, next)) {
      assertSafeExternalUrl(next.href, allowedHostSuffixes);
    }
    current = next;
  }
}

/** Same host, without giving up HTTPS. */
function isSameServer(from: URL, to: URL): boolean {
  return (
    from.hostname === to.hostname &&
    (to.protocol === 'https:' || to.protocol === from.protocol)
  );
}
