/** Loads what was built as an application on a server does, without a browser. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);

for (const load of [(id) => import(id), async (id) => require(id)]) {
  const sdk = await load('@openafricamaps/sdk');
  assert.equal(typeof sdk.OamClient, 'function');
  assert.equal(sdk.OamMap, undefined);

  const { OamMap } = await load('@openafricamaps/sdk/map');
  const client = new sdk.OamClient({ baseUrl: 'https://maps.example.org' });
  assert.throws(
    () => new OamMap('#map', { client, center: [12.6392, -8.0028] }),
    /needs a browser/,
  );
}
assert.match(
  require.resolve('@openafricamaps/sdk/map/worker'),
  /maplibre-gl-worker\.mjs$/,
);

// The main entry never leads to the engine, even through another file.
for (const format of ['esm', 'cjs']) {
  const folder = new URL(`dist/${format}/`, root);
  for (const file of readdirSync(folder)) {
    if (!/\.(js|d\.ts)$/.test(file)) continue;
    const text = readFileSync(new URL(file, folder), 'utf8');
    assert.doesNotMatch(text, /['"](\.\/map(\/[^'"]*)?|maplibre-gl)['"]/, file);
  }
  const engine = readFileSync(new URL('map/engine.js', folder), 'utf8');
  assert.match(engine, /MapLibre GL JS\s+\* @license/);
}
assert.match(
  readFileSync(new URL('dist/THIRD_PARTY_LICENSES.txt', root), 'utf8'),
  /MapLibre contributors/,
);
console.log(
  'dist: import and require work on a server; MapLibre stays in /map.',
);
