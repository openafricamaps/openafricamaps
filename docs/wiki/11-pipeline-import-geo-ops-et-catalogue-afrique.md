[Accueil](./README.md) › [09. Cartes, Tuiles, Statiques SVG/PNG/WebP & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) › **11. Pipeline d'Import (geo-ops) & Catalogue Afrique**

# 11 — Pipeline d'Import (`geo-ops`), Catalogue des 54 Pays & Cascade Frontières

`GeoOpsModule` ([`src/geo-ops/geo-ops.module.ts`](../../src/geo-ops/geo-ops.module.ts)) orchestre tout ce qui transforme des données brutes (Geofabrik, OCHA COD-AB, geoBoundaries, Protomaps, Overture Maps) en bases PostGIS et en artefacts OSRM/PMTiles versionnés. Il expose également la surface d'administration interne `/v1/admin/geo/*`.

---

## 1. Catalogue pan-africain des 54 pays (`africa-countries.ts`)

[`src/geo-ops/catalog/africa-countries.ts`](../../src/geo-ops/catalog/africa-countries.ts) déclare les **54 États africains** avec : `code` (ISO alpha-2), `iso3`, `name` / `nameFr`, `geofabrik` (chemin vérifié sur `download.geofabrik.de`), `defaultLocale` (`fr | en | ar | pt | sw`), `driveSide` (`left | right`), `region` (`north | west | central | east | southern`), et `timezone` IANA.

### Répartition régionale et particularités

| Sous-région (`region`) | Pays (codes ISO2) | Langues par défaut & particularités |
| :--- | :--- | :--- |
| **`north`** (6) | `DZ`, `EG`, `LY`, `MA`, `SD`, `TN` | `ar` sur tous les pays |
| **`west`** (16) | `BJ`, `BF`, `CV`, `CI`, `GM`, `GH`, `GN`, `GW`, `LR`, `ML`, `MR`, `NE`, `NG`, `SN`, `SL`, `TG` | `fr` (8), `en` (5), `pt` (`CV`, `GW`), `ar` (`MR`). **Extrait Geofabrik partagé** : `SN` et `GM` utilisent `africa/senegal-and-gambia` ; la Côte d'Ivoire utilise `africa/ivory-coast`. |
| **`central`** (9) | `AO`, `CM`, `CF`, `TD`, `CG`, `CD`, `GQ`, `GA`, `ST` | `fr` (7), `pt` (`AO`, `ST`) |
| **`east`** (14) | `BI`, `KM`, `DJ`, `ER`, `ET`, `KE`, `MG`, `MU`, `RW`, `SC`, `SO`, `SS`, `TZ`, `UG` | `en` (7), `fr` (4), `ar` (`SO`), `sw` (`TZ`). **Conduite à gauche (`left`)** : `KE`, `MU`, `SC`, `TZ`, `UG`. |
| **`southern`** (9) | `BW`, `SZ`, `LS`, `MW`, `MZ`, `NA`, `ZA`, `ZM`, `ZW` | **Tous les 9 pays roulent à gauche (`left`)**. `en` (8), `pt` (`MZ`). |

> **Les 14 pays africains à conduite à gauche (`driveSide: 'left'`)** : `BW`, `SZ`, `KE`, `LS`, `MW`, `MU`, `MZ`, `NA`, `SC`, `ZA`, `TZ`, `UG`, `ZM`, `ZW`. Lorsque tous les pays importés roulent à gauche, [`routing.pipeline.ts`](../../src/geo-ops/pipeline/routing.pipeline.ts) injecte automatiquement `OAM_LEFT_HAND_DRIVING=true` dans `osrm-extract`.

---

## 2. Catalogue métier des jeux de données (`dataset-catalog.ts`)

L'administrateur ne manipule **jamais** de tags OSM bruts. [`publicDatasetCatalog()`](../../src/geo-ops/catalog/dataset-catalog.ts#L57-L74) retire `osmSelectors` avant toute exposition HTTP. Les **18 clés** sont réparties en 3 groupes :

