import { readdirSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

/** The only paths of the service this application relays. */
const RELAYED = /^\/oam-server\/(v1\/admin\/|metrics$|health(\/|$))/;

/**
 * The administration of the service refuses requests sent by the pages of
 * another site. They go through this server instead, which accepts them from
 * its own pages only. The administration code is still checked by the service.
 */
function relay(target: string): Record<string, ProxyOptions> {
  return {
    '/oam-server': {
      target,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/oam-server/, ''),
      bypass: (req, res) => {
        if (isAllowed(req)) return undefined;
        if (res) {
          res.statusCode = 403;
          res.end();
        }
        return req.url;
      },
      configure: (proxy) => {
        proxy.on('proxyReq', (request) => request.removeHeader('origin'));
      },
    },
  };
}

function isAllowed(req: IncomingMessage): boolean {
  const path = (req.url ?? '').split('?')[0];
  const { origin, host } = req.headers;
  return RELAYED.test(path) && (!origin || URL.parse(origin)?.host === host);
}

/** Writes `sw.js`, which keeps the application itself available offline. */
function serviceWorker(): Plugin {
  return {
    name: 'oam-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [
        '/',
        ...Object.keys(bundle)
          .filter((name) => !name.endsWith('.map') && name !== 'index.html')
          .map((name) => `/${name}`),
        ...readdirSync('public').map((name) => `/${name}`),
      ];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'app-${Date.now()}';
const FILES = ${JSON.stringify(files)};
// A server may answer "Vary: Origin", which would hide the saved scripts.
const FOUND = { ignoreVary: true };
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('app-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/oam-server')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/', FOUND)));
    return;
  }
  event.respondWith(caches.match(event.request, FOUND).then((hit) => hit || fetch(event.request)));
});
`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'OAM_'), ...process.env };
  const target = (env.OAM_URL ?? 'http://localhost:3005').replace(/\/+$/, '');
  return {
    plugins: [react(), serviceWorker()],
    define: { __OAM_URL__: JSON.stringify(target) },
    server: { port: 5180, strictPort: true, proxy: relay(target) },
    preview: { port: 5180, strictPort: true, proxy: relay(target) },
    worker: { format: 'es' as const },
    optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
    build: { target: 'es2023', chunkSizeWarningLimit: 1200 },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
