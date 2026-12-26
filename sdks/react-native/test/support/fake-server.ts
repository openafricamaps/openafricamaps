import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { OfflinePack } from '@openafricamaps/sdk';
import { DatabaseSync } from './fake-native';

export const sha256 = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');

type Answer = (request: IncomingMessage, response: ServerResponse) => void;

/** The offline part of an OpenAfricaMaps server, with a pack of 200 kB. */
export async function fakeServer() {
  const map = Buffer.from(Array.from({ length: 200_000 }, (_, i) => i % 251));
  const search = searchDatabase();
  const seen: { path: string; range?: string; key?: string }[] = [];
  const server = {
    url: '',
    seen,
    map,
    /** Replaces the answer for the map file. */
    answerMap: null as Answer | null,
    pack: (createdAt = '2026-01-01T00:00:00.000Z'): OfflinePack => ({
      id: 'bamako',
      name: 'Bamako',
      bbox: [-8.12, 12.52, -7.88, 12.72],
      maxzoom: 14,
      sizeBytes: map.length,
      sha256: sha256(map),
      createdAt,
      fileName: 'bamako.pmtiles',
      downloadUrl: '/v1/maps/offline-packs/bamako/download',
      search: {
        fileName: 'bamako.sqlite',
        sizeBytes: search.length,
        sha256: sha256(search),
        schemaVersion: 1,
        counts: { localities: 0, streets: 2, places: 3 },
      },
    }),
    /** What is asked is sent, from the byte asked. */
    sendFile(request: IncomingMessage, response: ServerResponse, body: Buffer) {
      const etag = `"${sha256(body)}"`;
      const { range, 'if-range': known } = request.headers;
      const from = Number(/^bytes=(\d+)-/.exec(range ?? '')?.[1] ?? 0);
      if (from === 0 || (known && known !== etag)) {
        response.writeHead(200, { etag }).end(body);
        return;
      }
      response
        .writeHead(206, {
          etag,
          'content-range': `bytes ${from}-${body.length - 1}/${body.length}`,
        })
        .end(body.subarray(from));
    },
    close: () =>
      new Promise<void>((resolve) => {
        http.close(() => resolve());
        http.closeAllConnections();
      }),
  };

  const http = createServer((request, response) => {
    const path = decodeURIComponent(request.url ?? '');
    const { range, authorization: key } = request.headers;
    seen.push({ path, range, key });
    if (path.endsWith('/download')) {
      if (server.answerMap) server.answerMap(request, response);
      else server.sendFile(request, response, map);
    } else if (path.endsWith('/search')) {
      server.sendFile(request, response, search);
    } else if (path.includes('/fonts/')) {
      const known = path.endsWith('/0-255.pbf');
      response.writeHead(known ? 200 : 404).end(known ? 'letters' : 'no');
    } else if (path.includes('/sprites/')) {
      response.end('sprite');
    } else if (path.includes('/v1/maps/styles/')) {
      response.end(JSON.stringify(style(server.url)));
    } else {
      response.writeHead(500).end();
    }
  });
  await new Promise<void>((resolve) => {
    http.listen(0, '127.0.0.1', resolve);
  });
  server.url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return server;
}

const style = (url: string) => ({
  version: 8,
  glyphs: `${url}/static/maps/fonts/{fontstack}/{range}.pbf`,
  sprite: `${url}/static/maps/sprites/protomaps/light`,
  sources: {
    basemap: {
      type: 'vector',
      tiles: [`${url}/v1/maps/tiles/basemap/{z}/{x}/{y}.pbf?key=secret`],
      maxzoom: 15,
    },
    oam: {
      type: 'vector',
      tiles: [`${url}/v1/maps/tiles/admin/{z}/{x}/{y}.pbf?key=secret`],
    },
  },
  layers: [
    { id: 'background', type: 'background' },
    {
      id: 'roads',
      type: 'symbol',
      source: 'basemap',
      layout: {
        'text-font': [
          'case',
          true,
          ['literal', ['Noto Sans Medium']],
          ['literal', ['Noto Sans Regular']],
        ],
      },
    },
    { id: 'admin-area', type: 'line', source: 'oam' },
  ],
});

/** The tables written by `oam offline-pack`, with a few entries. */
function searchDatabase(): Buffer {
  const folder = mkdtempSync(join(tmpdir(), 'oam-search-'));
  const path = join(folder, 'source.sqlite');
  const database = new DatabaseSync(path);
  database.exec(`
CREATE TABLE entries (
  id INTEGER PRIMARY KEY, kind TEXT, importance INTEGER, source_id TEXT,
  name TEXT, aliases TEXT, search_extra TEXT, category TEXT, osm_tag TEXT,
  area TEXT, country TEXT, address TEXT, phone TEXT, opening_hours TEXT,
  lat REAL, lng REAL);
CREATE VIRTUAL TABLE entries_fts USING fts5(name, aliases, search_extra,
  content='entries', content_rowid='id', tokenize="unicode61 remove_diacritics 2");
CREATE VIRTUAL TABLE entries_rtree USING rtree(id, min_lng, max_lng, min_lat, max_lat);
PRAGMA user_version = 1;`);
  const add = database.prepare(
    `INSERT INTO entries (kind, importance, source_id, name, category, area, country, lat, lng)
     VALUES (?, 1, ?, ?, ?, 'Commune III', 'ML', ?, -8.0028)`,
  );
  for (const entry of [
    ['place', 'n1', 'Hôpital Gabriel Touré', 'hopital', 12.65],
    ['place', 'near', 'Pharmacie A', 'pharmacie', 12.6402],
    ['place', 'far', 'Pharmacie B', 'pharmacie', 12.6502],
    ['street', 'w1', 'Rue 14', 'residential', 12.64],
    ['street', 'w2', 'Rue 14', 'residential', 12.641],
  ]) {
    add.run(...entry);
  }
  database.exec(`
INSERT INTO entries_fts(entries_fts) VALUES('rebuild');
INSERT INTO entries_rtree SELECT id, lng, lng, lat, lat FROM entries;`);
  database.close();
  const bytes = readFileSync(path);
  rmSync(folder, { recursive: true });
  return bytes;
}
