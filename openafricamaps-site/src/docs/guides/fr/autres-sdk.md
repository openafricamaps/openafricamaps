# React Native, Kotlin, Swift et Laravel

> Les mêmes méthodes, dans le langage de votre projet.

Ces quatre SDK couvrent toute l’API, avec les noms de méthodes du [SDK for JavaScript](/docs/javascript). Aucun n’est encore dans un registre public : installez-les depuis le dossier `sdks` du projet.

| SDK | Pour | Ce qu’il ajoute |
| :--- | :--- | :--- |
| React Native | React Native 0.80 ou plus, 0.84 pour le hors ligne | Carte, champ d’adresse, guidage, cartes hors ligne |
| Kotlin | Android 6 ou plus, et serveurs Java | Carte pour Jetpack Compose, champ d’adresse, guidage, cartes hors ligne |
| Swift | iOS 15.5 ou plus, avec Xcode 26 | Carte pour SwiftUI, champ d’adresse, guidage, cartes hors ligne |
| Laravel | Laravel 12 et 13, PHP 8.2 ou plus | Carte pour Blade, faux service pour vos tests |

**Ce qui est testé.** Les appels à l’API, le guidage et la recherche hors ligne ont des tests automatiques. Les cartes de React Native, Kotlin et Swift n’ont pas encore été essayées sur un téléphone. Le SDK for Laravel n’a pas de guidage en direct : il se fait sur le téléphone.

## React Native

Construisez les deux paquets dans le dossier du projet, puis ajoutez-les à votre application. Avec Expo, utilisez un « development build » : Expo Go n’a pas le moteur de carte.

```bash
pnpm install && pnpm build:sdk && pnpm --dir sdks/react-native build
```

```bash
npm install ../OpenAfricaMaps/sdks/sdk ../OpenAfricaMaps/sdks/react-native
npm install @maplibre/maplibre-react-native
```

```ts
import { OamClient } from '@openafricamaps/react-native';

const oam = new OamClient({ baseUrl: 'https://cartes.exemple.org', apiKey: 'votre-cle-publique' });
const places = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
```

## Kotlin

Installez les bibliothèques sur votre ordinateur, puis ajoutez `mavenLocal()` aux dépôts de votre application.

```bash
cd sdks/kotlin
./gradlew publishToMavenLocal
```

```kotlin
// implementation("io.github.openafricamaps:openafricamaps-android:1.0.0")
val oam = OamClient("https://cartes.exemple.org", apiKey = "votre-cle-publique")
val places = oam.places(category = "pharmacie", near = GeoPoint(12.6392, -8.0028))
```

Sur un serveur, `openafricamaps` suffit.

## Swift

Dans Xcode, choisissez **Add Package Dependencies**, puis **Add Local**, et donnez le dossier `sdks/swift`.

```swift
import OpenAfricaMaps

let oam = OamClient(baseUrl: URL(string: "https://cartes.exemple.org")!, apiKey: "votre-cle-publique")
let places = try await oam.places(category: "pharmacie", near: LatLng(12.6392, -8.0028))
```

`OpenAfricaMapsUI` contient la carte, et `OpenAfricaMapsOffline` les zones hors ligne.

## Laravel

Indiquez le dossier à Composer, dans `composer.json` :

```json
{
  "repositories": [
    {
      "type": "path",
      "url": "../OpenAfricaMaps/sdks/laravel",
      "options": { "versions": { "openafricamaps/laravel": "1.0.0" } }
    }
  ]
}
```

```bash
composer require openafricamaps/laravel:^1.0
```

```php
use OpenAfricaMaps\Laravel\Facades\Oam;

$pharmacies = Oam::places(category: 'pharmacie', near: [12.6392, -8.0028], radiusMeters: 2000);
```

L’adresse et les clés sont dans `.env` : `OAM_URL`, `OAM_API_KEY` pour votre serveur et `OAM_PUBLIC_KEY` pour vos pages. Seule la clé publique arrive dans le navigateur.

Pour afficher ces lieux dans une page :

```blade
<x-oam-map id="pharmacies" :markers="$pharmacies" height="60vh" lang="fr" />
```

```html
<script>
  document.addEventListener('oam-map:created', ({ target, detail: { map } }) => {
    if (target.id === 'pharmacies') map.on('markerclick', (marker) => console.log(marker.id));
  });
</script>
```

La carte est l’`OamMap` du [SDK for JavaScript](/docs/javascript#afficher-la-carte), avec ses méthodes et ses événements. Elle accepte aussi `line`, `lines`, `zones`, `position`, `center`, `zoom` et `theme`. Votre application sert elle-même son script : rien à installer, et aucun site extérieur n’est appelé.

Chaque dossier a un README avec la carte, le guidage et toutes les options.
