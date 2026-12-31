# The OpenAfricaMaps SDKs

> Six libraries write the calls for you, with the same methods under the same names. Pick yours above.

## Choose

| SDK | For | Install |
| :--- | :--- | :--- |
| [JavaScript](/docs/javascript) | Web pages, and Node.js 18 or later | `npm install @openafricamaps/sdk` |
| [React Native](/docs/react-native) | Android and iOS | `npm install @openafricamaps/react-native` |
| [Flutter](/docs/flutter) | Android, iOS, web, desktop | [From pub.dev](/docs/flutter#install) |
| [Kotlin](/docs/kotlin) | Android 6 or later, Java servers | [From Maven Central](/docs/kotlin#install) |
| [Swift](/docs/swift) | iOS 15.5 or later, macOS, Linux | [With Swift Package Manager](/docs/swift#install) |
| [Laravel](/docs/laravel) | Laravel 12 and 13, PHP 8.2 or later | `composer require "openafricamaps/laravel:^1.0@rc"` |

The current version is a trial: `1.0.0-rc.3`. The SDKs for JavaScript and React Native are on npm, the one for Flutter is on pub.dev, the one for Kotlin is on Maven Central, the one for Laravel is on Packagist, and the one for Swift has its own repository.

## What each one holds

| | JavaScript | React Native | Flutter | Kotlin | Swift | Laravel |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| The whole API | Yes | Yes | Yes | Yes | Yes | Yes |
| Map | Yes | Yes | Yes | Android | iOS | In Blade |
| Search field, list of places | Yes | Yes | Yes | Android | iOS | No |
| Guidance | Yes | Yes | Yes | Yes | Yes | No |
| Offline maps | Files only | Yes | Android, iOS | Android | Yes | No |
| Google Maps and Mapbox adapters | Yes | Yes | Yes | Yes | Yes | Yes |

**What is tested.** The API calls, the guidance and the offline search have automatic tests. The map of React Native was seen on an Android phone, never on an iPhone. Those of Kotlin and Swift have not been tried on a real phone yet.

## The methods

| Family | Methods |
| :--- | :--- |
| Maps | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Routes | `directions`, `eta`, `navigation`, `matrix`, `optimize`, `optimizeFleet`, `isochrone`, `mapMatching`, `nearest` |
| Places | `places`, `place`, `categories`, `search`, `autocomplete`, `placesAlongRoute`, `aggregatePlaces`, `geocode`, `geocodeBatch`, `reverse`, `reverseBatch`, `encodePlusCode`, `decodePlusCode`, `validateAddress` |
| Regions | `countries`, `country`, `areas`, `area`, `localities`, `locality`, `geofence`, `timeZone` |
| Service | `capabilities`, `health`, `legalUrl` |

Each method has its example for the six SDKs in the page of its API, such as [Directions](/docs/directions).

## The same everywhere

- A position is written latitude, then longitude.
- Each answer holds `data`, `meta`, `attribution` and `requestId`.
- A request stops after 15 seconds. The answers 429 and 503 are tried again twice.
- The key of an app or of a page can be read by anyone: use a [public key](/docs/keys-errors-limits).
