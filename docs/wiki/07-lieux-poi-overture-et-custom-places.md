[Accueil](./README.md) › [06. Géocodage, Recherche & Géographie](./06-geocodage-recherche-et-geographie.md) › **07. Lieux (POI), Overture, Custom Places & Horaires**

# 07 — Lieux (POI), Classification OSM, Overture Maps, Custom Places & Horaires

Ce chapitre couvre l'ensemble du cycle de vie des **Points d'Intérêt (`places`)** : la lecture publique (`/v1/places*`), l'évaluation temps réel des horaires d'ouverture, l'ingestion OpenStreetMap via `osmium`, l'importateur **Overture Maps Places** et l'API **Custom Places (BYO)**.

---

## 1. Endpoints publics des Lieux (`scope: places`)

Implémentés dans [`PublicPlacesController`](../../src/public-api/controllers/places.controller.ts) et [`PublicPlacesService`](../../src/public-api/public-places.service.ts) :

| Méthode & Route | Description | Paramètres principaux |
| :--- | :--- | :--- |
| `GET /v1/places` | Collection unifiée composable (remplace `/nearby` et `/search` séparés) | `country`, `area` (inclut descendantes via `ltree <@`), `locality`, `category` (slug ou id), `q`, `near` (`lat,lng`), `radius` (défaut `5000` m, max `50000` m, exige `near`), `bbox` (`w,s,e,n`), `openNow=true`, `limit`, `cursor`. Tri : distance avec `near`, sinon pertinence du nom avec `q`, sinon identifiant. Cache Redis 60 s |
| `POST /v1/places/along-route` | Recherche de POI dans un corridor le long d'un itinéraire | Body `{ route: GeoJSON LineString (2..1000 pts [lng,lat]), bufferMeters (25..5000, défaut 300), category?, q?, openNow?, limit? }` |
| `POST /v1/places/aggregate` | Compte les lieux par catégorie dans une zone, sans les renvoyer (coût `5`) | Body `{ polygon: GeoJSON Polygon (1000 points max) }` **ou** `{ center: { latitude, longitude }, radiusMeters (1..50000, défaut 5000) }`, plus `categories?` (slugs). Renvoie `{ total, categories: [{ slug, name, count }] }` |
| `GET /v1/places/categories` | Liste les catégories actives triées par `sortOrder` (cache Redis 120 s `oam:public:categories`) | — |
| `GET /v1/places/:idOrSlug` | Fiche détaillée d'un lieu appartenant à un pays `READY` | `:idOrSlug` (`n123`, `w456`, `ov:...`, `custom:...`) |

### Exemple `POST /v1/places/along-route`
```bash
curl -X POST http://localhost:3000/v1/places/along-route \
  -H "Content-Type: application/json" \
  -d '{
    "route": {
      "type": "LineString",
      "coordinates": [[-8.0028, 12.6392], [-7.9850, 12.6480]]
    },
    "bufferMeters": 400,
    "category": "station-service",
    "openNow": true,
    "limit": 10
  }'
```

### Architecture de requête & Sérialisation ([`src/public-api/places/`](../../src/public-api/places/))
- **Requête en 2 temps (`hydratePlacePage`)** : la requête SQL spatiale ([`place-search.query.ts`](../../src/public-api/places/place-search.query.ts)) ne remonte que `(id, distance)` sur `limit + 1` lignes pour calculer `nextCursor`, puis Prisma hydrate les champs complets uniquement pour la page retenue ([`place-hydrate.ts`](../../src/public-api/places/place-hydrate.ts)).
- **Filtre corridor (`listPlacesAlongRoute`)** : construit la géométrie `ST_GeomFromGeoJSON` castée en `geography` et filtre par `ST_DWithin(p.location, route.geog, bufferMeters)`.
- **Sérialisation stricte ([`place.serializer.ts`](../../src/public-api/serializers/place.serializer.ts))** : expose `id`, `name`, `location`, `address`, `category`, `contact`, `openingHours`, `isOpenNow`, `geo` (`country`, `area`, `locality`), `osm` (`{ type, id, url }` ou `null` pour Overture/Custom), `tags`, `distanceMeters?`, `updatedAt`.

