# React Native, Kotlin, Swift and Laravel

> The same methods, in the language of your project.

These four SDKs cover the whole API, with the method names of the [SDK for JavaScript](/docs/javascript). None is in a public registry yet: install them from the `sdks` folder of the project.

| SDK | For | What it adds |
| :--- | :--- | :--- |
| React Native | React Native 0.80 or later, 0.84 for offline maps | Map, address field, guidance, offline maps |
| Kotlin | Android 6 or later, and Java servers | Map for Jetpack Compose, address field, guidance, offline maps |
| Swift | iOS 15.5 or later, with Xcode 26 | Map for SwiftUI, address field, guidance, offline maps |
| Laravel | Laravel 12 and 13, PHP 8.2 or later | Map for Blade, a fake service for your tests |

**What is tested.** The API calls, the guidance and the offline search have automatic tests. The maps of React Native, Kotlin and Swift have not been tried on a phone yet. The SDK for Laravel has no live guidance: that happens on the phone.

## React Native

Build the two packages in the project folder, then add them to your app. With Expo, use a development build: Expo Go lacks the map engine.

```bash
pnpm install && pnpm build:sdk && pnpm --dir sdks/react-native build
```

```bash
npm install ../OpenAfricaMaps/sdks/sdk ../OpenAfricaMaps/sdks/react-native
npm install @maplibre/maplibre-react-native
```

```ts
import { OamClient } from '@openafricamaps/react-native';

const oam = new OamClient({ baseUrl: 'https://maps.example.org', apiKey: 'your-public-key' });
const places = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
```

## Kotlin

Put the libraries on your computer, then add `mavenLocal()` to the repositories of your app.

```bash
cd sdks/kotlin
./gradlew publishToMavenLocal
```

```kotlin
// implementation("io.github.openafricamaps:openafricamaps-android:1.0.0")
val oam = OamClient("https://maps.example.org", apiKey = "your-public-key")
val places = oam.places(category = "pharmacie", near = GeoPoint(12.6392, -8.0028))
```

On a server, `openafricamaps` alone is enough.

## Swift

In Xcode, choose **Add Package Dependencies**, then **Add Local**, and give the folder `sdks/swift`.

```swift
import OpenAfricaMaps

let oam = OamClient(baseUrl: URL(string: "https://maps.example.org")!, apiKey: "your-public-key")
let places = try await oam.places(category: "pharmacie", near: LatLng(12.6392, -8.0028))
```

`OpenAfricaMapsUI` holds the map and `OpenAfricaMapsOffline` the offline areas.

## Laravel

Give the folder to Composer, in `composer.json`:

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

The address and the keys are in `.env`: `OAM_URL`, `OAM_API_KEY` for your server and `OAM_PUBLIC_KEY` for your pages. Only the public key reaches the browser.

To display these places on a page:

```blade
<x-oam-map id="pharmacies" :markers="$pharmacies" height="60vh" lang="en" />
```

```html
<script>
  document.addEventListener('oam-map:created', ({ target, detail: { map } }) => {
    if (target.id === 'pharmacies') map.on('markerclick', (marker) => console.log(marker.id));
  });
</script>
```

The map is the `OamMap` of the [SDK for JavaScript](/docs/javascript#display-the-map), with its methods and its events. It also takes `line`, `lines`, `zones`, `position`, `center`, `zoom` and `theme`. Your application serves its script itself: there is nothing to install, and no outside site is called.

Each folder has a README with the map, the guidance and every option.
