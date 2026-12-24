[Accueil](./README.md) › [08. Routage, Navigation & OSRM](./08-routage-navigation-osrm.md) › **09. Cartes, Tuiles, Statiques SVG/PNG/WebP & Offline**

# 09 — Cartes Vectorielles, PMTiles, Styles MapLibre, Cartes Statiques SVG & Packs Hors-Ligne

OpenAfricaMaps héberge l'intégralité de sa pile cartographique sans dépendance runtime externe : tuiles vectorielles PMTiles, overlay PostGIS des limites administratives, styles MapLibre multilingues, rendu SVG côté serveur, polices Noto couvrant les écritures africaines, sprites 1x/2x et packs hors-ligne téléchargeables par plages HTTP.

---

## 1. Endpoints Cartes, Tuiles & Packs Hors-Ligne

| Méthode & Route | Scope | Rôle & Comportement |
| :--- | :--- | :--- |
| `GET /v1/maps/styles` | `styles` | Liste les styles compatibles avec le basemap actif (`light`/`dark` pour `oam`, ou 5 styles pour `protomaps`) |
| `GET /v1/maps/metadata` | `styles` | URLs bas niveau (`basemap`, `overlay`, `glyphs`, `sprites`, `coverage`, `maxzoom`, `bbox`) |
| `GET /v1/maps/styles/:id` | `styles` | Retourne le `style.json` MapLibre prêt pour `new maplibregl.Map({ style })`. Accepte `?lang=fr` et propage `?key=` si authentifié (`Cache-Control: max-age=300`) |
| `GET /v1/maps/static` | `styles` | Rendu SVG instantané (`image/svg+xml`) depuis le PMTiles actif avec `center` *(requis)*, `zoom` (0..18, défaut `13`), `size` (64..1280, défaut `600x400`), `theme` (`light \| dark`), `markers` (max 50 `lat,lng[,color[,label]]`), `path` (max 200 pts `;`) |
| `GET /v1/tiles/basemap.pmtiles` | `tiles` | Archive PMTiles brute avec support `Accept-Ranges: bytes`, `206 Partial Content`, `416`, `ETag` / `304` |
| `GET /v1/tiles/basemap/:z/:x/:y(.pbf)` | `tiles` | Tuile vectorielle du fond de carte (max zoom `14` pour `oam`, `15` pour `protomaps`), `ETag` `304`, `204` si tuile vide, gzip asynchrone si `Accept-Encoding: gzip` |
| `GET /v1/tiles/admin/:z/:x/:y(.pbf)` | `tiles` | Tuile vectorielle `admin_area` générée par PostGIS (`admin_area_tiles`), mise en cache LRU + Redis (3600 s) |
| `GET /v1/offline/packs` | `offline` | Liste les packs hors-ligne disponibles dans `data/offline/*.meta.json` avec leurs URL de téléchargement (`downloadUrl` pour la carte, `searchUrl` pour la recherche) |
| `GET /v1/offline/packs/:id/download` | `offline` | Télécharge `<id>.pmtiles` avec support `ETag` SHA-256 (`304`) et `Range` HTTP (`206 Partial Content`) |
| `GET /v1/offline/packs/:id/search` | `offline` | Télécharge `<id>.search.sqlite` (recherche hors ligne) avec le même support `ETag` / `Range` ; `404` si le pack n'a pas de base de recherche |

---

## 2. Les 2 fournisseurs de fond de carte (`oam` vs `protomaps`)

Configuré par `OAM_BASEMAP_PROVIDER` ([`basemap-meta.ts`](../../src/tools/basemap-meta.ts), [`tiles.pipeline.ts`](../../src/geo-ops/pipeline/tiles.pipeline.ts)) :

| Critère | `protomaps` *(défaut VPS Light)* | `oam` (Planetiler) |
| :--- | :--- | :--- |
| **Outil de build** | `go-pmtiles` `1.31.2` (`pmtiles extract`) | Planetiler `0.11.2` (Java 21, heap `OAM_PLANETILER_MEMORY=2g`) |
| **Source** | Build quotidien mondial Protomaps (~140 Go lus en HTTP Range sur `bbox` pays + marge `0.5°` ≈ 55 km) | Extraits `.osm.pbf` locaux fusionnés par `osmium merge` + ~1,5 Go sources Planetiler (`data/sources`, téléchargées une fois) |
| **Schéma & Zoom** | `protomaps-v4`, `maxzoom: 15` (schéma v4.x vérifié par `pickBuild`) | `openmaptiles`, `maxzoom: 14` |
| **Styles générés** | `light`, `dark`, `white`, `grayscale`, `black` (`@protomaps/basemaps` 5.7.2) | `light`, `dark` (alias rétrocompatibles `standard→light`, `black→dark`) |
| **Indépendance réseau** | Contacte Protomaps uniquement lors de `BUILD_TILES` ; skippe le build si `samePlan` est déjà servi | 100 % autonome une fois `data/sources` en place |

