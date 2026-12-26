/**
 * Puts MapLibre GL JS inside `dist/`, behind `OamMap`: its code, its style sheet
 * and its worker, so that an application installs and configures nothing else.
 *
 * MapLibre 6 ships ES modules only, and leaves the address of its worker to each
 * bundler. Here the CommonJS version is written from the same code, and the
 * worker travels as text, which no bundler can lose.
 */
import {
  copyFileSync,
  existsSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const require = createRequire(import.meta.url);
const maplibre = realpathSync(
  dirname(require.resolve('maplibre-gl/package.json')),
);
const read = (name) =>
  readFileSync(join(maplibre, 'dist', name), 'utf8').replace(
    /\n?\/\/# sourceMappingURL=.*\s*$/,
    '\n',
  );

/** Splits a module without imports into its code and what it exports. */
function openModule(source) {
  const parts = /^([\s\S]*?)export\{([^{}]*)\};?\s*$/.exec(source);
  if (!parts || /(?:^|[;}\n])(?:import[\s{"'*]|export[\s{*])/.test(parts[1])) {
    throw new Error('MapLibre is not laid out as expected: check this script.');
  }
  const names = new Map(
    parts[2].split(',').map((pair) => {
      const [inside, outside = inside] = pair.trim().split(/\s+as\s+/);
      return [outside, inside];
    }),
  );
  return { code: parts[1], names };
}

const { code: original, names } = openModule(read('maplibre-gl.mjs'));
// Only looks for the worker, whose address `OamMap` always gives. CommonJS has
// no `import.meta`.
const code = original.replaceAll('import.meta.url', 'document.baseURI');
if (code.includes('import.meta')) {
  throw new Error('MapLibre uses import.meta in a new way: check this script.');
}
const worker = read('maplibre-gl-worker.mjs');
const texts = { css: read('maplibre-gl.css'), workerSource: worker };
const engine = ['Map', 'setWorkerUrl'].map((name) => {
  if (!names.has(name)) throw new Error(`MapLibre no longer exports ${name}.`);
  return [name, names.get(name)];
});

writeFileSync(
  join(dist, 'esm/map/engine.js'),
  [
    code,
    ...Object.entries(texts).map(
      ([name, text]) => `export const ${name}=${JSON.stringify(text)};`,
    ),
    `export{${engine.map(([name, inside]) => `${inside} as ${name}`).join(',')}};\n`,
  ].join('\n'),
);
writeFileSync(
  join(dist, 'cjs/map/engine.js'),
  [
    '"use strict";',
    code,
    ...Object.entries(texts).map(
      ([name, text]) => `exports.${name}=${JSON.stringify(text)};`,
    ),
    ...engine.map(([name, inside]) => `exports.${name}=${inside};`),
    '',
  ].join('\n'),
);
// For pages that refuse a worker made from a text.
writeFileSync(join(dist, 'maplibre-gl-worker.mjs'), worker);
rmSync(join(dist, 'cjs/map/engine.d.ts'));

// ── Licences ────────────────────────────────────────────────────────────────

/** MapLibre and the packages its files contain. */
function packagesFrom(folder, found = new Map()) {
  const {
    name,
    version,
    license,
    dependencies = {},
  } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  if (found.has(name)) return found;
  found.set(name, { version, license, folder });
  const near = createRequire(join(folder, 'package.json'));
  for (const dependency of Object.keys(dependencies)) {
    if (dependency.startsWith('@types/')) continue;
    const place = near.resolve
      .paths(dependency)
      .map((path) => join(path, dependency))
      .find((path) => existsSync(join(path, 'package.json')));
    if (!place) throw new Error(`${dependency} is not installed.`);
    packagesFrom(realpathSync(place), found);
  }
  return found;
}

const notices = [...packagesFrom(maplibre)].map(
  ([name, { version, license, folder }]) => {
    const file = ['LICENSE.txt', 'LICENSE', 'LICENSE.md', 'license', 'LICENCE']
      .map((one) => join(folder, one))
      .find(existsSync);
    const text = file
      ? readFileSync(file, 'utf8').trim()
      : `Licence: ${license} (the package has no licence file).`;
    return `${'='.repeat(78)}\n${name} ${version} (${license})\n${'='.repeat(78)}\n\n${text}\n`;
  },
);
writeFileSync(
  join(dist, 'THIRD_PARTY_LICENSES.txt'),
  `The map of this package contains MapLibre GL JS and the libraries it is made of.\n\n${notices.join('\n')}`,
);
