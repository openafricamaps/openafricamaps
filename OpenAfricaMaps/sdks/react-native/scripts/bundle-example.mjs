/**
 * Bundles the example with Metro, from the built package as an app would, then
 * compiles it for Hermes: node scripts/bundle-example.mjs [folder]
 */
import { getDefaultConfig, mergeConfig } from '@react-native/metro-config';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Metro from 'metro';

const root = fileURLToPath(new URL('..', import.meta.url));
const example = join(root, 'example');
const require = createRequire(import.meta.url);
const out = process.argv[2]
  ? resolve(process.argv[2])
  : mkdtempSync(join(tmpdir(), 'oam-bundle-'));
mkdirSync(out, { recursive: true });

const config = mergeConfig(getDefaultConfig(example), {
  // Packages of the workspace are links to folders outside the example.
  watchFolders: [resolve(root, '../..')],
  resolver: {
    nodeModulesPaths: [join(root, 'node_modules')],
    extraNodeModules: { '@openafricamaps/react-native': root },
  },
  transformer: {
    babelTransformerPath: require.resolve(
      '@react-native/metro-babel-transformer',
      { paths: [dirname(require.resolve('@react-native/metro-config'))] },
    ),
  },
  reporter: { update() {} },
  maxWorkers: 2,
});

const folders = { win32: 'win64-bin', darwin: 'osx-bin', linux: 'linux64-bin' };
const hermesc = join(
  dirname(
    require.resolve('hermes-compiler/package.json', {
      paths: [dirname(require.resolve('react-native/package.json'))],
    }),
  ),
  'hermesc',
  folders[process.platform],
  process.platform === 'win32' ? 'hermesc.exe' : 'hermesc',
);
if (process.platform !== 'win32') chmodSync(hermesc, 0o755);

const kilobytes = (path) => `${Math.round(statSync(path).size / 1000)} kB`;
for (const platform of ['android', 'ios']) {
  const bundle = join(out, `${platform}.js`);
  await Metro.runBuild(config, {
    entry: 'index.ts',
    platform,
    dev: false,
    minify: false,
    out: bundle,
  });
  const bytecode = join(out, `${platform}.hbc`);
  execFileSync(hermesc, ['-O', '-w', '-emit-binary', '-out', bytecode, bundle]);
  console.log(
    `${platform}: ${kilobytes(bundle)}, ${kilobytes(bytecode)} for Hermes`,
  );
}
