const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * `@openafricamaps/react-native` n'a qu'une porte d'entrée, qui charge aussi la
 * carte native. Sur le web, celle-ci n'existe pas : on la remplace par un module
 * vide, et `RideMap.web.tsx` dessine la carte avec le SDK JavaScript. Les hooks
 * (`useOamSuggestions`, `useNavigation`, `RouteDrive`) marchent alors partout.
 */
const NATIVE_ONLY = new Set([
  '@maplibre/maplibre-react-native',
  'react-native-blob-util',
  '@op-engineering/op-sqlite',
]);

config.resolver.resolveRequest = (context, name, platform) =>
  platform === 'web' && NATIVE_ONLY.has(name)
    ? { type: 'empty' }
    : context.resolveRequest(context, name, platform);

module.exports = config;
