import { useSyncExternalStore } from 'react';

export interface PageRoute {
  /** "/explorer/lieu/n12" gives ["explorer", "lieu", "n12"]. */
  parts: string[];
  query: URLSearchParams;
}

const read = () => window.location.hash.slice(1) || '/explorer';

export function useRoute(): PageRoute {
  const hash = useSyncExternalStore((listener) => {
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, read);
  const [path, query] = hash.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(query) };
}

export function go(path: string): void {
  window.location.hash = path;
}
