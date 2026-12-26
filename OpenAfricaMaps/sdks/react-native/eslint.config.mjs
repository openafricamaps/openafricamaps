// @ts-check
import reactHooks from 'eslint-plugin-react-hooks';
import root from '../../eslint.config.mjs';

export default [
  { ignores: ['dist/**', '*.config.*', 'scripts/**'] },
  ...root,
  reactHooks.configs.flat['recommended-latest'],
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
];
