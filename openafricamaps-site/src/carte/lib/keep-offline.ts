import { PAGE } from './i18n';

let kept: Promise<void> = Promise.resolve();

/**
 * Keeps the application itself for later use without a connection: every
 * screen is loaded once, then the service worker saves what was loaded.
 */
export function keepOffline(screens: Array<() => Promise<unknown>>): void {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  // Without it the application still works, but only with a connection.
  kept = save(screens).catch(() => undefined);
}

/**
 * Resolves once the application can be opened without a connection. A browser
 * that refuses to keep it never answers: ten seconds are enough to know.
 */
export const applicationKept = (): Promise<void> => Promise.race([kept, new Promise<void>((resolve) => setTimeout(resolve, 10_000))]);

async function save(screens: Array<() => Promise<unknown>>): Promise<void> {
  await navigator.serviceWorker.register('/sw.js', { scope: PAGE });
  const { active } = await navigator.serviceWorker.ready;
  await Promise.all(screens.map((load) => load()));
  await import('./offline-search');
  const { default: startSqlite } = await import('@sqlite.org/sqlite-wasm');
  await startSqlite();
  const files = performance
    .getEntriesByType('resource')
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === location.origin && !url.pathname.startsWith('/oam-server') && !url.search.includes('_rsc'))
    .map((url) => url.pathname + url.search);
  const { port1, port2 } = new MessageChannel();
  await new Promise((resolve) => {
    port1.onmessage = resolve;
    active?.postMessage([...new Set([PAGE, ...files])], [port2]);
  });
}
