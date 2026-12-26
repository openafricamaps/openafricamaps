import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules: { 'react/no-unescaped-entities': 'off' } }, // The texts are full of apostrophes.
  {
    // The map application was written without the React compiler; its pictures are made in the browser.
    files: ['src/carte/**'],
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/static-components': 'off',
      'react-hooks/exhaustive-deps': 'off',
      '@next/next/no-img-element': 'off',
    },
  },
  // Keyframery components: copied as they are, updated from their registry.
  globalIgnores(['src/components/keyframery/**', '.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);