### Mécanisme de sécurité `meta.json` et repli garanti (`buildWithFallback`)
Parce que les schémas `openmaptiles` et `protomaps-v4` ne sont pas interchangeables, chaque build écrit [`meta.json`](../../src/tools/basemap-meta.ts) à côté de `basemap.pmtiles`. L'API lit ce fichier pour exposer uniquement les styles compatibles et renvoyer une `404` explicite si un client demande un style incompatible ([`maps.service.ts#L134-L146`](../../src/public-api/maps/maps.service.ts#L134-L146)).

```mermaid
flowchart TD
  Start["BUILD_TILES (OAM_BASEMAP_PROVIDER)"] --> Check{"Provider ?"}
  Check -->|oam| OAM["osmium merge -> Planetiler -> meta.json (oam)"]
  Check -->|protomaps| TryProto["planProtomapsExtract + pmtiles extract"]
  TryProto -->|Succès ou même plan| Done["Publication atomique data/tiles/current"]
  TryProto -->|Échec réseau / schéma| HasServed{"Basemap déjà en service ?"}
  HasServed -->|Oui| Keep["Conserve basemap actif et marque le job FAILED"]
  HasServed -->|Non| Fallback["Repli automatique vers build Planetiler (oam)"]
  OAM --> Done
  Fallback --> Done
```

---

## 3. Service des tuiles PMTiles, PostGIS & Compression (`BasemapReader` & `MapsService`)

- **Basculement à chaud sans redémarrage ([`BasemapReader`](../../src/public-api/maps/basemap.reader.ts))** :
  - Relit `data/tiles/current` toutes les **15 s** (`REFRESH_MS`).
  - Lorsqu'une nouvelle version apparaît, ouvre le nouveau fichier `PMTiles` et son `meta.json`, bascule le pointeur interne et diffère de **30 s** la fermeture de l'ancien descripteur de fichier pour laisser les lectures en vol se terminer proprement.
