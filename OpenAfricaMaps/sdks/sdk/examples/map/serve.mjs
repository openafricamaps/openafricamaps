// Page d'exemple et faux service, sans dépendance : node serve.mjs [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const dist = resolve(here, '../../dist/esm');
const fonts = resolve(here, '../../../../assets/maps/fonts');
const port = Number(process.argv[2] ?? process.env.PORT ?? 8086);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.pbf': 'application/x-protobuf',
};

if (!existsSync(join(dist, 'map/index.js'))) {
  console.error('SDK non compilé : lancez `pnpm build:sdk` depuis la racine.');
  process.exit(1);
}

function send(res, root, path) {
  const file = resolve(root, path);
  const type = TYPES[extname(file)];
  if (
    !type ||
    !file.startsWith(root + sep) ||
    !existsSync(file) ||
    !statSync(file).isFile()
  ) {
    res.writeHead(404).end('Introuvable');
    return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname.startsWith('/sdk/')) send(res, dist, pathname.slice(5));
  else send(res, here, pathname === '/' ? 'index.html' : pathname.slice(1));
}).listen(port, '127.0.0.1', () => {
  console.log(`Exemple : http://localhost:${port}`);
});

// ── Faux service ────────────────────────────────────────────────────────────
// Sur un autre port, donc une autre origine, comme un vrai service. Il refuse
// une demande sans clé et ne contient que quelques rues inventées.

const COLORS = {
  light: { land: '#ecebe8', road: '#ffffff', water: '#7ad7e6', ink: '#241c19' },
  dark: { land: '#1f1a18', road: '#40352f', water: '#16404a', ink: '#ede6e4' },
};
const line = (coordinates) => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates },
});
const streets = Array.from({ length: 21 }, (_, i) => i / 100 - 0.1).flatMap(
  (step) => [
    line([
      [-8.1, 12.64 + step],
      [-7.9, 12.64 + step],
    ]),
    line([
      [-8 + step, 12.54],
      [-8 + step, 12.74],
    ]),
  ],
);

function style(theme, lang, origin) {
  const { land, road, water, ink } = COLORS[theme];
  return {
    version: 8,
    glyphs: `${origin}/static/maps/fonts/{fontstack}/{range}.pbf`,
    sources: {
      streets: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: streets },
      },
      river: {
        type: 'geojson',
        data: line([
          [-8.12, 12.6],
          [-8.02, 12.625],
          [-7.96, 12.62],
          [-7.88, 12.64],
        ]),
      },
      town: {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {
            name: lang === 'en' ? 'Bamako (sample)' : 'Bamako (exemple)',
          },
          geometry: { type: 'Point', coordinates: [-8.012, 12.655] },
        },
      },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': land } },
      {
        id: 'river',
        type: 'line',
        source: 'river',
        paint: { 'line-color': water, 'line-width': 24 },
      },
      {
        id: 'streets',
        type: 'line',
        source: 'streets',
        paint: { 'line-color': road, 'line-width': 3 },
      },
      {
        id: 'town',
        type: 'symbol',
        source: 'town',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Medium'],
          'text-size': 18,
        },
        paint: {
          'text-color': ink,
          'text-halo-color': land,
          'text-halo-width': 1.5,
        },
      },
    ],
  };
}

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  if (pathname.startsWith('/static/maps/fonts/')) {
    send(res, fonts, decodeURIComponent(pathname.slice(19)));
    return;
  }
  if (pathname === '/legal') {
    res.writeHead(200, { 'Content-Type': TYPES['.html'] });
    res.end(
      '<!doctype html><title>Mentions</title><h1>Licences (exemple)</h1>',
    );
    return;
  }
  const theme = /^\/v1\/maps\/styles\/(light|dark)$/.exec(pathname)?.[1];
  if (!theme) {
    res.writeHead(404).end('Introuvable');
    return;
  }
  if (!/^Bearer .+/.test(req.headers.authorization ?? '')) {
    res.writeHead(401).end('Clé absente');
    return;
  }
  const origin = `http://${req.headers.host}`;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(style(theme, searchParams.get('lang'), origin)));
}).listen(port + 1, '127.0.0.1', () => {
  console.log(`Faux service : http://localhost:${port + 1}`);
});