---

## 2. Évaluateur d'horaires `opening_hours` (`opening-hours.ts`)

Implémenté sans dépendance dans [`src/public-api/places/opening-hours.ts`](../../src/public-api/places/opening-hours.ts) et invoqué par `serializePlace()` en utilisant le **fuseau horaire IANA du pays** (`row.country.timezone`) :

- **Formats supportés** :
  - `24/7`
  - Listes et plages de jours : `Mo-Fr`, `Mo-Sa`, `Sa,Su`, y compris les plages bouclant sur la semaine (`Fr-Mo`)
  - Plages horaires multiples : `08:00-13:00, 15:00-20:00`
  - **Plages nocturnes traversant minuit** : ex. `18:00-02:00` (vérifie à la fois le jour courant `minutes >= start` et la veille `minutes < end`)
  - Règles `off` / `closed` et règles multiples séparées par `;` (la dernière règle applicable l'emporte selon la spécification OSM).
- **Gestion de l'incertitude** : les règles contenant `PH`, `SH`, `sunrise`, `sunset` ou des expressions non déterministes renvoient `null` (et jamais un faux positif).
- **Filtrage `?openNow=true`** ([`PublicPlacesService.list`](../../src/public-api/public-places.service.ts#L49-L62)) : élargit la fenêtre SQL (`min(limit * 3, 150)`) puis ne retient que les lieux où `isOpenNow === true`.

---

## 3. Pipeline d'import et de classification OpenStreetMap (`src/sync/`)

### Extraction streaming C++ ([`osmium-export.ts`](../../src/sync/pbf/osmium-export.ts), [`features.ts`](../../src/sync/pbf/features.ts))
Reconstruire la géométrie des polygones/bâtiments depuis un `.osm.pbf` exige un index `node_id → coordonnées` de dizaines de millions de nœuds (impossible en RAM Node.js sur de grands pays comme le Nigeria).
[`PbfPlacesEngine`](../../src/geo-ops/engines/pbf-places.engine.ts) délègue donc à `osmium` :
1. `osmium tags-filter <extract> nwr/<selector>... -o <filtered.osm.pbf>` (`nwr/` capture nœuds, ways/bâtiments et relations).
2. `osmium export <filtered> -f geojsonseq -u type_id -o <places.geojsonseq>` : résout les géométries sur disque en C++ et émet du GeoJSON ligne par ligne.
3. `readFeatures()` lit le `.geojsonseq` à **mémoire constante** via `readline`.
4. [`prepareFeature()`](../../src/geo-ops/engines/places/place-feature.ts) accepte `Point`, `Polygon`, `MultiPolygon` et `LineString` (ways fermés), calcule le centroïde représentatif et décode les identifiants libosmium (`n*`, `w*`, `r*` et aires `a*` paires/impaires via `BigInt` dans [`features.ts`](../../src/sync/pbf/features.ts)).

### Les 5 règles du classifieur ([`classify-osm-element.ts`](../../src/sync/places/classify-osm-element.ts))
Chaque élément possédant un nom exploitable (≥ 2 caractères dans `name`, `name:fr`, `name:en` ou `brand`) passe par 5 règles strictement ordonnées :
1. **Exclusions de bruit** ([`classification-filters.ts`](../../src/sync/places/classification-filters.ts)) : rejette (`null`) `amenity:bench`, `waste_basket`, `waste_disposal`, `drinking_water`, `water_point`, `fountain`, `toilets`, `shelter`, `grave_yard`, `hunting_stand`, `telephone`, `parking_space`.
2. **Priorité lieux de culte + désambiguïsation** : détecte `amenity=place_of_worship`, `religion=muslim|christian`, ou mots-clés (`mosque`, `misiri`, `jumu`, `zaouia`, `eglise`, `paroisse`, `cathedrale`, `chapelle`, `temple`), tout en reclassant une *« Pharmacie de la Mosquée »* en `pharmacie` ou une *« École de la Mission »* en `education-ecole`.
3. **Mappage direct de tags OSM** ([`osm-category-tags.ts`](../../src/sync/places/osm-category-tags.ts), `osm-tags-daily.ts`, `osm-tags-services.ts`) : associe les tags OSM aux 18 slugs.
4. **Analyse sémantique par mots-clés dans le nom** (`NAME_KEYWORD_RULES`, `name-rules-civic.ts`, `name-rules-everyday.ts`, `name-rules-services.ts`) : capture les CSCOM, dépôts pharmaceutiques, boutiques, kiosques, garages dont les tags OSM sont incomplets.
5. **Tags génériques restants** : `shop=*` → `boutique-kiosque`, `craft=*` → `garage-reparation` ; sinon `null` (rejet propre).

### Nettoyage, géolocalisation par lots & écriture idempotente
- **`primaryOsmKey`** ([`prepared-place.ts`](../../src/sync/places/prepared-place.ts)) : extrait le tag primaire selon l'ordre `aeroway`, `amenity`, `shop`, `healthcare`, `tourism`, `office`, `leisure`, `craft`, `emergency`, `historic`, `man_made`, `building`.
- **Téléphones** ([`phone-number.ts`](../../src/sync/places/phone-number.ts)) : nettoie et formate les numéros à 8 chiffres / préfixe `223` (`+223 XX XX XX XX`) ou préserve les formats internationaux `>= 8` chiffres.
- **Point chaud — `resolveGeoBatch()`** ([`place-geo-batch.ts`](../../src/sync/places/place-geo-batch.ts)) : résout le rattachement (`adminAreaId` via `admin_area_parts` + `localityId` par `COALESCE` séparant `localities_boundary_gist` et `localities_center_gist` sans `OR`, filtré par `countryId`) pour **500 lieux en une seule requête SQL** (`VALUES ...`).
- **Écriture & filtrage frontière (`upsertPlaceBatch` dans [`place-batch-upsert.ts`](../../src/sync/places/place-batch-upsert.ts))** :
  - Vérifie `v.admin_area_id IS NOT NULL` avant de tester `ST_Covers(c.boundary, v.location::geometry)` afin d'éviter la ré-évaluation du polygone ADM0 non subdivisé pour les points déjà rattachés à une aire administrative du pays.
  - `ON CONFLICT (id) DO UPDATE` assure l'idempotence totale.
  - À la fin d'un run sans échec (`outcome.failed === 0`), [`deleteStalePlaces`](../../src/sync/places/place-batch-upsert.ts#L103-L115) supprime uniquement les lignes de ce pays ayant `source = 'OSM'` et `syncedAt < runStartedAt` — **préservant intactes les données `OVERTURE` et `CUSTOM`**.

---

## 4. Importateur Overture Maps Places (`OverturePlacesEngine`)

Implémenté dans [`src/geo-ops/engines/overture-places.engine.ts`](../../src/geo-ops/engines/overture-places.engine.ts) et mappé par [`overture-category-map.ts`](../../src/geo-ops/engines/overture-category-map.ts), accessible via :
```bash
oam import-overture ml --file /data/overture-mali-places.geojsonseq
```
- **Streaming** : lit des fichiers GeoJSON / GeoJSONSeq (`Point`) par lots de `BATCH_SIZE = 300`.
- **Identifiant & Source** : `id = 'ov:<id>'`, `source = 'OVERTURE'`, `osmKey = 'overture=<primaryCategory>'`.
- **Déduplication anti-doublon contre OSM (`indexesWithOsmTwin`)** : avant d'insérer un lot de lieux Overture, vérifie en une seule requête SQL, pour chacun, s'il existe déjà un lieu `source = 'OSM'` dans un rayon de **50 m** (`ST_DWithin`) dont la similarité trigramme normalisée est `>= 0.6` (`similarity(p."nameNormalized", lower(immutable_unaccent(name))) >= 0.6`). Si oui, l'élément Overture est compté dans `deduped` et ignoré afin qu'**OSM garde toujours la priorité**.
- **Purge isolée** : en fin d'import, `deleteStalePlaces(..., 'OVERTURE')` nettoie uniquement les anciens lieux Overture absents du nouveau fichier.

---

## 5. Custom Places / BYO Data (`CustomPlacesService`)

Pour ingérer des points propriétaires (entrepôts, agences, points relais, livreurs, marchands) sans modifier OpenStreetMap :
- **Contrôleur** : [`GeoCustomPlacesController`](../../src/geo-ops/controllers/geo-custom-places.controller.ts) sous `/v1/admin/geo/places` (protégé par `OAM_ADMIN_TOKEN`).
- **Service** : [`CustomPlacesService`](../../src/geo-ops/places/custom-places.service.ts).
- **Endpoints** :
  - `POST /v1/admin/geo/places` : insère ou met à jour jusqu'à **500** lieux par requête (`{ country: "ML", items: [{ externalId, name, latitude, longitude, categorySlug?, address?, phone?, website?, openingHours?, tags? }] }`).
  - `DELETE /v1/admin/geo/places/:externalId` : supprime un lieu custom par `externalId` (en vérifiant `source = 'CUSTOM'`).
- **Rattachement automatique & persistance** : chaque lieu reçoit l'id `custom:<externalId>`, résout automatiquement son `adminAreaId` et `localityId` via `resolveGeoBatch()`, devient immédiatement interrogeable dans `/v1/places` et `/v1/search`, et **survit à tous les ré-imports OSM et Overture**.

---

## 6. Importateur de bâtiments, opt-in (`BuildingImportService`)

Implémenté dans [`src/geo-ops/buildings/`](../../src/geo-ops/buildings/building-import.service.ts). Aucun import de pays ne le lance : sans cette commande, la table `buildings` reste vide et le profil VPS Light ne change pas.

```bash
oam import-buildings sn --file /data/google-sn.csv.gz
oam import-buildings ml --file /data/overture-ml-buildings.geojsonseq
```

| Source | Fichier attendu | Licence |
| :--- | :--- | :--- |
| [Google Open Buildings](https://sites.research.google/gr/open-buildings/) | `.csv` ou `.csv.gz` « polygons » (les fichiers « points » n'ont pas d'emprise : refusés) | CC BY 4.0 ou ODbL, au choix |
| [Overture Buildings](https://docs.overturemaps.org/guides/buildings/) | GeoJSONSeq, ou GeoJSON avec un objet par ligne ; `.gz` accepté. Le GeoParquet doit être converti avant | ODbL |

- **Google ne couvre pas tous les pays** : il écarte les zones de conflit. Six pays d'Afrique manquent à [sa liste](https://sites.research.google/gr/open-buildings/) (v3, consultée en décembre 2026) : Angola, Libye, Mali, Maroc, Soudan du Sud et Tchad. Un fichier dont la grille recouvre le Mali n'y apporte que quelques bâtiments de frontière. Pour ces pays, utiliser Overture.
- **Plusieurs fichiers par pays** : Google découpe par cellule de grille. Un import **ajoute** donc à l'existant, et relancer le même fichier ne crée aucun doublon.
- **`--replace`** repart du seul fichier donné : les bâtiments qu'il ne contient pas sont supprimés, une fois le fichier lu jusqu'au bout. Un fichier tronqué, absent ou sans bâtiment du pays ne supprime rien.
- **Une seule source par pays** : Overture inclut déjà les bâtiments de Google, les deux ensemble dessineraient chaque maison deux fois. Changer de source exige `--replace`.
- **Filtrage** : seuls les bâtiments dont le centre est dans le pays sont écrits ; une géométrie inexploitable est comptée (`invalid`) sans arrêter l'import. Le pays doit déjà avoir ses frontières (`oam import <code>`).
- **Ordre de grandeur** : 441 000 bâtiments en 79 s et 179 Mo (poste de développement). Un pays entier en compte plusieurs millions : prévoir le disque.
- **Lecture** : `GET /v1/buildings` et `GET /v1/geocode/reverse?includeBuilding=true` ([06](./06-geocodage-recherche-et-geographie.md)). Le bloc `attribution` de la réponse crédite la source.

---

[← 06. Géocodage, Recherche & Géographie](./06-geocodage-recherche-et-geographie.md) | [Accueil](./README.md) | [08. Routage, Navigation & OSRM →](./08-routage-navigation-osrm.md)