- **Double cache des tuiles administratives ([`MapsService.adminTile`](../../src/public-api/maps/maps.service.ts#L197-L227))** :
  1. **LRU en mémoire** (`adminTileLru`, max **500** tuiles) : rafraîchit la position LRU à chaque hit.
  2. **Redis** (`oam:tiles:admin:<z>:<x>:<y>`, TTL **3600 s**, encodé en Base64 ou `""` pour tuile vide).
  3. **PostGIS** (`SELECT admin_area_tiles(z, x, y)`).
- **Compression & HTTP Cache ([`tiles.controller.ts#L213-L233`](../../src/public-api/controllers/tiles.controller.ts#L213-L233))** :
  - `sendTile` utilise `gzipAsync` (asynchrone, ne bloque pas l'event loop Node) lorsque `Accept-Encoding` contient `gzip`, renvoie `204 No Content` si la tuile est vide, et `304 Not Modified` si `If-None-Match` correspond à `"<version>"`.

---

## 4. Styles MapLibre (`basemap-style.ts` & `protomaps-style.ts`)

- **Cascade d'étiquettes multilingues (`nameField`)** :
  - Avec `?lang=fr` : `['coalesce', ['get', 'name:fr'], ['get', 'name'], ['get', 'name:latin']]`.
  - Sans `lang` : `['coalesce', ['get', 'name'], ['get', 'name:latin']]`.
  - Utilise exclusivement `Noto Sans Regular` et `Noto Sans Medium` sur les libellés (car `Italic` ne couvre pas l'arabe ni l'éthiopien sur certains glyphes).
- **Double source dans les styles vectoriels (`basemapSources`)** :
  - `basemap` → `/v1/tiles/basemap/{z}/{x}/{y}.pbf`
  - `oam` → `/v1/tiles/admin/{z}/{x}/{y}.pbf` (affiche `admin_area` niveau `>= 2` en tirets à partir de `z >= 7`, inséré juste après `boundaries` dans les styles Protomaps).
- **Injection de clé API (`withKey`)** : si le client s'est authentifié avec une clé, `?key=<clé>` est automatiquement ajouté aux URLs des sources vectorielles afin que MapLibre charge les tuiles directement sans configuration supplémentaire.

---

## 5. Static Maps SVG, PNG & WebP ([`mvt-decoder.ts`](../../src/public-api/maps/mvt-decoder.ts), [`static-map.renderer.ts`](../../src/public-api/maps/static-map.renderer.ts) & [`static-map.raster.ts`](../../src/public-api/maps/static-map.raster.ts))

Pour générer une vignette cartographique instantanée (`GET /v1/maps/static`) sans Chrome headless ni Mapnik, en **SVG** pour le web ou en **PNG / WebP** pour les aperçus WhatsApp / Open Graph, emails et reçus PDF :

1. **Décodeur Protobuf MVT v2 zéro-dépendance ([`mvt-decoder.ts`](../../src/public-api/maps/mvt-decoder.ts))** :
   - Décompresse automatiquement si entête gzip (`0x1f 0x8b`), lit les varints 32/64 bits, décode ZigZag (`unzigzag32`/`unzigzag64`), réinterprète les commandes géométriques MVT (`MoveTo=1`, `LineTo=2`, `ClosePath=7`), résout clés/valeurs des tags et renvoie `{ layers: [{ name, version, extent, features }] }`.
2. **Moteur de rendu SVG ([`static-map.renderer.ts`](../../src/public-api/maps/static-map.renderer.ts))** :
   - Calcule la grille de tuiles couvrant le viewport `(width, height)` via `visibleTilesForViewport` et la projection Web Mercator (`latLngToWorldPx`).
   - Récupère et décode les tuiles en parallèle depuis `BasemapReader`, puis les empile dans l'ordre cartographique :
     1. Fond (`background`) → `earth` → parcs (`park`/`forest`/`wood`/`grass`) → `water` (`fill-rule="evenodd"`) → `building` → routes (`highway` 3,4 px, `major_road` 2,2 px, `minor` 1,3 px) → jusqu'à **18 labels** `places` avec halo → polyline `path` → marqueurs en goutte avec étiquette 3 car. → cartouche d'attribution `© OpenAfricaMaps · © OpenStreetMap`.
   - **Sécurité anti-XSS SVG** : `sanitizeMarkerColor()` n'accepte que hex `#RGB..#RGBA` ou 9 couleurs nommées sûres ; `escapeXml()` échappe `& < > " '` sur tous les labels et noms de lieux.
3. **Rasterisation PNG / WebP Haute Densité ([`static-map.raster.ts`](../../src/public-api/maps/static-map.raster.ts), [`maps.service.ts#L323-L404`](../../src/public-api/maps/maps.service.ts#L323-L404))** :
   - Paramètres de requête : `format=svg|png|webp` (défaut `svg`), `scale=1|2` (rétine HiDPI, dimension maximale plafonnée à **`2560 px`**), `quality=10..100` (défaut **`85`** pour WebP).
   - Conversion SVG → PNG/WebP exécutée par **`sharp`** (`density: 72 * scale`), accompagnée d'un `ETag: "sm-<sha256>"` (`304 Not Modified`), `Cache-Control: public, max-age=300` et d'une mise en cache Redis (`oam:static-map:<digest>`, TTL **300 s**).

---

## 6. Assets statiques auto-hébergés (`/static/maps/`)

Servis depuis `assets/maps/` avec `maxAge: '30d'` ([`assets/maps/README.md`](../../assets/maps/README.md)), issus de `protomaps/basemaps-assets` (commit épinglé `028c18f7`) :

- **Polices Noto Sans (`Regular`, `Medium`, `Italic`, licence SIL OFL 1.1)** — **22 plages Unicode** sélectionnées pour couvrir toutes les écritures africaines :
  - Latin & Latin étendu A/B/C/D/E + IPA (`0-1023`, `7680-7935`, `11264-11775`, `42240-43007`) : Bambara, Wolof, Hausa (`ŋ, ɲ, ɓ, ɗ`), IPA (`ɛ, ɔ`), Yoruba, Igbo, Ewe.
  - Arabe, Ajami, Formes de présentation A/B & N'Ko (`1536-2303`, `64256-65279`).
  - Éthiopien / Guèze & suppléments (`4608-5119`, `11264-11775`, `43776-44031`) : Amharique, Tigrinya, Oromo.
  - Tifinagh & Copte (`11264-11775`).
  - Vaï & Bamum (`42240-43007`).
  - Ponctuation & symboles monétaires (`8192-8703`).
- **Spritesheet 1x et 2x (`sprites/`)** :
  - `sprites/oam/{light,dark}{,@2x}.{json,png}` : icônes POI OAM (`hospital`, `pharmacy`, `fuel`, `restaurant`, `school`, `bank`, `hotel`, `airport`, `place_of_worship`, `market`, `shop`).
  - `sprites/protomaps/{light,dark,white,grayscale,black}{,@2x}.{json,png}` : sprites Protomaps v4.

---

## 7. Packs hors-ligne PMTiles + SQLite (`OfflinePackBuilder` & `OfflinePacksService`)

1. **Construction côté worker/CLI ([`offline-pack.builder.ts`](../../src/geo-ops/offline/offline-pack.builder.ts))** :
   - `oam offline-pack bamako --bbox -8.1,12.5,-7.9,12.7 --maxzoom 14 --name "Bamako Metro" --country ML`
   - Extrait le rectangle depuis le basemap actif (`data/tiles/current`) via `pmtiles extract` vers `data/offline/<id>.pmtiles`.
   - Écrit les localités, rues et lieux des pays `READY` situés dans la `bbox` dans `data/offline/<id>.search.sqlite` ([`search-entries.query.ts`](../../src/geo-ops/offline/search-entries.query.ts) lit PostGIS par lots via un curseur en lecture seule, [`search-database.ts`](../../src/geo-ops/offline/search-database.ts) écrit le fichier avec le module natif `node:sqlite`, Node ≥ 22.13).
   - Calcule la taille en octets et l'empreinte **SHA-256** des deux fichiers et les consigne dans `data/offline/<id>.meta.json` (bloc `search` pour la base SQLite).
   - Tout est construit sous des noms temporaires puis renommé, les métadonnées en dernier : si une étape échoue, la version précédente du pack reste intacte.
   - Validation stricte : `id` `^[a-z0-9][a-z0-9-]{0,63}$`, bbox WGS84 valide (`west < east`, `south < north`), `maxzoom` `0..16`.
2. **Distribution côté API ([`offline.controller.ts`](../../src/public-api/controllers/offline.controller.ts), [`offline-packs.service.ts`](../../src/public-api/offline/offline-packs.service.ts))** :
   - `GET /v1/offline/packs` expose chaque pack avec son `sha256`, `sizeBytes`, `bbox` et `downloadUrl`, plus `search` (`fileName`, `sizeBytes`, `sha256`, `schemaVersion`, `counts`) et `searchUrl`. Ces deux champs sont absents des packs construits avant l'ajout de la recherche hors ligne : relancer `oam offline-pack` les complète.
   - `GET /v1/offline/packs/:id/download` et `GET /v1/offline/packs/:id/search` permettent aux applications mobiles de reprendre un téléchargement interrompu grâce au support natif `Range: bytes=start-end` (`206 Partial Content`) et `If-None-Match` (`304`). Envoyer `If-Range: <etag>` à la reprise : si le pack a été reconstruit entre-temps, le fichier complet est renvoyé (`200`) au lieu d'un mélange de deux versions.

### Base de recherche hors ligne (`<id>.search.sqlite`)

Fichier SQLite autonome, à ouvrir en **lecture seule**. Le schéma est un contrat public : `PRAGMA user_version` (identique à `search.schemaVersion` dans l'API) vaut `1` et augmente à chaque changement incompatible.

> [!IMPORTANT]
> Le lecteur doit embarquer un SQLite compilé avec **FTS5** et **R-Tree** (version 3.35 ou plus pour les requêtes ci-dessous). Celui fourni par Android ne garantit pas FTS5 : côté mobile, embarquer sa propre bibliothèque SQLite plutôt que d'utiliser celle du système.

| Table | Contenu |
| :--- | :--- |
| `metadata` | Couples `key` / `value` : `schema_version`, `pack_id`, `bbox` (`w,s,e,n`), `created_at`, `attribution`, `localities`, `streets`, `places` |
| `entries` | Une ligne par localité, rue ou lieu (colonnes ci-dessous) |
| `entries_fts` | Index FTS5 sur `name`, `aliases`, `search_extra` ; `rowid` = `entries.id` |
| `entries_rtree` | Index R-Tree `id`, `min_lng`, `max_lng`, `min_lat`, `max_lat` ; `id` = `entries.id` |

| Colonne de `entries` | Rôle |
| :--- | :--- |
| `id` | Clé interne au fichier, change à chaque construction |
| `kind` | `locality`, `street` ou `place` |
| `importance` | Poids dans la recherche textuelle : `5` `city`, `4` `town`, `3` `suburb` ou `village`, `2` autre localité, `1` rue ou lieu |
| `source_id` | Identifiant de l'entité dans l'API publique (`n123`, `w456`…) |
| `name` | Nom à afficher |
| `aliases` | Autres noms d'une localité issus de `geo_names`, un par ligne (`NULL` si aucun) |
| `search_extra` | Graphies réservées à la recherche, à ne pas afficher : formes de `nameNormalized` que FTS5 ne déduit pas seul (`Bɛlɛdugu` → `beledugu`) |
| `category` | Localité : `city`, `town`, `village`… · Rue : classe OSM (`primary`, `residential`…) · Lieu : slug de catégorie (`pharmacie`, `sante-clinique`…) |
| `osm_tag` | Tag OSM principal d'un lieu, ex. `amenity=pharmacy` |
| `area` | Quartier ou zone administrative, pour l'affichage |
| `country` | Code ISO du pays (`ML`) |
| `address`, `phone`, `opening_hours` | Détails d'un lieu, si connus |
| `lat`, `lng` | Position. Pour une rue : le milieu de son plus long tronçon dans le pack |

Une rue occupe **une ligne par tronçon OSM** : la requête ci-dessous les regroupe et garde le plus proche, comme `/v1/search`.

**Recherche textuelle.** La casse et les accents sont ignorés dans l'index comme dans la requête : aucune normalisation côté client. Mettre chaque mot saisi entre guillemets (en doublant ceux qu'il contient) et ajouter `*` au dernier pour l'autocomplétion : `hôpital gab` → `"hôpital" "gab"*`. Ne pas exécuter de requête si la saisie est vide.

```sql
-- :query  "hôpital" "gab"*      :lat, :lng  position de l'utilisateur
-- :cos    cos(latitude), calculé par l'application
WITH hits AS MATERIALIZED (
  SELECT e.*, f.rank * e.importance AS score,
         (e.lat - :lat) * (e.lat - :lat)
       + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
    FROM entries_fts AS f
    JOIN entries AS e ON e.id = f.rowid
   WHERE entries_fts MATCH :query
   ORDER BY score            -- négatif : le plus petit est le meilleur
   LIMIT 200
)
SELECT kind, source_id, name, area, category, lat, lng, min(d2) AS d2
  FROM hits
 GROUP BY CASE kind WHEN 'street' THEN name ELSE id END
 ORDER BY score, d2
 LIMIT 20;
```

**Lieux les plus proches.** Le R-Tree limite le calcul à une fenêtre autour du point. S'il y a trop peu de résultats, doubler `:dlat` et `:dlng` et recommencer.

```sql
-- Fenêtre de 2 km : :dlat = 2 / 111.32   :dlng = :dlat / :cos
SELECT e.source_id, e.name, e.area, e.lat, e.lng,
       (e.lat - :lat) * (e.lat - :lat)
     + (e.lng - :lng) * :cos * (e.lng - :lng) * :cos AS d2
  FROM entries_rtree AS r
  JOIN entries AS e ON e.id = r.id
 WHERE r.max_lng >= :lng - :dlng AND r.min_lng <= :lng + :dlng
   AND r.max_lat >= :lat - :dlat AND r.min_lat <= :lat + :dlat
   AND e.kind = 'place' AND e.category = 'pharmacie'
 ORDER BY d2
 LIMIT 20;
```

Dans les deux cas, la distance en mètres vaut environ `sqrt(d2) * 111320`.

**Entités visibles à l'écran.** Même jointure, avec les bords de la carte pour bornes ; une rue ressort dès que son emprise touche la vue.

Ordre de grandeur : 2,1 Mo pour le Grand Bamako (10 732 entrées), 9,5 Mo pour tout le Mali (45 884 entrées).

---

[← 08. Routage, Navigation & OSRM](./08-routage-navigation-osrm.md) | [Accueil](./README.md) | [11. Pipeline d'Import (geo-ops) & Catalogue Afrique →](./11-pipeline-import-geo-ops-et-catalogue-afrique.md)