| Groupe | Clés (`essential: true` par défaut) | Source & Stockage |
| :--- | :--- | :--- |
| **`boundaries`** ([`territory.datasets.ts`](../../src/geo-ops/catalog/territory.datasets.ts)) | `boundaries.country`, `boundaries.adm1`, `boundaries.adm2`, `boundaries.adm3` | `cod_ab` → `database` |
| **`localities`** ([`territory.datasets.ts`](../../src/geo-ops/catalog/territory.datasets.ts)) | `localities.osm` (`place=city\|town\|village\|hamlet\|suburb\|quarter\|neighbourhood`) | `osm` → `database` |
| **`places`** — Services ([`place-service.datasets.ts`](../../src/geo-ops/catalog/place-service.datasets.ts)) | `places.food`, `places.lodging`, `places.shops`, `places.banks`, `places.pharmacies`, `places.health` | `osm` → `database` |
| **`places`** — Civiques ([`place-civic.datasets.ts`](../../src/geo-ops/catalog/place-civic.datasets.ts)) | `places.schools`, `places.universities`, `places.administration`, `places.fuel`, `places.markets`, `places.worship`, `places.transport` | `osm` → `database` |

---

## 3. Cascade des frontières administratives (`CountryBoundariesService`)

Implémentée dans [`src/geo-ops/country-boundaries.service.ts`](../../src/geo-ops/country-boundaries.service.ts) et `src/geo-ops/boundaries/*` :

```mermaid
flowchart TD
  Start["importBoundariesForCountry(countryId)"] --> Cache{"Déjà une bbox et des aires (sans force) ?"}
  Cache -->|Oui| Skip["Conserve les zones existantes"]
  Cache -->|Non| ISO["ensureIso3(code) -> stocke iso3"]
  ISO --> CodAb["1. OCHA COD-AB (P-codes, ADM0..ADM4)"]
  CodAb -->|Succès| Tx["writeAdminAreas (transaction atomique)"]
  CodAb -->|Indisponible| GeoB["2. geoBoundaries gbOpen (ADM0..ADM2, CC-BY-4.0)"]
  GeoB -->|Succès| Tx
  GeoB -->|Indisponible| Defer["3. deferredToOsm=true -> extrait depuis osm_staging après osm2pgsql"]
  Defer --> OsmB["importOsmBoundaries(admin_level 2, 4, 6, 8)"]
  OsmB --> Tx
  Tx --> Post["planifier -> insererLot/majLot -> rattacherParents -> attachParentsSpatially -> ltree -> GeoName -> ST_Subdivide (admin_area_parts) -> boundarySource"]
```

- **Transaction atomique ([`admin-areas.import.ts`](../../src/geo-ops/boundaries/admin-areas.import.ts))** : si on bascule d'une source (ex. `geoBoundaries` vers `COD-AB`), les anciennes lignes de la source précédente sont supprimées dans la même transaction.
- **Hiérarchie & `ltree`** : rattache d'abord les parents par `parentPcode`, puis résout les orphelins spatialement (`ST_Contains`), reconstruit les chemins `ltree` (`ml.bamako.commune_vi`), insère les alias dans `geo_names`, et découpe les polygones en morceaux de `<= 256` sommets dans `admin_area_parts` (`ST_Subdivide`).

---

## 4. File de jobs persistée, états & Worker (`GeoJobRunner`)

```mermaid
stateDiagram-v2
  [*] --> PENDING : "GeoJobQueueService.enqueue()"
  PENDING --> CANCELLED : "GeoJobLifecycleService.cancel()"
  PENDING --> RUNNING : "claimNext() FOR UPDATE SKIP LOCKED ou runNow()"
  RUNNING --> COMPLETED : "GeoJobLifecycleService.complete() (pending -> skipped, progress=100)"
  RUNNING --> FAILED : "GeoJobLifecycleService.fail() (running -> failed)"
  RUNNING --> FAILED : "GeoJobRecoveryService.releaseOrphans() si silence > 15 min"
```

