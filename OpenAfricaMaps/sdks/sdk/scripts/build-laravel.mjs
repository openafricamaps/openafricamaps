/**
 * Writes the script of `<x-oam-map>` in the Laravel SDK: one file, with the
 * JavaScript SDK and the map engine inside. It is kept in git, since Composer
 * installs packages from there. Run `pnpm build:sdk` first.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const target = path('../../laravel/resources/dist');

mkdirSync(target, { recursive: true });
const { metafile } = await build({
  absWorkingDir: path('../..'),
  entryPoints: ['laravel/resources/js/oam-map.ts'],
  outfile: `${target}/oam-map.js`,
  bundle: true,
  minify: true,
  format: 'esm',
  // What MapLibre itself asks for.
  target: 'es2022',
  charset: 'utf8',
  legalComments: 'inline',
  metafile: true,
  banner: {
    js: '/*! OpenAfricaMaps, Apache-2.0. Contains MapLibre GL JS: see THIRD_PARTY_LICENSES.txt */',
  },
  plugins: [
    {
      name: 'built-engine',
      setup: ({ onResolve }) =>
        onResolve({ filter: /^\.\/engine$/ }, () => ({
          path: path('../dist/esm/map/engine.js'),
        })),
    },
  ],
});
copyFileSync(
  path('../dist/THIRD_PARTY_LICENSES.txt'),
  `${target}/THIRD_PARTY_LICENSES.txt`,
);
const [{ bytes }] = Object.values(metafile.outputs);
console.log(
  `sdks/laravel/resources/dist/oam-map.js: ${Math.round(bytes / 1000)} kB`,
);
