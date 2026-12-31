import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `scripts/build-marker-icons.mjs` writes the same icons in every SDK. */
const read = (path: string) =>
  readFileSync(join(__dirname, '../../sdks', path), 'utf8');
const ANDROID =
  'kotlin/openafricamaps-android/src/main/kotlin/io/github/openafricamaps/android';

function iconsIn(path: string): Record<string, string> {
  const lines = read(path).matchAll(
    /^\s+["']?(\w+)["']?(?::| to) ["']([\w+/=]{100,})["']/gm,
  );
  return Object.fromEntries([...lines].map(([, name, data]) => [name, data]));
}

const icons = iconsIn('sdk/src/map/icons-data.ts');

it.each([
  'react-native/src/icons-data.ts',
  'flutter/lib/src/icons_data.dart',
  `${ANDROID}/MarkerIcons.kt`,
  'swift/Sources/OpenAfricaMaps/Map/MarkerIcons.swift',
])('has the same marker icons in %s', (path) => {
  expect(Object.keys(icons)).toHaveLength(20);
  expect(iconsIn(path)).toEqual(icons);
});

it.each([
  ['laravel/src/Enums/MarkerIcon.php', /case \w+ = '(\w+)';/g],
  ['flutter/lib/src/marker_icon.dart', /OamIcon\._\('(\w+)'\)/g],
  [`${ANDROID}/OamIcon.kt`, /Ready\("(\w+)"\)/g],
  ['swift/Sources/OpenAfricaMaps/Map/OamIcon.swift', /ready: "(\w+)"/g],
] as const)('names them all in %s', (path, name) => {
  const names = [...read(path).matchAll(name)].map(([, one]) => one);
  expect(names).toEqual(Object.keys(icons));
});
