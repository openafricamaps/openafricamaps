import type { ExpoConfig } from 'expo/config';

const buildTools = process.env.ANDROID_BUILD_TOOLS_VERSION;
const ndk = process.env.ANDROID_NDK_VERSION;
const development = process.env.APP_VARIANT !== 'production';

const config: ExpoConfig = {
  name: 'OAM-Ride',
  slug: 'oam-ride',
  scheme: 'oamride',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: '#15171C',
  ios: {
    bundleIdentifier: 'org.openafricamaps.ride',
    supportsTablet: false,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Pour partir de là où vous êtes, et pour que votre client suive votre arrivée.',
      // Un serveur sur l'ordinateur de développement n'a pas de certificat.
      ...(development ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : {}),
    },
  },
  android: {
    package: 'org.openafricamaps.ride',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#FFC21A' },
    permissions: ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'VIBRATE'],
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    '@maplibre/maplibre-react-native',
    'react-native-blob-util',
    ['expo-location', { locationWhenInUsePermission: 'Pour partir de là où vous êtes.' }],
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 160, backgroundColor: '#15171C' }],
    [
      'expo-build-properties',
      {
        android: {
          // `http` pour le serveur de développement seulement.
          usesCleartextTraffic: development,
          // Les outils déjà installés, au lieu d'en télécharger d'autres.
          ...(buildTools ? { buildToolsVersion: buildTools } : {}),
        },
      },
    ],
    ...(ndk ? [['./plugins/with-ndk', ndk] as [string, string]] : []),
    ...(process.platform === 'win32' ? ['./plugins/with-short-paths'] : []),
  ],
  experiments: { typedRoutes: false },
};

export default config;
