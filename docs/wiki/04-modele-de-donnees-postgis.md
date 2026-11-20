[Accueil](./README.md) › [03. Démarrage Rapide & Configuration](./03-demarrage-rapide-et-configuration.md) › **04. Modèle de Données & PostGIS**

# 04 — Modèle de Données PostgreSQL + PostGIS, Migrations & Seed

Toutes les données stockées en base sont **dérivées et reproductibles** à partir d'OpenStreetMap, des jeux de frontières officiels (COD-AB / geoBoundaries), d'Overture Maps ou d'archives GTFS — à l'exception des lieux `CUSTOM` injectés par API admin ([`prisma/schema.prisma`](../../prisma/schema.prisma)).

---

## 1. Extensions PostgreSQL requises

Déclarées dans [`prisma/schema.prisma#L13-L21`](../../prisma/schema.prisma#L13-L21) et créées dans [`0001_init/migration.sql#L4-L17`](../../prisma/migrations/0001_init/migration.sql#L4-L17) :

| Extension | Rôle dans OpenAfricaMaps |
| :--- | :--- |
| `postgis` | Types `geometry(...,4326)` / `geography(Point,4326)`, index GiST, `ST_Contains`, `ST_Covers`, `ST_DWithin`, `ST_Subdivide`, `ST_VoronoiPolygons`, `ST_AsMVT` |
| `ltree` | Chemin hiérarchique matérialisé `AdminArea.path` (ex. `ml.bamako.commune_vi`) indexé en GiST pour requêtes d'ancêtres/descendants |
| `pg_trgm` | Indexation trigramme `GIN (nameNormalized gin_trgm_ops)` pour recherche floue tolérante aux fautes |
| `unaccent` | Base de la fonction `immutable_unaccent(text)` pour normaliser les diacritiques (`Ségou` == `Segou`) |
| `btree_gist` | Support des index GiST composites mêlant colonnes scalaires et spatiales |

---

## 2. Diagramme Entité-Relation complet (21 modèles)

```mermaid
erDiagram
  Country ||--o{ AdminLevelLabel : "possède niveaux"
  Country ||--o{ AdminArea : "contient aires"
  Country ||--o{ Locality : "contient localités"
  Country ||--o{ Place : "contient lieux"
  Country ||--o{ Street : "contient rues"
  Country ||--o{ GeoJob : "historise jobs"
  Country ||--o{ TransitFeed : "héberge feeds"
  Country ||--o{ TransitStop : "possède arrêts"
  Country ||--o{ TransitRoute : "possède lignes"

  AdminArea ||--o| AdminArea : "parent / children"
  AdminArea ||--o{ AdminAreaPart : "subdivisée <= 256 sommets"
  AdminArea ||--o{ Locality : "englobe centroïde"
  AdminArea ||--o{ Place : "rattachement admin"

  Locality ||--o| Locality : "parentLocality / childLocalities"
  Locality ||--o{ Place : "rattachement quartier"

  Category ||--o| Category : "hiérarchie"
  Category ||--o{ Place : "catégorise"

  TransitFeed ||--o{ TransitStop : "fournit"
  TransitFeed ||--o{ TransitRoute : "fournit"
  TransitFeed ||--o{ TransitTrip : "fournit"
  TransitRoute ||--o{ TransitTrip : "opère"
  TransitTrip ||--o{ TransitStopTime : "horaires"
  TransitStop ||--o{ TransitStopTime : "dessertes"

  ApiKey ||--o{ ApiKeyUsageDaily : "agrège par jour UTC"
  Geofence ||--o{ GeofenceEvent : "déclenche"
  TrackedAsset ||--o{ AssetPosition : "historise pings"
  TrackedAsset ||--o{ GeofenceEvent : "émet"
```

*(Note : `GeoName` référence `Country`, `AdminArea` ou `Locality` de façon polymorphique via `(entityType, entityId)`. Les 6 derniers modèles ci-dessus ont été ajoutés par [`0003_v2_geofencing_console/migration.sql`](../../prisma/migrations/0003_v2_geofencing_console/migration.sql).)*

---

## 3. Enums & Tables détaillées

### Enums (`prisma/schema.prisma`)
- `CountryStatus` : `PENDING` (ajouté, jamais importé, non servi), `READY` (importé, servi par l'API), `DISABLED` (données conservées, masqué de l'API).
- `LocalityKind` : `CITY`, `TOWN`, `VILLAGE`, `SUBURB`, `NEIGHBOURHOOD`, `HAMLET`, `QUARTER`.
- `GeoEntityType` : `COUNTRY`, `ADMIN_AREA`, `LOCALITY`.
- `GeoNameKind` : `OFFICIAL`, `COMMON`, `ALIAS`, `ABBREVIATION`, `HISTORICAL`, `EXONYM`.
- `GeoResolutionSource` : `POLYGON`, `AREA_ONLY`, `NEAREST`.
- `GeoJobType` : `IMPORT_COUNTRY`, `UPDATE_BOUNDARIES`, `REBUILD_SEARCH_INDEX`, `VALIDATE_DATA`, `REBUILD_ROUTING`, `BUILD_TILES`.
- `GeoJobStatus` : `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`.
- `ApiKeyKind` : `SECRET` (`oam_live_*`), `PUBLIC` (`oam_pk_*`).
- `GeofenceEventType` : `ENTER`, `EXIT`, `DWELL`.
- `WebhookDeliveryStatus` : `NONE`, `PENDING`, `DELIVERED`, `FAILED`.

### A. Géographie administrative & noms

1. **`countries`** (`Country`, [`schema.prisma#L65-L119`](../../prisma/schema.prisma#L65-L119))
   - Clés : `id` (`cuid`), `code` (`@unique`, ISO2 majuscule), `iso3` (`@unique`, pour jointure COD-AB/geoBoundaries).
   - Métadonnées Afrique : `name`, `timezone`, `defaultLocale`, `region` (ajouté par `0002_p1_p2_features`), `boundarySource` (ajouté par `0002_p1_p2_features`).
   - Géométries : `bbox` (`geometry(Polygon,4326)`), `centroid` (`geography(Point,4326)`), `defaultZoom`, `boundary` (`geometry(MultiPolygon,4326)`).
   - Paramètres OSM/Mises à jour : `osmRegion` (ex. `africa/ivory-coast`), `updateSchedule`, `osmDataTimestamp`, `lastImportedAt`, `osmCheckedAt`.
2. **`admin_level_labels`** (`AdminLevelLabel`, clé composée `[countryId, level]`)
   - Libellés nationaux des niveaux administratifs (`nameSingular`, `namePlural`, ex. `Région`, `Cercle`, `Commune`).
3. **`admin_area`** (`AdminArea`, [`schema.prisma#L138-L184`](../../prisma/schema.prisma#L138-L184))
   - Partition administrative non chevauchante (`level` 1..4), auto-référencée (`parentId`), `localType`, `name`, `nameNormalized`, `slug` (unique par `[countryId, slug]`), `path` (`ltree`), `code` (P-code), `boundary` (`MultiPolygon`), `centroid`, `areaKm2`, `population`, `source` (`geoBoundaries | COD-AB | OSM`), `sourceRef`, `isActive`.
   - Index : `[parentId]`, `[countryId, level]`, GiST sur `path`, GiST sur `boundary`, GIN `gin_trgm_ops` sur `nameNormalized`.
4. **`admin_area_parts`** (`AdminAreaPart`, [`schema.prisma#L192-L202`](../../prisma/schema.prisma#L192-L202))
   - Polygones issus de `ST_Subdivide(boundary, 256)`. Chaque morceau a une bounding box serrée : le pré-filtre GiST `admin_area_parts_geom_gist` élimine presque tous les candidats et accélère `ST_Contains` de 10× à 100×.
5. **`localities`** (`Locality`, [`schema.prisma#L207-L245`](../../prisma/schema.prisma#L207-L245))
   - Lieux habités (`CITY` à `QUARTER`) avec `center` (`geography(Point,4326)`), `boundary` (`MultiPolygon` optionnel : natif OSM ou généré en `DERIVED_VORONOI`), `population`, `source` (`OSM` ou `DERIVED_VORONOI`), `sourceRef`, `adminAreaId`, `parentLocalityId`.
   - Index : unique `[countryId, slug]`, `[countryId, kind]`, GiST `center`, GIN trigramme `nameNormalized`.
6. **`geo_names`** (`GeoName`, [`schema.prisma#L252-L267`](../../prisma/schema.prisma#L252-L267))
   - Noms alternatifs, multilingues (`name:fr`, `name:ar`, `name:en`, `alt_name`, `old_name`, `short_name`), exonymes et abréviations. Unique `[entityType, entityId, lang, name]`, indexé par `[entityType, entityId]` et GIN trigramme `nameNormalized`.

### B. Lieux (POI), Catégories & Rues

7. **`categories`** (`Category`, [`schema.prisma#L275-L292`](../../prisma/schema.prisma#L275-L292))
   - Catalogue de classification (`slug` unique, `name`, `description`, `icon`, `parentId`, `isActive`, `sortOrder`).
8. **`places`** (`Place`, [`schema.prisma#L305-L354`](../../prisma/schema.prisma#L305-L354))
   - Clé primaire déterministe : `"n123"` / `"w456"` / `"r789"` (OSM), `"ov:<id>"` (Overture), `"custom:<externalId>"` (Custom Places).
   - Colonne `source` (`'OSM' | 'OVERTURE' | 'CUSTOM'`, défaut `'OSM'`, ajoutée en `0002_p1_p2_features`).
   - Données : `name`, `nameNormalized`, `categoryId`, `osmKey` (tag primaire ex. `amenity=pharmacy`), `location` (`geography(Point,4326)`), `latitude`, `longitude`, `address`, `phone`, `website`, `openingHours`, `tags` (`Json`), `countryId`, `adminAreaId`, `localityId`, `geoResolutionSource` (`POLYGON | AREA_ONLY | NEAREST`), `syncedAt`.
   - Index : `[countryId, categoryId]`, `[countryId, syncedAt]`, `[countryId, source]`, `[osmKey]`, `[adminAreaId]`, `[localityId]`, GiST sur `location`, GIN trigramme sur `nameNormalized`.
9. **`streets`** (`Street`, [`schema.prisma#L363-L383`](../../prisma/schema.prisma#L363-L383))
   - Rues nommées OSM (`id = "w123"`), `roadClass` (`highway=*`), `geom` (`MultiLineString`), `lengthM`, `syncedAt`. Sert exclusivement au géocodage et à l'enrichissement `?detail=address` (OSRM lit le `.osm.pbf` directement).

### C. File de travaux (`geo_jobs`)

10. **`geo_jobs`** (`GeoJob`, [`schema.prisma#L412-L449`](../../prisma/schema.prisma#L412-L449))
    - `type`, `countryId` (null pour jobs globaux `REBUILD_ROUTING`/`BUILD_TILES`), `status`, `progress` (0–100), `currentStep`, `steps` (JSON `[{ key, label, status, startedAt, endedAt, detail? }]`), `stats` (JSON), `datasets` (`String[]`), `logs` (JSON), `params` (JSON), `error`, `trigger` (`api | cli | schedule`), `startedAt`, `completedAt`.
    - Index : `[status, createdAt]`, `[countryId, type]`, `[countryId, status]`.

### D. Transport collectif (GTFS — ajoutés en `0002_p1_p2_features`)

11. **`transit_feeds`** (`TransitFeed`) : métadonnées du flux (`name`, `agencyName`, `feedUrl`, `importedAt`, lié à `countryId`).
12. **`transit_stops`** (`TransitStop`) : clé `"<feedId>:<stopId>"`, `stopCode`, `name`, `nameNormalized`, `latitude`, `longitude`, `location` (`geography(Point,4326)`), index GiST spatial et GIN trigramme.
13. **`transit_routes`** (`TransitRoute`) : clé `"<feedId>:<routeId>"`, `shortName`, `longName`, `routeType` (défaut `3` = bus), `color`, `textColor`.
14. **`transit_trips`** (`TransitTrip`) : clé `"<feedId>:<tripId>"`, `routeId`, `serviceId`, `headsign`, `directionId`.
15. **`transit_stop_times`** (`TransitStopTime`) : `tripId`, `stopId`, `stopSequence`, `arrivalSeconds`, `departureSeconds` (entiers depuis minuit, gère > 86400 pour les services après minuit), indexés sur `[tripId, stopSequence]` et `[stopId, departureSeconds]`.

### E. Clés API Dynamiques & Usage Journalier (`0003_v2_geofencing_console`)

16. **`api_keys`** (`ApiKey`, [`schema.prisma#L558-L579`](../../prisma/schema.prisma#L558-L579)) : clés gérées dynamiquement via l'API Admin (`/v1/admin/console/keys`) (`id`, `name`, `prefix` 14 car. + `…`, `keyHash` SHA-256 unique, `kind`: `SECRET` | `PUBLIC`, `scopes`, `allowedOrigins`, `rpm` défaut `600`, `dailyQuota` optionnel, `ownerEmail`, `planName` défaut `'free'`, `revokedAt`, `lastUsedAt`), index sur `[revokedAt]`.
17. **`api_key_usage_daily`** (`ApiKeyUsageDaily`, [`schema.prisma#L581-L595`](../../prisma/schema.prisma#L581-L595)) : compteur journalier UTC (`[apiKeyId, date]` unique) stockant `requests`, `units` pondérées, `errors` et `routeCounts` JSON.

### F. Géofencing & Suivi Flotte Temps Réel (`0003_v2_geofencing_console`)

18. **`geofences`** (`Geofence`, [`schema.prisma#L614-L634`](../../prisma/schema.prisma#L614-L634)) : polygones PostGIS `geom` (`geometry(MultiPolygon,4326)`) indexés par GiST `geofences_geom_gist`, `externalId`, `name`, `description`, `tags`, `active`, `dwellSeconds`, `webhookUrl`, `webhookSecret`, `metadata`.
19. **`tracked_assets`** (`TrackedAsset`, [`schema.prisma#L636-L661`](../../prisma/schema.prisma#L636-L661)) : dernière position connue de chaque véhicule (`externalId` unique, `name`, `kind`, `latitude`, `longitude`, `speedMps`, `heading`, `accuracyMeters`, `location` `geography(Point,4326)` indexée par `tracked_assets_location_gist`, état géofences `insideGeofenceIds`, `enteredAtMap`, `dwelledIds`, `lastSeenAt`).
20. **`asset_positions`** (`AssetPosition`, [`schema.prisma#L663-L677`](../../prisma/schema.prisma#L663-L677)) : historique chronologique des pings indexé sur `[assetId, recordedAt(sort: Desc)]`.
21. **`geofence_events`** (`GeofenceEvent`, [`schema.prisma#L679-L701`](../../prisma/schema.prisma#L679-L701)) : journal des transitions `ENTER` / `EXIT` / `DWELL`, URL cible et statut de livraison webhook (`webhookStatus`: `NONE|PENDING|DELIVERED|FAILED`, `webhookHttpStatus`, `webhookError`, `webhookAttempts`).

---

## 4. Objets SQL hors Prisma & Schéma `osm_staging`

Définis dans [`prisma/migrations/0001_init/migration.sql#L364-L409`](../../prisma/migrations/0001_init/migration.sql#L364-L409) :

1. **`immutable_unaccent(text)`** : encapsule `public.unaccent('public.unaccent', $1)` en fonction `IMMUTABLE PARALLEL SAFE STRICT` pour qu'elle soit utilisable dans les index et requêtes.
2. **`public.tile_pixel_degrees(z integer)`** : retourne `360.0 / (2 ^ z) / 512`, soit la taille d'un pixel de tuile 512 px en degrés au zoom `z`.
3. **`public.admin_area_tiles(z integer, x integer, y integer)`** : produit directement un `bytea` MVT (`ST_AsMVT`, couche `admin_area`, étendue 4096, marge 64 px) des pays `READY` avec simplification géométrique adaptative (`z < 12`) et affichage progressif par zoom :
   - `level = 1` à tous zooms ;
   - `level = 2` à partir de `z >= 7` ;
   - `level >= 3` à partir de `z >= 9`.
4. **Vue `admin_area_label_points`** : calcule `ST_PointOnSurface(a.boundary)` pour placer les libellés de zones administratives des pays `READY`.
5. **Schéma `osm_staging`** (hors Prisma) : créé et rempli transitoirement par `osm2pgsql` (`staging-loader.ts`) avec les tables brutes nécessaires à l'extraction des localités, rues et frontières OSM.

---

## 5. Connexion Pool & Données de référence (`prisma/seed.ts`)

### Pool PostgreSQL ([`src/prisma/pg-pool.factory.ts`](../../src/prisma/pg-pool.factory.ts), [`prisma.service.ts`](../../src/prisma/prisma.service.ts))
- Utilise l'adaptateur officiel `@prisma/adapter-pg` sur un `pg.Pool`.
- Détection SSL automatique (`requiresSsl`) pour Render, Supabase, Neon, `sslmode=require` ou `NODE_ENV=production` (avec `rejectUnauthorized: false`) ; sans SSL en local (`LOCAL_DATABASE_URL = postgresql://postgres:postgres@127.0.0.1:5433/oam?schema=public`).

### Les 18 catégories de lieux ([`prisma/seed.ts#L19-L129`](../../prisma/seed.ts#L19-L129))
Le script `pnpm seed` (idempotent, exécuté au démarrage du `Dockerfile` et lors de `install.sh`) insère/met à jour ces 18 slugs stables :

| # | Slug | Nom affiché | Icône & Couleur | Description |
|---:| :--- | :--- | :--- | :--- |
| 1 | `restaurant-alimentation` | Food & Drink | `utensils:#ea580c` | Restaurants, fast food, cafés, bars et glaciers |
| 2 | `boulangerie-patisserie` | Bakery & Pastry | `cake:#d97706` | Boulangeries, pâtisseries et dépôts de pain |
| 3 | `pharmacie` | Pharmacy | `pill:#059669` | Pharmacies et dépôts pharmaceutiques |
| 4 | `sante-clinique` | Health | `heart-pulse:#dc2626` | Hôpitaux, cliniques, CSCOM/centres de santé, médecins, maternités |
| 5 | `lieu-de-culte` | Place of Worship | `landmark:#0284c7` | Mosquées, églises, chapelles, temples, cathédrales |
| 6 | `supermarche` | Supermarket | `shopping-cart:#059669` | Supermarchés, hypermarchés, supérettes |
| 7 | `boutique-kiosque` | Shop & Grocery | `shopping-bag:#d97706` | Épiceries de quartier, boutiques, kiosques |
| 8 | `marche-commerce` | Market | `store:#ca8a04` | Marchés, boucheries, poissonneries, halles |
| 9 | `banque-transfert` | Bank & Money Transfer | `banknote:#2563eb` | Banques, DAB/ATM, agents mobile money et bureaux de change |
| 10 | `station-service` | Fuel Station | `fuel:#e11d48` | Stations-service et vendeurs de bouteilles de gaz |
| 11 | `hotel-hebergement` | Accommodation | `hotel:#7c3aed` | Hôtels, auberges, maisons d'hôtes, résidences |
| 12 | `coiffure-beaute` | Hair & Beauty | `scissors:#ec4899` | Coiffeurs, barbiers, salons de beauté, cosmétiques |
| 13 | `mode-habillement` | Clothing & Tailoring | `shirt:#8b5cf6` | Tailleurs, prêt-à-porter, tissus, chaussures |
| 14 | `garage-reparation` | Vehicle Repair | `wrench:#475569` | Garages auto/moto, vulcanisateurs, lavage |
| 15 | `education-ecole` | Education | `graduation-cap:#0284c7` | Écoles, collèges, lycées, universités, instituts, bibliothèques |
| 16 | `telephonie-electronique` | Phones & Electronics | `store:#0d9488` | Téléphonie, accessoires, informatique, électronique, quincaillerie |
| 17 | `services-administration` | Public Services | `building-2:#0891b2` | Mairies, police, postes, cybercafés, services publics |
| 18 | `sport-loisirs` | Sport, Leisure & Culture | `trophy:#16a34a` | Stades, terrains de sport, salles de gym, centres culturels, parcs |

---

[← 03. Démarrage Rapide & Configuration](./03-demarrage-rapide-et-configuration.md) | [Accueil](./README.md) | [05. Architecture API Publique & Sécurité →](./05-architecture-api-publique-et-securite.md)
