module.exports = {
  preset: '@react-native/jest-preset',
  // The first test of a file waits for React Native to be compiled.
  testTimeout: 30_000,
  testMatch: null,
  testRegex: '[/\\\\]test[/\\\\][^/\\\\]+\\.test\\.tsx?$',
  // The source of both packages, so that no build is needed first.
  moduleNameMapper: {
    '^@openafricamaps/sdk$': '<rootDir>/../sdk/src/index.ts',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(\\.pnpm|(jest-)?react-native[a-z-]*|@react-native|@maplibre|@op-engineering)/)',
    'node_modules/\\.pnpm/(?!((jest-)?react-native[a-z-]*|@react-native|@maplibre|@op-engineering))',
  ],
};
