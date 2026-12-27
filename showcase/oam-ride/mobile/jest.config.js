// Les adresses que l'application lit à la construction ; aucun test n'y va.
process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
process.env.EXPO_PUBLIC_OAM_URL = 'http://oam.test/v1';

module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/test/**/*.test.ts?(x)'],
  setupFiles: ['<rootDir>/test/setup.ts'],
  // Le premier écran d'un fichier charge tous les modules : plus de 5 s sur une machine occupée.
  testTimeout: 20_000,
  // pnpm range les paquets sous node_modules/.pnpm/<paquet>/node_modules/.
  transformIgnorePatterns: [
    'node_modules/(?!(?:\\.pnpm/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@maplibre/.*|@openafricamaps/.*|iconsax-react-native))',
  ],
};
