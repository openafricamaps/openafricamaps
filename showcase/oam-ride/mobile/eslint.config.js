const expo = require('eslint-config-expo/flat');
const { defineConfig, globalIgnores } = require('eslint/config');

module.exports = defineConfig([
  expo,
  globalIgnores(['dist/**', '.expo/**', 'android/**', 'ios/**', 'expo-env.d.ts']),
  { rules: { 'react-hooks/exhaustive-deps': 'error' } },
]);
