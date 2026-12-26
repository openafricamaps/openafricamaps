# Démarrer

> De rien à votre première carte, en trois étapes.

## Ce qu’il vous faut

- **L’adresse du service.** OpenAfricaMaps tourne sur votre propre serveur. Sur votre ordinateur, c’est `http://localhost:3005` ou le port que vous avez choisi. Dans ces pages, l’exemple est `https://cartes.exemple.org`.
- **Une clé d’accès.** Celui qui gère le serveur la crée dans l’administration. En développement, sans aucune clé configurée, le service est ouvert.

Pas encore de service ? Dans le dossier du projet, une commande installe un pays, prépare la carte, la recherche et les trajets, puis vérifie que tout répond. Prévoyez Docker et 8 Go de mémoire.

```bash
./scripts/install.sh ml
```

## Première demande

```bash
curl -H "Authorization: Bearer $OAM_KEY" \
  "https://cartes.exemple.org/v1/places/geocode?q=Badalabougou&country=ml"
```

La réponse contient toujours `data` (le résultat), `meta` (les compléments), `attribution` (les sources à citer) et `requestId` (à donner si vous signalez un problème).

## Avec JavaScript

Le SDK marche dans un navigateur et avec Node.js 18 ou plus. Il n’est pas encore sur npm : construisez-le dans `sdks/sdk` avec `pnpm build:sdk`, puis installez le dossier.

```bash
pnpm add ../OpenAfricaMaps/sdks/sdk
```

```ts
import { OamClient } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://cartes.exemple.org/v1',
  apiKey: 'votre-cle-publique',
});

const { data } = await oam.geocode({ q: 'Badalabougou', country: 'ml' });
```

## Avec Flutter

Le SDK n’est pas encore sur pub.dev : indiquez son dossier dans `pubspec.yaml`.

```yaml
dependencies:
  openafricamaps:
    path: ../OpenAfricaMaps/sdks/flutter
```

```dart
import 'package:openafricamaps/openafricamaps.dart';

final oam = OamClient(
  baseUrl: 'https://cartes.exemple.org',
  apiKey: 'votre-cle-publique',
);

final found = await oam.geocode('Badalabougou', country: 'ml');
```

## Écrire une position

| Où | Forme |
| :--- | :--- |
| Dans une adresse | `latitude,longitude` : `12.6392,-8.0028` |
| Dans un corps JSON et une réponse | `{ "latitude": 12.6392, "longitude": -8.0028 }` |
| Dans une forme GeoJSON | `[longitude, latitude]`, comme sa norme l’impose |
| Un rectangle | `ouest,sud,est,nord` |

C’est l’erreur la plus fréquente : si vos points tombent dans l’océan, les deux nombres sont inversés.

## Savoir ce que le service propose

Chaque installation peut éteindre des fonctions et choisir ses modes de trajet. Demandez-le au démarrage, et cachez ce qui n’existe pas.

```ts
const { data } = await oam.capabilities();
if (data.features.isochrone) console.log('Les zones de temps de trajet sont disponibles.');
```

## Et ensuite

- [Clés, erreurs et limites](/docs/cles-erreurs-limites) : à lire avant de mettre en ligne.
- [SDK for JavaScript](/docs/javascript) ou [SDK for Flutter](/docs/flutter) : la carte, le champ de recherche, le guidage.
- [React Native, Kotlin, Swift et Laravel](/docs/autres-sdk) : les mêmes méthodes, dans le langage de votre projet.
- [Venir de Google Maps ou de Mapbox](/docs/migrer) : garder presque tout votre code.
