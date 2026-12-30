import { useMemo, useSyncExternalStore } from 'react';
import { PAGE } from './i18n';

/**
 * Each screen has its page in `src/app`, but going from one to another asks
 * nothing to the server: the map stays in place, and it works without a
 * connection. Next.js follows the address changed by `history`.
 *
 * Positions come after a "#", because browsers never send that part to the
 * server: "/carte/explorer/point#12.63,-8.00", "/carte/trajet#par=…".
 */
export interface PageRoute {
  /** "/carte/explorer/lieu/n12" gives ["explorer", "lieu", "n12"]. */
  parts: string[];
  /** What comes after the "#". */
  detail: string;
}

/** The full address of a screen: "/trajet" gives "/carte/trajet", or "/fr/carte/trajet". */
export const addressOf = (path: string): string => `${PAGE}${path}`;
export const pointPath = (latitude: number | string, longitude: number | string): string => `/explorer/point#${latitude},${longitude}`;

/** Addresses shared before each screen had its page: "#/trajet?par=…" gives "/trajet#par=…". Null for any other. */
export function fromOldAddress(hash: string): string | null {
  if (!hash.startsWith('#/')) return null;
  return hash.slice(1).replace(/^\/explorer\/point\//, '/explorer/point#').replace(/^\/trajet\?/, '/trajet#');
}

const listeners = new Set<() => void>();
const read = (): string => fromOldAddress(window.location.hash) ?? window.location.pathname.slice(PAGE.length) + window.location.hash;
const tell = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  window.addEventListener('hashchange', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
    window.removeEventListener('hashchange', listener);
  };
}

/** A shared address may be cut or changed on the way: it is then read as it is. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function useRoute(): PageRoute {
  const address = useSyncExternalStore(subscribe, read);
  return useMemo(() => {
    const [path, detail = ''] = address.split(/#(.*)/s);
    return { parts: path.split('/').filter(Boolean).map(decode), detail: decode(detail) };
  }, [address]);
}

export function go(path: string, { replace = false } = {}): void {
  if (path === read()) return;
  window.history[replace ? 'replaceState' : 'pushState'](null, '', addressOf(path));
  tell();
}

/** Writes the new address in place of an old one, when the page opens and when one is typed later. */
export function followOldAddresses(): () => void {
  const follow = () => {
    const path = fromOldAddress(window.location.hash);
    if (path) window.history.replaceState(null, '', addressOf(path));
  };
  follow();
  window.addEventListener('hashchange', follow);
  return () => window.removeEventListener('hashchange', follow);
}
