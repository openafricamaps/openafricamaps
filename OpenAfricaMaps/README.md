# OpenAfricaMaps

**Mapping Africa. Empowering developers.**

OpenAfricaMaps is a maps API you host yourself, built on
[OpenStreetMap](https://www.openstreetmap.org). Give it a country code: it
imports the data and serves search, addresses, routes and maps.

[Website](https://openafricamaps.vercel.app) · [Documentation for developers](https://openafricamaps.vercel.app/docs) · [Français plus bas](#en-français)

## Why

Many African streets have no name or number, motorbikes and tricycles are
everywhere, and commercial maps APIs are expensive. OpenAfricaMaps answers with:

- **addresses people recognise**: neighbourhood, nearby landmark and Plus Code;
- **routing for car and motorbike** by default; tricycle, truck, walking and
  cycling as options;
- **search that forgives typos**, in several languages;
- **vector maps, static images and offline packs**, served by your own server;
- **no third-party service at runtime**: once data is imported, nothing leaves
  your server.

All 54 African countries are in the catalogue. Mali is the one tested end to
end so far. This folder is the backend, with its administration pages at
`/admin`. The website, with the map application, is in
[`openafricamaps-site/`](../openafricamaps-site/README.md).

## What it serves

Four families, named the way developers already know them:

| Family | APIs | Endpoints (under `/v1`) |
| :--- | :--- | :--- |
| **Maps** | Map Tiles, Static Maps, Offline Maps | `/maps/styles`, `/maps/tiles/*`, `/maps/static`, `/maps/offline/packs` |
| **Routes** | Directions, Navigation, Distance Matrix, Route Optimization, Isochrone, Roads | `/routes/directions`, `/routes/eta`, `/routes/navigation`, `/routes/matrix`, `/routes/optimize`, `/routes/optimize/fleet`, `/routes/isochrone`, `/routes/nearest`, `/routes/map-matching` |
| **Places** | Places, Geocoding, Address Validation | `/places`, `/places/search`, `/places/autocomplete`, `/places/along-route`, `/places/aggregate`, `/places/geocode`, `/places/plus-codes`, `/places/address-validation` |
| **Regions** | Boundaries, Geofencing, Time Zone | `/regions/countries`, `/regions/areas/{id}`, `/regions/localities`, `/regions/geofence`, `/regions/timezone` |

The former flat addresses (`/directions`, `/geocode`…) still answer.

## Quick start

You need Docker with Compose on a `linux/amd64` host; 8 GB of RAM is
recommended.

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps/OpenAfricaMaps
OAM_VERSION=1.0.0-rc.3 ./scripts/install.sh ml
echo 'OAM_VERSION=1.0.0-rc.3' >> .env    # keeps this version at the next start
```

The script writes random secrets to `.env`, downloads the published Docker
images, starts the services and imports the country. Without `OAM_VERSION`, it
builds the images on your machine, which takes longer: a trial version is never
tagged `latest`. Then:

```bash
API_KEY=$(grep '^OAM_API_KEYS=' .env | cut -d= -f2-)
curl -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3000/v1/places/search?q=pharmacie%20hamdallaye&near=12.6392,-8.0028"
```

The Docker stack runs in production mode: without any key configured, the API
refuses requests. Set `OAM_AUTH_MODE=open` only if you want a public API.

## Documentation

Everything is in the **[wiki](docs/wiki/Home.md)** (in French): installation,
data, API reference, search, routing, maps, operations, SDK and glossary.
To build an application, read the [documentation for developers](https://openafricamaps.vercel.app/docs), in
English and in French.

- SDKs on npm: [JavaScript](sdks/sdk/README.md) and [React Native](sdks/react-native/README.md)
- SDK on Packagist: [Laravel](sdks/laravel/README.md)
- SDK for Swift Package Manager: [Swift](sdks/swift/README.md)
- SDK on pub.dev: [Flutter](sdks/flutter/README.md)
- SDK on Maven Central: [Kotlin](sdks/kotlin/README.md)
- Administrative boundaries of the 54 countries: [the files](https://github.com/openafricamaps/openafricamaps/releases/tag/boundaries),
  [their sources](docs/wiki/Sources-des-limites.md) and [how to use your own](https://openafricamaps.vercel.app/docs/countries-boundaries)
- [Changelog](CHANGELOG.md)
- [Contributing](../CONTRIBUTING.md) and [security policy](../SECURITY.md)

## Licences

Code: [Apache License 2.0](LICENSE). Map data: © OpenStreetMap contributors,
under the [Open Database License](https://opendatacommons.org/licenses/odbl/).
Any application built with OpenAfricaMaps must display this attribution. See
[NOTICE](NOTICE).

Map corrections belong in OpenStreetMap: edit there, and your installation picks
the change up at its next update.

---

## En français

OpenAfricaMaps est une API de cartes que vous installez sur votre propre
serveur, construite sur OpenStreetMap. Donnez-lui un code pays : elle importe
les données, puis sert la recherche, les adresses, les trajets et les cartes.

Elle est pensée pour l'Afrique : adresses par quartier et par repère quand la
rue n'a pas de nom, trajets à moto, cartes utilisables sans réseau. Une fois les
données importées, elle n'appelle aucun service extérieur.

```bash
OAM_VERSION=1.0.0-rc.3 ./scripts/install.sh ml
echo 'OAM_VERSION=1.0.0-rc.3' >> .env
```

Le script télécharge les images Docker publiées ; sans `OAM_VERSION`, il les
construit sur votre machine, ce qui est plus long.

**[Toute la documentation est dans le wiki](docs/wiki/Home.md).** Commencez par
l'accueil : il explique comment le projet marche et pourquoi il est fait ainsi.
Pour construire une application, lisez la [documentation des développeurs](https://openafricamaps.vercel.app/fr/docs).