- **Types de jobs disponibles ([`job-type-availability.ts`](../../src/geo-ops/jobs/job-type-availability.ts))** :
  - Actifs : `IMPORT_COUNTRY`, `REBUILD_ROUTING`, `BUILD_TILES`, `REFRESH_TRAFFIC`.
  - Déclarés mais non activés (renvoient `501 NotImplementedException`) : `UPDATE_BOUNDARIES` (utiliser un import pays limité aux frontières), `REBUILD_SEARCH_INDEX`, `VALIDATE_DATA`.
- **Verrou par pays & atomicité** ([`geo-job-queue.service.ts`](../../src/geo-ops/jobs/geo-job-queue.service.ts)) : interdit deux jobs actifs simultanés sur un même `countryId` (`409 ConflictException`), et réclame le plus ancien job `PENDING` en une requête atomique `UPDATE ... WHERE id = (SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1)`.
- **Reprise après crash ([`geo-job-recovery.service.ts`](../../src/geo-ops/jobs/geo-job-recovery.service.ts))** : au démarrage du worker, seuls les jobs `RUNNING` dont `updatedAt` est silencieux depuis plus de **15 minutes** (`STALE_JOB_TIMEOUT_MS`) sont marqués `FAILED` (`Interrompu par un redémarrage du serveur`), ce qui préserve les jobs réellement actifs sur d'autres instances.
- **Chaînage automatique ([`geo-job-executor.service.ts#L59-L80`](../../src/geo-ops/jobs/geo-job-executor.service.ts#L59-L80))** : après tout `IMPORT_COUNTRY` réussi, `followUp` met en file `REBUILD_ROUTING` (sauf `OAM_ROUTING_AFTER_IMPORT=false`) et `BUILD_TILES` (sauf `OAM_TILES_AFTER_IMPORT=false`).

---

## 5. Les 4 pipelines d'exécution ([`job-steps.ts`](../../src/geo-ops/jobs/job-steps.ts))

### A. `IMPORT_COUNTRY` (`territory.pipeline.ts` — 7 étapes)
1. **`boundaries`** : cascade `COD-AB → geoBoundaries` (ou différé à l'étape `staging`).
2. **`download`** : [`ensureExtract`](../../src/sync/pbf/extract.ts) compare `Last-Modified` Geofabrik par requête `HEAD`, télécharge vers `.part` puis renomme atomiquement dans `data/extracts/<region>-latest.osm.pbf`.
3. **`staging`** : [`loadIntoStaging`](../../src/geo-ops/engines/osm2pgsql/staging-loader.ts) crée/remplit le schéma `osm_staging` via `osm2pgsql --create --slim --middle-schema osm_staging --output-pgsql-schema osm_staging --hstore --multi-geometry --latlong`. Si les frontières étaient différées, exécute `importOsmBoundariesFromStaging`.
4. **`localities`** : [`importLocalities`](../../src/geo-ops/engines/osm2pgsql/staging-localities.import.ts) importe villes/villages/quartiers (`name:<defaultLocale>`), indexe tous les noms officiels + alias dans `geo_names`, purge hors frontières ADM0, relie aux `AdminArea` et génère les **cellules Voronoi de 2,5 km** (`buildLocalityVoronoi`, source `DERIVED_VORONOI`) pour les quartiers sans polygone.
5. **`streets`** : [`importStreets`](../../src/geo-ops/engines/osm2pgsql/staging-streets.import.ts) fusionne les tronçons découpés (`GROUP BY osm_id` + `ST_LineMerge`), importe les routes nommées (`motorway..pedestrian`, en excluant `footway/path/track`) dans `streets` et purge les anciennes rues supprimées d'OSM. Un bloc `finally` exécute ensuite systématiquement `DROP SCHEMA IF EXISTS osm_staging CASCADE` pour récupérer l'espace disque (plusieurs Go par pays).
6. **`places`** : `PbfPlacesEngine` filtre avec `osmium` (incluant `aeroway=aerodrome|terminal`), exporte `.geojsonseq`, décode `n`/`w`/`r`/`a` + ways fermés, classifie (5 règles) et écrit par lots de 500 avec résolution géo indexée (`COALESCE` sur `localities_boundary_gist`).
7. **`stats`** : met à jour les compteurs, bascule le pays de `PENDING` à `READY` (un pays `DISABLED` reste masqué), et enregistre `lastImportedAt` + `osmDataTimestamp`.

### B. `REBUILD_ROUTING` (`routing.pipeline.ts` — 5 étapes)
1. **`merge`** : rassemble les extraits des pays `lastImportedAt != null` et non `DISABLED`, en les fusionnant via `osmium merge` si plusieurs pays sont importés.
2. **`extract`** : exécute `osrm-extract -p <profile>.lua` pour chaque profil activé (`OAM_PROFILES`, défaut `car,moto`), avec `OAM_LEFT_HAND_DRIVING=true` si tous les pays importés roulent à gauche.
3. **`partition`** : exécute `osrm-partition`.
4. **`customize`** : exécute `osrm-customize` (en passant `--segment-speed-file data/osrm/traffic-overrides.csv` s'il existe).
5. **`switch`** : publie atomiquement `<profile>/current` (`publishVersion`) et élague les anciens builds (`pruneVersions`, garde les 2 derniers + le servi).

### `REFRESH_TRAFFIC` (`traffic-refresh.pipeline.ts` — 3 étapes)
1. **`prepare`** : crée une version à partir de celle en service. Les fichiers inchangés sont partagés par liens physiques ; ceux que `osrm-customize` réécrit ne le sont jamais, car `osrm-routed` les lit en mémoire partagée.
2. **`customize`** : exécute `osrm-customize` avec `traffic-overrides.csv`. OSRM écrit les vitesses dans `.osrm.geometry` sans savoir les retirer : une copie vierge (`.osrm.geometry.pristine`) sert de point de départ à chaque fois.
3. **`switch`** : comme `REBUILD_ROUTING`.

> Un jeu de données construit avec des surcharges **avant** cette version n'a pas de copie vierge : un `oam routing` complet est nécessaire une fois pour pouvoir les retirer.

### C. `BUILD_TILES` (`tiles.pipeline.ts` — 4 étapes)
1. **`source`** : sélectionne `protomaps` (`planProtomapsExtract`, défaut VPS Light) ou `oam` (Planetiler).
2. **`merge`** : fusionne les extraits (`osmium merge`, pour `oam`) ou saute cette étape (`protomaps`).
3. **`generate`** : exécute `pmtiles extract` ou Planetiler (`--download` dans `data/sources`), puis écrit `meta.json`. Tout échec nettoie le dossier temporaire de version.
4. **`switch`** : publie `data/tiles/current` et élague les anciens builds.

---

## 6. ToolRunner, Arborescence `./data/` & Mises à jour OSM

- **`ToolRunner` ([`src/tools/tool-runner.ts`](../../src/tools/tool-runner.ts))** : abstrait l'exécution de `osmium`, `osm2pgsql`, `osrm-extract`, `osrm-partition`, `osrm-customize`, `planetiler`, `pmtiles` entre `OAM_TOOLS=local` (binaires sur `PATH`) et `OAM_TOOLS=docker` (conteneurs éphémères montant `./data:/data`).
- **Arborescence [`src/tools/data-dir.ts`](../../src/tools/data-dir.ts)** :
  - `extracts/` : fichiers `<region>-latest.osm.pbf` + `.meta.json` et `.geojsonseq`
  - `osrm/` : `<profile>/<version>/` + `current` + `traffic-overrides.csv`
  - `tiles/` : `<version>/basemap.pmtiles` + `meta.json` + `current`
  - `offline/` : `<packId>.pmtiles` + `<packId>.search.sqlite` + `<packId>.meta.json`
  - `sources/` : entrées mondiales Planetiler (~1,5 Go)
  - `tmp/` : fichiers temporaires de fusion / builds
- **Planificateur de mises à jour ([`update-check.service.ts`](../../src/geo-ops/schedule/update-check.service.ts), [`update-schedule.ts`](../../src/geo-ops/schedule/update-schedule.ts))** :
  - Scrutation toutes les 10 minutes dans le worker (`TICK_MS = 600_000`).
  - Supporte `manual`, `daily` (24 h), `weekly` (7 j), `monthly` (30 j) — avec un **slack de 2 h** (`PERIOD_SLACK_MS`) et une vérification de plage horaire `OAM_UPDATE_WINDOW` — ou une **expression cron 5 champs** pure sans dépendance (`parseCron` / `cronMatchedBetween`, gère listes, plages, pas `*/n`, dimanche `0` ou `7`).
  - Ne ré-importe un pays que si Geofabrik annonce une date `Last-Modified` strictement postérieure à `osmDataTimestamp`.

---

## 7. Référence complète des endpoints Admin (`/v1/admin/geo/*`)

Tous protégés par `AdminTokenGuard` (`Authorization: Bearer <OAM_ADMIN_TOKEN>`).

| Contrôleur | Méthode & Route | Rôle |
| :--- | :--- | :--- |
| [`GeoCountriesController`](../../src/geo-ops/controllers/geo-countries.controller.ts) | `GET /v1/admin/geo/datasets` | Catalogue public des datasets, labels d'état et disponibilité des jobs |
| | `GET /v1/admin/geo/countries` | Liste des pays configurés avec compteurs et job actif |
| | `GET /v1/admin/geo/countries/:countryId` | Détail d'un pays (par id ou code ISO2) |
| | `POST /v1/admin/geo/countries` | Ajoute un pays (`CreateCountryDto`), démarre en `PENDING` |
| | `PATCH /v1/admin/geo/countries/:countryId/enabled` | Active (`READY`/`PENDING`) ou masque (`DISABLED`) un pays |
| | `PATCH /v1/admin/geo/countries/:countryId/schedule` | Règle le planning OSM d'un pays (`manual\|daily\|weekly\|monthly\|cron\|null`) |
| [`GeoCountryJobsController`](../../src/geo-ops/controllers/geo-country-jobs.controller.ts) | `POST /v1/admin/geo/countries/:countryId/import` | Met en file `IMPORT_COUNTRY` (datasets optionnels) |
| | `POST /v1/admin/geo/countries/:countryId/boundaries` | Met en file un ré-import forcé des frontières uniquement |
| | `POST /v1/admin/geo/routing-rebuild` | Met en file `REBUILD_ROUTING` (tous pays, tous profils) |
| | `POST /v1/admin/geo/tiles-build` | Met en file `BUILD_TILES` (tous pays) |
| [`GeoJobsController`](../../src/geo-ops/controllers/geo-jobs.controller.ts) | `GET /v1/admin/geo/jobs` | Liste les jobs (`?countryId`, `?type`, `?status`, `?limit`) |
| | `GET /v1/admin/geo/jobs/active` | Jobs actifs (`PENDING` / `RUNNING`) |
| | `GET /v1/admin/geo/jobs/:jobId` | Détail complet (étapes, stats, journaux) |
| | `POST /v1/admin/geo/jobs/:jobId/cancel` | Annule un job `PENDING` |
| [`GeoCustomPlacesController`](../../src/geo-ops/controllers/geo-custom-places.controller.ts) | `POST /v1/admin/geo/places` | Upsert jusqu'à 500 Custom Places (`source=CUSTOM`) |
| | `DELETE /v1/admin/geo/places/:externalId` | Supprime un Custom Place par `externalId` |
| [`GeoRoutingController`](../../src/geo-ops/controllers/geo-routing.controller.ts) | `POST /v1/admin/geo/routing/traffic-speeds` | Écrit `data/osrm/traffic-overrides.csv` (max 100 000 segments) + `refresh` (application rapide) ou `rebuild` optionnel |

---

[← 09. Cartes, Tuiles, Statiques SVG/PNG/WebP & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) | [Accueil](./README.md) | [12. CLI oam, Doctor & Runbooks →](./12-cli-oam-et-operations.md)
