import { useSyncExternalStore } from 'react';

const BASE = '/admin';
const CHANGED = 'oam:route';

/** `/admin/settings/limits` gives `settings/limits`. */
const current = () => location.pathname.slice(BASE.length).replace(/^\/+|\/+$/g, '');

export const hrefOf = (path: string) => `${BASE}/${path}`;

export function go(path: string): void {
  if (path === current()) return;
  history.pushState(null, '', hrefOf(path));
  dispatchEvent(new Event(CHANGED));
  scrollTo(0, 0);
}

/** The parts of the address, such as `['settings', 'limits']`. */
export function useRoute(): string[] {
  const path = useSyncExternalStore((listener) => {
    addEventListener('popstate', listener);
    addEventListener(CHANGED, listener);
    return () => {
      removeEventListener('popstate', listener);
      removeEventListener(CHANGED, listener);
    };
  }, current);
  return path.split('/');
}

/** Follows a link without loading the page again; new tabs still work. */
export function follow(event: React.MouseEvent, path: string): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  go(path);
}
