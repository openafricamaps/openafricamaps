# Get started

> From nothing to your first map, in three steps.

## What you need

- **The address of the service.** OpenAfricaMaps runs on your own server. On your computer, it is `http://localhost:3000`, or the port you chose. In these pages, the example is `https://maps.example.org`.
- **An access key.** Whoever runs the server creates it in the [administration](/docs/admin). In development, with no key configured, the service is open.

No service yet? One command installs a country, prepares the map, the search and the routes, then checks that everything answers. You need Docker and 8 GB of memory.

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps/OpenAfricaMaps
OAM_VERSION=1.0.0-rc.3 ./scripts/install.sh ml
echo 'OAM_VERSION=1.0.0-rc.3' >> .env
```

`OAM_VERSION` downloads the Docker images that are ready to use. Without it, the script builds them on your machine, which takes longer. The last line keeps the same version at the next starts. On Windows, run these commands in Git Bash.

## First request

```bash
curl -H "Authorization: Bearer $OAM_KEY" \
  "https://maps.example.org/v1/places/geocode?q=Badalabougou&country=ml"
```

The answer always contains `data` (the result), `meta` (the extras), `attribution` (the sources to credit) and `requestId` (to give when you report a problem).

## With JavaScript

The SDK works in a browser and with Node.js 18 or later.

```bash
npm install @openafricamaps/sdk
```

```ts
import { OamClient } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://maps.example.org/v1',
  apiKey: 'your-public-key',
});

const { data } = await oam.geocode({ q: 'Badalabougou', country: 'ml' });
```

## With Flutter

Add the SDK, then run `flutter pub get`:

```yaml
# pubspec.yaml
dependencies:
  openafricamaps: ^1.0.0-rc.3
```

```dart
import 'package:openafricamaps/openafricamaps.dart';

final oam = OamClient(
  baseUrl: 'https://maps.example.org',
  apiKey: 'your-public-key',
);

final found = await oam.geocode('Badalabougou', country: 'ml');
```

## Write a position

| Where | Form |
| :--- | :--- |
| In an address | `latitude,longitude`: `12.6392,-8.0028` |
| In a JSON body and in an answer | `{ "latitude": 12.6392, "longitude": -8.0028 }` |
| In a GeoJSON shape | `[longitude, latitude]`, as its standard requires |
| A rectangle | `west,south,east,north` |

This is the most common mistake: if your points land in the ocean, the two numbers are swapped.

## Know what the service offers

Each installation can turn features off and choose its travel modes. Ask when your app starts, and hide what does not exist.

```ts
const { data } = await oam.capabilities();
if (data.features.isochrone) console.log('Travel time areas are available.');
```

## What next

- [Keys, errors and limits](/docs/keys-errors-limits): to read before you go live.
- [Manage your service](/docs/admin): countries, keys and settings, for whoever runs the server.
- [Countries and boundaries](/docs/countries-boundaries): add a country, or use your own boundaries.
- [Put it online](/docs/production): domain name, HTTPS, backup and updates.
- [The SDKs](/docs/sdks): the map, the search field and the guidance, in JavaScript, React Native, Flutter, Kotlin, Swift and Laravel.
- [Move from Google Maps or Mapbox](/docs/migrate): keep almost all of your code.
