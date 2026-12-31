# Les SDK d’OpenAfricaMaps

> Six bibliothèques écrivent les appels à votre place, avec les mêmes méthodes sous les mêmes noms. Choisissez la vôtre au-dessus.

## Choisir

| SDK | Pour | Installer |
| :--- | :--- | :--- |
| [JavaScript](/docs/javascript) | Pages web, et Node.js 18 ou plus | `npm install @openafricamaps/sdk` |
| [React Native](/docs/react-native) | Android et iOS | `npm install @openafricamaps/react-native` |
| [Flutter](/docs/flutter) | Android, iOS, web, ordinateur | [Depuis pub.dev](/docs/flutter#installer) |
| [Kotlin](/docs/kotlin) | Android 6 ou plus, serveurs Java | [Depuis GitHub](/docs/kotlin#installer) |
| [Swift](/docs/swift) | iOS 15.5 ou plus, macOS, Linux | [Avec Swift Package Manager](/docs/swift#installer) |
| [Laravel](/docs/laravel) | Laravel 12 et 13, PHP 8.2 ou plus | `composer require "openafricamaps/laravel:^1.0@rc"` |

La version actuelle est une version d’essai : `1.0.0-rc.2`. Les SDK for JavaScript et for React Native sont sur npm, celui for Flutter est sur pub.dev, celui for Laravel est sur Packagist, et celui for Swift a son propre dépôt. Celui for Kotlin n’est pas encore sur Maven Central : sa page dit comment l’installer depuis GitHub.

## Ce que chacun contient

| | JavaScript | React Native | Flutter | Kotlin | Swift | Laravel |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Toute l’API | Oui | Oui | Oui | Oui | Oui | Oui |
| Carte | Oui | Oui | Oui | Android | iOS | Dans Blade |
| Champ de recherche, liste de lieux | Oui | Oui | Oui | Android | iOS | Non |
| Guidage | Oui | Oui | Oui | Oui | Oui | Non |
| Cartes hors ligne | Fichiers seulement | Oui | Android, iOS | Android | Oui | Non |
| Adaptateurs Google Maps et Mapbox | Oui | Oui | Oui | Oui | Oui | Oui |

**Ce qui est testé.** Les appels à l’API, le guidage et la recherche hors ligne ont des tests automatiques. Les cartes de React Native, Kotlin et Swift n’ont pas encore été essayées sur un vrai téléphone.

## Les méthodes

| Famille | Méthodes |
| :--- | :--- |
| Maps | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Routes | `directions`, `eta`, `navigation`, `matrix`, `optimize`, `optimizeFleet`, `isochrone`, `mapMatching`, `nearest` |
| Places | `places`, `place`, `categories`, `search`, `autocomplete`, `placesAlongRoute`, `aggregatePlaces`, `geocode`, `geocodeBatch`, `reverse`, `reverseBatch`, `encodePlusCode`, `decodePlusCode`, `validateAddress` |
| Regions | `countries`, `country`, `areas`, `area`, `localities`, `locality`, `geofence`, `timeZone` |
| Service | `capabilities`, `health`, `legalUrl` |

Chaque méthode a son exemple pour les six SDK dans la page de son API, comme [Directions](/docs/directions).

## Pareil partout

- Une position s’écrit latitude, puis longitude.
- Chaque réponse contient `data`, `meta`, `attribution` et `requestId`.
- Une demande s’arrête après 15 secondes. Les réponses 429 et 503 sont retentées deux fois.
- La clé d’une application ou d’une page peut être lue par tout le monde : utilisez une [clé publique](/docs/cles-erreurs-limites).
