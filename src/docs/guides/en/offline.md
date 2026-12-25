# Work without a network

> A whole city in the phone: the map, the streets, the places.

## What works without a network

| | Without a network |
| :--- | :--- |
| Display the map, light and dark | Yes |
| Search a locality, a street, a place | Yes |
| Find the places around you | Yes |
| Continue a guidance already started | Yes |
| Compute a new route | No |
| Find the address of a point | No |

## Prepare an area

On the server, whoever runs the service chooses a rectangle: west, south, east, north.

```bash
docker compose exec worker oam offline-pack bamako \
  --bbox -8.12,12.52,-7.88,12.72 --name "Grand Bamako" --country ML
```

Greater Bamako takes less than 6 MB: 3.5 MB of map and 2.1 MB of search, with 145 localities, 2,249 streets and 8,338 places.

## In a Flutter app

On Android and iOS. The SDK takes care of the download, the checks and the search.

```dart
import 'package:openafricamaps/offline.dart';
import 'package:path_provider/path_provider.dart';

final maps = OfflineMaps(oam, await getApplicationDocumentsDirectory());

// Once, with a network.
final pack = (await oam.offlinePacks()).data.first;
await maps.download(pack, lang: 'en', onProgress: (done) => print(done));

// Then, without a network.
final area = maps.installed().first;
final streets = area.search('hopital gab', near: position);
final pharmacies = area.nearby(position, category: 'pharmacie');
```

```dart
OamMap(client: oam, center: area.pack.bounds.center, style: area.style())
```

- A broken download resumes where it stopped when you call `download()` again.
- Each file is compared with its fingerprint: a damaged file is never used.
- `area.isOlderThan(pack)` tells whether to download again. The old version serves until the new one is complete.
- The first area also brings the letters of the map, about 3 MB, then shared by all of them.
- Call `area.close()` before `maps.delete(id)`.

This library does not compile for the web: import it only in code the web does not use.

The download and the search are checked with real files. Displaying the downloaded map has not been tried on a real phone yet.

## Keep the search when the network drops

The search field switches to the downloaded area on its own.

```dart
OamSearchField(
  client: oam,
  onSelected: (choice) => print(choice.point),
  fallback: area.suggest,
)
```

## In a web page

The SDK for JavaScript gives the addresses of the two files. The map is in PMTiles format, which MapLibre can read with the `pmtiles` library. The search is an SQLite database.

```ts
const { data } = await oam.offlinePacks();
const map = await fetch(oam.offlinePackDownloadUrl(data[0].id));
const search = await fetch(oam.offlinePackSearchUrl(data[0].id));
```

The demonstration map of this site already does it: open [Offline](/carte#/hors-ligne) (in French).
