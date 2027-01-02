# Countries and boundaries

> Add a country, keep it up to date, and choose where its boundaries come from.

## Install a country

In the folder of the service, `OpenAfricaMaps/`, two commands are enough. Here for Senegal (`sn`):

```bash
docker compose exec worker oam add sn
docker compose exec worker oam import sn --wait
```

The import downloads the country from OpenStreetMap and its administrative boundaries, then computes the routes and the map again. The 54 countries of Africa are in the catalog. The screen **Countries** of the [administration](/docs/admin) does the same thing with buttons.

The routes and the map are computed for all your visible countries at once. The more there are, the more memory it takes: about 17 times the size of their OpenStreetMap files.

## The useful commands

Each one starts with `docker compose exec worker`.

| Command | What it does |
| :--- | :--- |
| `oam doctor` | Checks the database, the tools, the disk and the network |
| `oam countries` | Lists the 54 countries, and the ones you have |
| `oam update` | Imports again the countries whose data has changed |
| `oam schedule sn weekly` | Chooses how often: `manual`, `daily`, `weekly` or `monthly` |
| `oam boundaries sn --wait` | Imports the boundaries again, and nothing else |
| `oam disable sn`, `oam enable sn` | Hides a country, or shows it again. Its data is kept |
| `oam remove sn --yes` | Deletes a country and all its data |
| `oam status`, `oam jobs` | Shows the countries, and the work in progress |

## Where the boundaries come from

We prepare one file per country, with its regions, its districts or its municipalities, and the name each country gives them. The import downloads it by itself: you have nothing to look for.

- **The files:** the 54 are [on GitHub](https://github.com/openafricamaps/openafricamaps/releases/tag/boundaries), and anyone can download them. For Mali: [ml.geojson.gz](https://github.com/openafricamaps/openafricamaps/releases/download/boundaries/ml.geojson.gz). They are in GeoJSON, compressed with gzip.
- **The sources:** mostly OCHA and the national services, otherwise OpenStreetMap, the FAO and the World Bank. The [full list](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/Sources-des-limites.md) gives the source, the date and the license of each country.

When we publish a newer file, `oam boundaries` takes it. The routes, the map and your places do not change.

Some countries are not complete yet, because no open and recent source was found:

| Country | What is there |
| :--- | :--- |
| Chad | The 23 provinces, without the departments |
| Morocco | 10 regions out of 12 |
| Cabo Verde, Egypt, São Tomé and Príncipe | One level only |
| Equatorial Guinea | 15 districts out of 19 |

## Use your own file

Is your file more recent or more detailed than ours? Put it in the `data/` folder of the service, then:

```bash
docker compose exec worker oam boundaries ml regions.geojson --wait
```

With one file per level, give them from the largest to the smallest. Each area finds by itself the one that contains it:

```bash
docker compose exec worker oam boundaries ml regions.geojson cercles.geojson communes.geojson --wait
```

The file must be in **GeoJSON**, in longitude and latitude (WGS 84), with areas and not points. An Excel or CSV file does not work: it has no outlines. Only the name is required:

```json
{
  "type": "FeatureCollection",
  "openafricamaps": { "attribution": "Name of your source, 2026" },
  "features": [
    {
      "type": "Feature",
      "properties": { "name": "Kayes" },
      "geometry": { "type": "Polygon", "coordinates": [[[-11.4, 14.4], [-9.5, 14.4], [-9.5, 13.1], [-11.4, 14.4]]] }
    }
  ]
}
```

| Field of `properties` | Role |
| :--- | :--- |
| `name` or `nom` | The name. Required |
| `level` | 1 for the largest areas, then 2, 3 and 4. Without it, the place of the file in the command |
| `code` | The code of the area. Keep the same one from one version to the next: its identifier in the API then stays the same |
| `parent` | The code of the area that contains it. Without it, the position decides |
| `localType` | Its kind, when it is not the one of its level, such as `District` for Bamako |
| `names` | Its names in other languages: `{"bm": "Kayi"}` |

The fields of the files of OCHA and of geoBoundaries are recognized too.

- If something is wrong, the command says what, and the areas already there stay.
- Your file is used again at each import of the country. To go back to ours: `oam boundaries ml --reset`.

## Credit the sources

The page `/legal` of your service already shows the source of the boundaries of each country you installed. For your own file, it shows the text you wrote in `attribution`.

If you use our files elsewhere, in a report or on a printed map, copy this sentence:

```text
Administrative boundaries: OCHA (COD-AB) and the national services, CC BY-IGO; © OpenStreetMap contributors, ODbL; FAO (GAUL 2024) and World Bank, CC BY 4.0. Outlines simplified by OpenAfricaMaps.
```

## The neighborhoods

They are not in these files: they come from OpenStreetMap. Many are only a point there, so the service estimates their outline, and says so with `boundaryIsApproximate`.

To read the areas and the neighborhoods from your application, see the [Boundaries API](/docs/boundaries). To know which area contains a point, see [Geofencing](/docs/geofencing).
