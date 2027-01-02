# Changelog

All notable changes to OpenAfricaMaps are documented in this file.
This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0-rc.3] - 2027-01-02

### Added
- Administration pages, served by the API at `/admin`: overview, service status, settings, features, countries, jobs, own places, access keys and a map of the data, in English and in French. They ask for `OAM_ADMIN_TOKEN`; `OAM_ADMIN_UI=false` closes them. They replace the administration of the website.
- Values that were fixed in the code are now settings, in `.env` or at `/admin`, without a restart: the largest size of each request (`OAM_MAX_*`), the rush hours (`OAM_RUSH_*`), the default language and search radius, and the operator shown on `/legal`. The defaults are the former values. See `docs/wiki/Installation.md`.
- **A map of what the database holds**, at `/admin`: places, localities and areas of every country, hidden or unfinished ones included, filtered by country, name, category, source, missing information, kind or level. Its addresses are `GET /v1/admin/geo/map/summary`, `map/tiles/{layer}/{z}/{x}/{y}`, `map/style/{theme}` and `map/basemap/{z}/{x}/{y}`. Only the installed countries are drawn, without what surrounds them.
- **A job that failed can be resumed**, with one button at `/admin` or the same command again. A download goes on where it was cut, and the localities and streets already imported are kept while the OpenStreetMap extract is the same.
- **Your own administrative areas**: `oam boundaries ml regions.geojson` replaces ours with a GeoJSON file, or one file by level. Only the names are required, and a file that is not usable is refused with the reason. `oam boundaries ml` alone takes our latest file, and `--reset` goes back to it. See `docs/wiki/Donnees.md`.
- **The name of each administrative level**, in the 54 countries: `levelLabels` and `localType`, which were always empty, say "Région" and "Cercle" in Mali, "Wilaya" and "Commune" in Algeria.
- `/legal` names the source of the boundaries of each installed country.
- **Icons on the markers of `OamMap`**, in the six SDKs: `icon` takes one of 20 ready-made icons, such as `shop` or `motorcycle`, drawn inside the dot, or your own picture in place of the dot.
- `GET /v1/capabilities` gives the sizes allowed (`limits`).
- `GET /v1/admin/console/categories` and `GET /v1/admin/console/metrics`; `GET /v1/admin/console/settings` also gives the values allowed for each setting.
- The six SDKs are published, and install with the usual tool of each language: [JavaScript](https://www.npmjs.com/package/@openafricamaps/sdk) and [React Native](https://www.npmjs.com/package/@openafricamaps/react-native) on npm, [Flutter](https://pub.dev/packages/openafricamaps) on pub.dev, [Kotlin](https://central.sonatype.com/namespace/io.github.openafricamaps) on Maven Central, [Laravel](https://packagist.org/packages/openafricamaps/laravel) on Packagist, and [Swift](https://github.com/openafricamaps/openafricamaps-swift) with Swift Package Manager.

- The [website](https://openafricamaps.vercel.app) is online, with the [documentation for developers](https://openafricamaps.vercel.app/docs). Its map needs a running service, and none is online yet.

### Changed
- **The administrative areas come from one file by country, prepared by the project**, instead of three sites asked in turn during the import. They include the countries whose file was too large (Burundi, DR Congo) and the latest reforms: the 69 wilayas of Algeria, the 15 departments of the Congo. Countries whose source did not clearly allow a commercial use now come from OpenStreetMap, FAO or the World Bank: see `docs/wiki/Sources-des-limites.md`. Cabo Verde, Chad and Egypt have one level only, as no free and up-to-date source was found for the others. Countries already imported keep their areas until `oam boundaries <code>`. `OAM_BOUNDARIES_BASE_URL` takes the files from a copy.
- An import of the boundaries removes the areas that no longer exist, updates the outline of the country, and keeps the identifier of the others. In the nine countries that change source, the identifiers of the areas may change too.
- The `attribution` of the API answers has a third entry, for the boundaries of the Congo and of Togo.
- The rush hours (`OAM_TRAFFIC_PROFILE`) also count for `/v1/routes/matrix`, `/v1/routes/isochrone`, `/v1/routes/optimize` and `/v1/routes/optimize/fleet`, which ignored them. The first three take `departure_time`, now when omitted (`departureTime` in the SDKs). For several drivers, each leg counts at the time it starts. Nothing changes while the rush hours are off.
- The calculation of the routes warns in its log when the memory may run short, and a tool that the system stopped says so instead of `exit null`.
- The map follows `OAM_BASEMAP_PROVIDER`: a change at `/admin` starts the build of a map that does not exist yet, and one map of each provider is kept, to go from one to the other at once. Before, the former map stayed until the next build. The tile addresses of a style now carry the version of the map (`v`), so that no cache mixes two maps.
- An import only loads what it reads from OpenStreetMap: for Burkina Faso, 389 MB of temporary tables instead of 1,956, and 14 seconds instead of 85, for the same result.
- A failed import removes its temporary tables, and a failed calculation of the routes or of the map removes its unfinished version. The free disk space is checked before a download.
- A release waits for an approval on GitHub before anything is published, and only an administrator can push a `v*` tag.
- `docker-compose.prod.yml` refuses to start without `POSTGRES_PASSWORD`, as it did without `REDIS_PASSWORD`. For a database that already uses the default password, see `docs/wiki/Installation.md`.
- `POST /v1/places/along-route` counts as 5 requests, like the other searches in a zone. A route is limited to 15,000 km, and its points must be on Earth.
- The Redis of Docker Compose keeps to `REDIS_MAXMEMORY`, 256 MB by default.
- A tag publishes everything by itself, the SDKs for Kotlin and Flutter included.
- On npm, `latest` is the newest trial until 1.0.0 is published.
- The map of the SDK for React Native was seen on an Android phone, in the sample app OAM-Ride.

### Removed
- The speeds measured by a fleet: `POST /v1/admin/geo/routing/traffic-speeds`, `oam traffic` and the `REFRESH_TRAFFIC` job. A speed sent once applied at any hour, while traffic changes all day. Use the rush hours (`OAM_TRAFFIC_PROFILE`, `OAM_RUSH_*`) and `OAM_ETA_FACTOR`. Past jobs stay in the list, `data/traffic` is no longer read and can be deleted, and speeds already applied go away at the next `oam routing`.

### Fixed
- **An import slowed down with each country added**: PostgreSQL did not know yet the rows of the new country, and read all its localities, or all its areas, for each place. The import now refreshes these statistics as it goes; finding the region and the locality of five places of South Africa takes 3 ms instead of 195.
- **The search for a type near a point slowed down with each country added**: `hotel` or `école` compared the distance of every one on the continent. The places within 50 km are read first, and the others only when there are fewer than 60, for the same result.
- **A country could be downloaded again for nothing**, and an automatic update started without new data: one of the six servers of Geofabrik dates the same file two minutes later. A file is now newer from one hour on, and a download goes on from another server instead of starting again. The places are read from the file already used for the towns and the streets, without asking the network again in the middle of an import.
- **The download of a large country could fail on a poor connection**: four cuts were enough, even when each attempt moved forward. Only six attempts in a row without receiving anything now stop it.
- **The search by name slowed down with each country added**: PostgreSQL read every place instead of the index. Docker Compose now sets `random_page_cost=1.1`, the value for SSDs; with 23 countries, the query for "hotel" goes from 695 to 108 ms. Do the same on a PostgreSQL of your own.
- **A search in one country read the matching places and streets of the whole continent**: `banque` in Morocco goes from 15,301 pages read to 2,238, and `marche central` in Cameroon from 19,008 to 2,065.
- Finding the country of a point compared it with the whole boundary of every country, 523,000 points for Seychelles. The box of the country is now checked first: 50 ms instead of 1,412 for 17 results.
- A search for a type alone with a position (`hotel` near Bamako) returned four hotels nearby, then others 400 to 900 km away because they are called exactly "Hotel". The nearest now come first. In the same way, `grande mosquee` put a street of that name 1,000 km away before the mosque of that name nearby.
- **On Windows, an import could stop on `Read failed: Cannot allocate memory`** with gigabytes free: the folder shared with Docker refuses a read for a moment when the memory is fragmented. The tool is now run again, up to three times.
- **New routes were never served when they took more than 20 seconds to load**: the engine refused them, kept the former ones and tried again without end, while the job was marked as done. Seven countries take one minute. It now waits as long as they are loading.
- **A trip where there are no routes answered `0 km, 1 minute`**: from Luanda to Huambo with the routes of Mali, both ends were moved onto the same far road. A point more than 50 km from every road now answers `422 NO_ROUTE_FOUND`, for `directions`, `matrix`, `optimize` and the centre of `isochrone`.
- **Routes keep the side of the road of each country.** Kenya next to a country that drives on the right was calculated as if it drove on the right too. Run `oam routing` to apply it.
- **Redis refused every write one hour after the start of Docker Compose**: it ran as root without the right to write in its folder, and its first save failed. The cache then stayed empty and the limits per key were no longer counted. It now runs as its own user. Run `docker compose up -d` to apply it.
- `avoid=tolls,unpaved` and `avoid=tolls,highways` answered `503 ROUTING_ENGINE_UNAVAILABLE`: the profiles now declare these mixes, and `ferries,unpaved` on foot and by bicycle. Run `oam routing` to apply it. A mix OSRM cannot avoid answers `400`.
- `scripts/install.sh` keeps in the `.env` it creates the ports given before the command (`API_PORT`, `POSTGRES_PORT`…), and shows the right address at the end.
- **A cut or a slow answer of the official site replaced the regions of a country by less detailed ones**, without a word: 17 instead of 140 for Djibouti. The areas already there now stay until their file is received, and the job says why it failed.
- Where two levels use the same codes (Djibouti, Nigeria), the areas of one could be taken for those of the other.
- Importing only the boundaries of a country could leave its localities and places without a region, when the areas came from another source or had changed. They are now linked again in the same transaction.
- Without a position, places with the same name came in any order: `São Tomé` gave two hamlets of Cabo Verde before the capital. The largest now comes first.
- `GET /v1/maps/static` answered `500` over a dense town centre, such as Bamako at zoom 14 in 800 × 500.
- A client that left before its part of `basemap.pmtiles` or of an offline pack was sent left the file open, and an internal error in the log.
- Each `oam` command ended with a false warning, `Redis unavailable (connection closed)`.
- With `OAM_TOOLS=docker`, imports failed on a computer that did not have the exact image of each tool, after downloading the country. The missing images are now downloaded, or built for osmium, before anything else.
- A job cut by a restart could hold the whole queue: it is now marked as failed within five minutes, and at once when the service stops cleanly.

### Security
- A style asked with a secret key in the `Authorization` header no longer writes that key in the addresses of its tiles, which end up in logs. Send the same header for the tiles, or use a public key. Nothing changes for a public key, nor for a key sent as `?key=`, as the SDKs do.
- A visitor can no longer lock the administrators out by using up the limit of `/v1/admin`: a request with the right token has its own counter.
- The areas and localities of a country that is hidden, or not imported yet, are no longer given by `/v1/regions/countries/{iso2}/areas`, `/v1/regions/areas/{id}`, `/v1/regions/localities` and `/v1/regions/geofence`.
- The downloads of boundaries and OpenStreetMap data check each redirect, and never follow one to the private network.
- An error of the API is no longer kept by browsers and CDNs: Caddy marked every answer about tiles, static maps and offline packs `public` for an hour, 401 and 429 included. The API now sets `Cache-Control` alone: `no-store` on errors, `private` on answers obtained with a key. A CDN that kept such answers has to check the key itself, see `docs/wiki/Installation.md`.
- `ws` 8.23.4, which fixes two denial-of-service flaws (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr). It comes with other libraries: the code of the service opens no WebSocket.
- `js-yaml` 3.15.3 and 4.3.3, `glob` 15.0.20 and `minimatch` 11.0.31, used only by the development tools.
- `GET /v1/maps/tiles/basemap.pmtiles` closes the file when the client leaves before the end. Each cut download used to keep it open, which could end up blocking the service.

## [1.0.0-rc.2] - 2026-12-30

### Added
- **A tour can pick up before it delivers**: `before` on `/v1/routes/optimize`, in the six SDKs. `[[1, 2]]` passes by waypoint 1 before waypoint 2; the fastest order that respects it is given. Without it nothing changes: a delivery could come before its pickup. The answer to an impossible order is a 400 that says why.
- **One locality by its id**: `GET /v1/regions/localities/{id}`, `locality(id)` in the six SDKs. With `geometry`, its outline comes along, or `null` when none is known; the list leaves such localities out.
- **`OamMap` in the JavaScript SDK** (`@openafricamaps/sdk/map`): a map in a few lines, with markers, lines, zones, position, camera, themes, languages and events, under the names of the other SDKs. MapLibre is included, with its styles and worker: nothing else to install or configure. The main entry of the SDK does not load it. `createMapLibreOptions` and `createOamAttributionControl` keep working; the latter also takes `lang`.
- **New credits on the maps of the six SDKs**: on a phone, the OpenAfricaMaps icon and an "i"; on the web, the icon and "© OpenStreetMap". Nothing goes away after a few seconds. A press opens a window that names OpenStreetMap and the other sources, with their licences, in French or in English, also without a network. Breaking: `OamCredits` has no `compact` nor `offline` any more, and takes `lang`; the `onAdd()` of `createOamAttributionControl` takes no argument.
- **OpenAfricaMaps SDK for React Native** (`sdks/react-native`): a map, navigation and search hooks and components, and offline maps with resumable downloads, on top of the JavaScript SDK. Not tried on a phone yet.
- **OpenAfricaMaps SDK for Kotlin** (`sdks/kotlin`): the whole API, turn-by-turn navigation and Google Maps and Mapbox adapters for Android and servers, plus a map, a search field, a list of places and offline maps for Jetpack Compose (Android 6 and later). The map has not been tried on a device yet.
- **OpenAfricaMaps SDK for Swift** (`sdks/swift`): the whole API, turn-by-turn navigation, Google Maps and Mapbox adapters, offline packs, and a SwiftUI map, search field and list of places for iOS 15.5 and later. Tested on Linux and macOS, and compiled for iOS. The map has not been tried on an iPhone yet.
- **OpenAfricaMaps SDK for Laravel** (`sdks/laravel`): the whole API with typed answers, a Blade map drawn by the `OamMap` of the JavaScript SDK (markers, lines, zones, position, events) and served by the application itself, without a CDN, a fake for tests, and Google Maps and Mapbox adapters, for Laravel 12 and 13.
- **OpenAfricaMaps SDK for Flutter**: offline map and search, a search field, a list of places, Google Maps and Mapbox adapters, and every new service.
- **Address Validation API**: `GET /v1/places/address-validation` reads a written address piece by piece, landmarks included ("behind the big mosque"), corrects spellings and says whether to trust it (`CONFIRMED`, `TO_CONFIRM`, `NOT_FOUND`).
- **Geofencing API**: `POST /v1/regions/geofence` tells which zones contain each point (administrative area, polygon or circle), and how far the nearest one is. Nothing is stored.
- **Time Zone API**: `GET /v1/regions/timezone` gives the time zone and local time of a place.
- `POST /v1/routes/optimize/fleet` shares stops between several drivers, within capacities, working hours and the hours of each stop, and says why a stop could not be served.
- `GET /v1/places/plus-codes` turns a position into a Plus Code and back.
- Flutter SDK in `sdks/flutter`: every endpoint, the `NavigationSession` engine and an `OamMap` widget for Android, iOS and the web. Its navigation is tested against drives recorded from the TypeScript engine.
- `GET` and `PATCH /v1/admin/console/settings`: nine settings (basemap provider, update schedule and window, travel modes, duration factor, rate limit…) change without a restart and win over `.env`; ten features can be switched off. A feature that is off answers 403 `FEATURE_DISABLED`. The choices live in the new `settings` table: run the migration before using it. Until then, only `.env` applies.
- `GET /v1/capabilities` lists the travel `modes` in use and the `adminAreas` feature, and reports switched-off features as `false`. SDK: `Capabilities.modes`.
- `GET /v1/places?source=custom` lists only the places added by the operator (`osm` and `overture` also work). SDK: `places({ source })`.
- SDK: `area()` and `health()`, the missing filters of `search()`, `autocomplete()`, `places()`, `areas()` and `localities()`, real types for every answer, and `docs` on `OamApiError`. Tests fail when the SDK and the API drift apart.
- `GET /v1/geocode/reverse` returns `humanAddress`, a spoken-style address in 5 languages (`language`), and the landmark's `direction`. The landmark is now the best-known place nearby rather than the nearest one, using the new generated column `places.prominenceScore`.
- `GET /v1/navigation` names a landmark on turns without a street name ("turn right after Pharmacie X") and reads `departure_time`.
- `POST /v1/places/aggregate`: counts places by category inside a polygon or a radius. SDK: `aggregatePlaces()`.
- `REFRESH_TRAFFIC` job (`oam traffic`, or `refresh: true` on `routing/traffic-speeds`): applies segment speeds to the routing data in service without a rebuild. Sending no segments removes them.
- `/v1/map-matching` returns `segments`, one per continuous stretch of the track.
- Offline packs ship a SQLite search database (`<id>.search.sqlite`): localities with aliases, streets and places, with an FTS5 name index and an R-Tree. `GET /v1/offline/packs/:id/search` serves it with ETag and Range; the pack list exposes `search` and `searchUrl`. SDK: `offlinePackSearchUrl()`.
- SDK: `NavigationSession`, a dependency-free real-time navigation engine: route tracking, dynamic ETA, voice announcements, off-route detection, automatic rerouting with cooldown, and intermediate waypoints. `examples/navigation-simulator` shows it on a GPS courier in Bamako (not shipped in the npm package).
- Routing responses carry `meta.modeFallback` (`requested`, `used`, `message`) when no motorcycle, tricycle or truck engine answered and the result was computed for a car. Until now this happened silently. SDK: `ModeFallback` type on `meta`.
- SDK: `navigation()` accepts `destinationName`, and manoeuvre types cover every field the API returns.

### Changed
- `GET /v1/regions/localities?q=` gives exact names first, then those that begin with the text, contain it or look like it. The order was alphabetical: "Badalabougou" came 43rd in Mali. Without `q` it still is.
- The SDKs moved from `packages/` to `sdks/`. An application that takes the Flutter SDK from Git must change its `path` to `sdks/flutter`.
- The JavaScript SDK also runs where `URL` and `AbortSignal.timeout` are missing or partial, as on some versions of React Native. Its public API is unchanged.
- The API is grouped in four families, **Maps**, **Routes**, **Places** and **Regions**, and each service has a product name (Places API, Directions API, Geocoding API…). Addresses follow: `/v1/directions` is now `/v1/routes/directions`, `/v1/geocode` is `/v1/places/geocode`, `/v1/search` is `/v1/places/search`, `/v1/countries` is `/v1/regions/countries`, `/v1/tiles` is `/v1/maps/tiles`, `/v1/offline` is `/v1/maps/offline`. **The former addresses keep working**, with a `Link` header that gives the new one. `GET /v1` lists the `families`. Both SDKs use the new addresses, so they need this version of the service.
- Dependencies: NestJS 11.2.14, `@nestjs/throttler` 6.8, `ioredis` 6.2, `helmet` 9, `dotenv` 18, `sharp` 0.35.6, `terser` 5.51 (security fix), Jest 30.5, ESLint 10 and the GitHub actions. With this throttler, `THROTTLE_LIMIT=0` blocks every request it covers. Dependabot now groups minor updates, one request per week and per family.
- `.env.example` holds the 12 settings you normally change instead of 52; an existing `.env` keeps working. All settings and their defaults are in `docs/wiki/Installation.md`, which a test now compares with the code. `OAM_DOMAIN` and `OAM_TLS_EMAIL` are set in `.env`.
- Outside Docker, `OAM_BASEMAP_PROVIDER` defaults to `protomaps` and `OAM_UPDATE_WINDOW` to `02:00-05:00`, as they already did with Docker. The code used `oam` and any time when they were not set.
- Internal: routing, address search and place import no longer go through interfaces meant for other engines; there is one engine for each. API responses are unchanged.
- Adding tricycle, truck, walking or cycling now takes two settings instead of three: `OAM_PROFILES` and `--profile full`. `docker-compose.yml` sets the engine addresses itself and no longer reads `OSRM_TRICYCLE_URL`, `OSRM_TRUCK_URL`, `OSRM_FOOT_URL` and `OSRM_BIKE_URL` from `.env`. The API only calls the engines listed in `OAM_PROFILES`; when the variable is unset outside Docker, it calls every address given.
- Fleet speeds are stored in `data/traffic/traffic-overrides.csv` instead of `data/osrm/`. Move the file if you had placed one by hand.
- `docker-compose.prod.yml` lets `.env` override `TRUST_PROXY` (default 1; 2 behind a CDN) and `LOG_FORMAT` (default `json`).
- SDK, breaking: answer types now match what the API sends. Geocoding results have `type` (not `kind`) and may have `location: null`; batch entries are `{ index, ok, results | result | error }`; `meta` and `attribution` are always present.
- Documentation rewritten as one short wiki in `docs/wiki/` (10 pages, in French). It replaces the 16 former chapters, `docs/errors.md`, `docs/deployment-cdn.md` and `docs/migration-from-google-mapbox.md`. The `docs` link of API errors now points to `docs/wiki/API.md`.
- `oam offline-pack` publishes every file at the end: a failed build leaves the previous pack untouched. Offline downloads honour `If-Range`, so a resumed download never mixes two builds.
- `GET /v1/places?q=` sorts by name relevance instead of id. A cursor issued by an earlier version for a text search is refused (`INVALID_CURSOR`).
- `/v1/places` lists are cached for 60 s and cleared after every import or custom place write; searches use new trigram indexes.
- Address search no longer reads every place of a type ("école hamdallaye") nor the whole table on three words or more: about twice the throughput on `/v1/search`, with the same results. Ties are now returned in a fixed order.

### Removed
- The `brand/` folder (logos, icons, guidelines), moved with its history to `openafricamaps/brand`. Nothing in the code used it.
- **Breaking:** the `datasets` list of `POST /v1/admin/geo/countries/{id}/import`, now refused with a 400, and the `groups` of `GET /v1/admin/geo/datasets`. There are two choices left: the whole country (`/import`) or its boundaries only (`/boundaries`). Jobs no longer have a `datasets` field; `params.boundariesOnly` tells the two apart. The migration converts existing jobs.
- **Breaking:** `OAM_PUBLIC_KEYS`, `OAM_KEY_ALLOWED_ORIGINS`, `OAM_API_KEYS_FILE` and the options after a key in `OAM_API_KEYS` (`|scopes=…`). Keys now come from `OAM_API_KEYS` (secret, full access) or the admin API (everything else). The API refuses to start, and says why, while an old setting is still filled. See "Remplacer les anciens réglages de clés" in `docs/wiki/Exploitation.md`.
- Database: the `buildings` table, the `parentLocalityId` column of `localities` and the job types `UPDATE_BOUNDARIES`, `REBUILD_SEARCH_INDEX` and `VALIDATE_DATA`, none of which was used. The migration stops without changing anything if one of them holds data. Update the API and the worker together.

### Fixed
- **JavaScript SDK: `OamClient` works in a browser.** Every call failed there with "Illegal invocation", with the `fetch` of the page as well as without the option. Node.js does not check, so the tests passed.
- **JavaScript SDK: a line given with the longitude first is no longer lost in silence.** `route.geometry.coordinates` was drawn off Angola instead of Bamako. TypeScript now refuses it wherever a position is expected (type `LngLat`), also in the React Native SDK, and `setLines`, `setZones` and `fit` say so in the console. Pairs are still read `[latitude, longitude]`: nothing changes for code that was right.
- **Laravel SDK: the map shows when your server and your visitors reach OpenAfricaMaps at different addresses**, as in Docker: give the second one in `OAM_PUBLIC_URL` (`public_url`). The page used to receive the internal address.
- **`/v1/routes/map-matching` no longer loses half of a track recorded several times per second.** The routing engine counts in whole seconds: it dropped the points of the same second, sometimes their neighbours, and cut the track there. At two points per second in Bamako it answered 841 m for 1,634 m; now 1,658 m. It is given one point per second, and `meta.matched` against `meta.submitted` still tells how many were left out. A track whose points all have the same time is matched without it instead of answering `NO_ROUTE_FOUND`.
- `/v1/routes/map-matching` answers 400 `INVALID_PARAMETER` to times in milliseconds or going backwards, and accepts decimals. It said the routing engine was unavailable, so the SDKs tried again.
- `./scripts/install.sh` runs as written in the guide: Git had not kept it executable, so a fresh copy answered "Permission denied".
- SDK: `createMapLibreOptions()` type-checks with recent versions of MapLibre, whose `attributionControl` refuses `true`.
- Bus stops were filed as the place they are named after: the stop "Pharmacie Da" came back as a pharmacy, and 914 stops in Mali were counted as pharmacies, fuel stations, banks or schools. The name of a stop (`highway=bus_stop`, `public_transport=*`) no longer gives it a category; a real tag such as `amenity=pharmacy` still does. Stops stay in the data as landmarks, with `category: null` (`slug: null` in `POST /v1/places/aggregate`), and an Overture place is no longer dropped because a stop bears its name. Import each country again (`oam import <code>`), then rebuild the offline packs.
- `/v1/geocode`, its autocomplete and its batch ignored `at` for towns, villages, neighbourhoods and areas: from Bamako, "Hamdallaye" answered a village 485 km away. Among equally good names the nearest now comes first, and a town comes before the region of the same name. Places with more than 60 namesakes could miss the nearest one too. Answers without `at` are unchanged.
- After a Redis outage of more than a few seconds, or when Redis started after them, the API and the worker never used the cache again until restarted; the worker then no longer cleared it after an import. They now keep reconnecting, and log only when the state changes.
- Importing only some kinds of places deleted all the others from the country. The list that allowed it is gone (see Removed).
- A boundaries-only import fails with a message when no official source answers, instead of reporting success, and no longer rebuilds routes and the basemap, which do not change.
- Creating or updating a key with an unknown scope or an unreadable site is refused. It was dropped silently, which could leave the key without any restriction.
- `GET /v1/admin/geo/jobs` answers 400, not 500, to an unknown `type` or `status`.
- Static map images (`/v1/maps/static`): text is readable with Docker (the API image had no font), water has no more gaps along tile edges, and place names are no longer repeated or overlapping.
- Docker Compose passes every documented setting to the services. About fifteen were silently ignored, `OAM_RATE_LIMIT_PER_MINUTE` among them: check your `.env` before updating, as its values now apply.
- `POST /v1/admin/geo/routing/traffic-speeds` works with Docker Compose: the API could not write the file.
- The `oam` basemap builds again with Docker: Planetiler 0.11 needs Java 25 and the worker image had Java 21. The image build and `oam doctor` now start Planetiler, so this cannot go unnoticed.
- SDK: `search()` takes the position into account; it was sent under a name the API ignores. Use `near`; `at` still works.
- SDK: the Google and Mapbox adapters return the full label, honour the requested language and report a car route served to a motorcycle.
- `/v1/search` and `/v1/places?q=` understand a place type followed by a name or a neighbourhood: "pharmacie hamdallaye" lists the pharmacies of Hamdallaye instead of the nearest ones or places called "Hamdallaye". With `near` and no `radius`, such a search reaches 50 km instead of 5. Mosques and churches are told apart.
- `GET /v1/admin/console/overview` returned zero for every country, place and job counter.
- Isochrones use OSRM's real durations instead of a flat speed, and interpolate between sample rings.
- `/v1/map-matching` no longer drops everything after the first GPS gap.
- The urban traffic profile uses the time zone of the departure country instead of UTC.
- Overture deduplication runs one query per batch instead of one per place.
- SDK: `navigation()` and `reverse()` sent the language under a name the API ignores, so instructions were always in French.

## [1.0.0-rc.1] - 2026-12-08

### Added
- **Self-Hosted Geospatial Core for Africa (54 countries)** on PostgreSQL 16 + PostGIS 3.4, Redis 7, OSRM MLD, and NestJS 11 (`linux/amd64`, VPS Light footprint ~2 GB RAM at rest).
- **Geocoding & Search**: multilingual forward/autocomplete/batch geocoding, neighbourhood-level reverse geocoding (`COD-AB` → `geoBoundaries` → `OSM` cascade + 2.5 km Voronoi localities + nearby landmarks + Google Plus Codes).
- **Places**: OSM POIs (nodes, closed ways, relations), Overture Maps Places importer (`oam import-overture`), custom places CRUD, opening hours (`?openNow=true`), and corridor search (`POST /v1/places/along-route`).
- **Africa-Calibrated Routing**: OSRM `car` and `motorcycle` profiles by default (`tricycle`, `truck`, `foot`, `bicycle` opt-in via `--profile full`), `avoid` rules, turn-by-turn voice instructions (`fr`, `en`, `ar`, `pt`, `sw`), ETA, distance matrix, TSP optimization, snap-to-road, map matching, and isochrones.
- **Self-Hosted Maps & Offline**: Protomaps v4 daily PMTiles extract (default) or local Planetiler OpenMapTiles build, self-hosted Noto Sans fonts & POI sprites, SVG/PNG/WebP (`1x`/`2x`) static maps, and downloadable offline PMTiles packs with HTTP Range support.
- **Operations, Security & Distribution**:
  - Hardened non-root containers (`Dockerfile`, `docker/worker.Dockerfile`), `read_only: true` API runtime, `cap_drop: ALL`, Caddy automatic TLS override, and fail-closed production authentication (`ApiKeyGuard`, `AdminTokenGuard`, `/metrics` Bearer auth).
  - Prebuilt GHCR image support in `docker-compose.yml` + hardened one-command `./scripts/install.sh`.
  - Readiness probe `GET /health/ready` (HTTP 503 when PostgreSQL is unavailable) and automatic Redis cache invalidation after imports, routing rebuilds, and basemap builds.
  - Reliable `oam import <code> --wait` tracking when jobs are claimed by the background worker.
  - Official zero-dependency TypeScript SDK (`@openafricamaps/sdk`) packaged in dual ESM + CommonJS format with MapLibre helper and Google Maps / Mapbox drop-in adapters.
