import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  ...next,
  ...typescript,
  // Copiés tels quels depuis shadcn/ui.
  globalIgnores(['.next/**', 'next-env.d.ts', 'src/components/ui/**']),
]);
