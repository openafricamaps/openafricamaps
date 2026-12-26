/**
 * Writes `dist/`: ES modules for Metro, CommonJS for Jest, and the types. Build
 * the JavaScript SDK first (`pnpm build:sdk`), whose types are read here.
 */
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const run = (...options) =>
  execFileSync(
    process.execPath,
    [tsc, '-p', 'tsconfig.build.json', ...options],
    { cwd: root, stdio: 'inherit' },
  );

rmSync(new URL('../dist', import.meta.url), { recursive: true, force: true });
run('--outDir', 'dist/esm', '--declaration', '--declarationDir', 'dist/types');
// Already checked by the first run.
run(
  ...['--outDir', 'dist/cjs', '--noCheck'],
  ...['--module', 'commonjs', '--moduleResolution', 'node10'],
);
