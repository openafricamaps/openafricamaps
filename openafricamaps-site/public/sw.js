// Keeps the map application available without a connection (see keep-offline.ts).
// One worker for each language: `/carte` in English, `/fr/carte` in French.
const PAGE = new URL(self.registration.scope).pathname;
const CACHE = PAGE === '/carte' ? 'carte' : 'carte-fr';
// A server may answer "Vary: Origin", which would hide the saved scripts.
const FOUND = { ignoreVary: true };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('message', (event) => event.waitUntil(
  save(event.data).finally(() => event.ports[0]?.postMessage('kept')),
));

/** Saves these files and forgets those of the previous version. */
async function save(files) {
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(async (file) => {
    if (file !== PAGE && (await cache.match(file, FOUND))) return;
    const response = await fetch(file);
    if (response.ok) await cache.put(file, response);
  }));
  const wanted = new Set(files.map((file) => new URL(file, location.origin).href));
  await Promise.all((await cache.keys()).filter(({ url }) => !wanted.has(url)).map((key) => cache.delete(key)));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/oam-server')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(PAGE, { ...FOUND, cacheName: CACHE })));
    return;
  }
  event.respondWith(fromCache(request));
});

async function fromCache(request) {
  return (await caches.match(request, { ...FOUND, cacheName: CACHE })) ?? fetch(request);
}
