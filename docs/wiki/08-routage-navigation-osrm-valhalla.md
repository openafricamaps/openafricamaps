[Accueil](./README.md) › [07. Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) › **08. Routage, Navigation, OSRM & Valhalla**

# 08 — Routage Multimodal, Navigation Vocale, OSRM & Valhalla

OpenAfricaMaps expose 8 endpoints de calcul d'itinéraires et d'analyse réseau sous un **contrat public agnostique du moteur** ([`routing.types.ts`](../../src/public-api/routing/routing.types.ts), [`routing-operations.types.ts`](../../src/public-api/routing/routing-operations.types.ts)), permettant d'opérer **OSRM**, **Valhalla**, ou les deux en mode `auto`.

---

## 1. Endpoints publics de Routage (`scope: routing`)

| Méthode & Route | Coût | Limites & Paramètres clés |
| :--- |---:| :--- |
| `GET \| POST /v1/directions` | `1` | `GET`: `from`, `to`. `POST`: `waypoints` (`2..25`). Options : `mode`, `alternatives`, `avoid` (`tolls,ferries,highways,unpaved`), `departure_time` (ISO 8601) |
| `GET /v1/navigation` | `1` | Comme `GET /directions` + `language` (`fr` défaut, `en`, `ar`, `pt`, `sw`) et `destination_name`. Ajoute `instruction` et `voiceInstruction` sur chaque manœuvre |
| `GET /v1/eta` | `1` | `from`, `to`, `mode`, `avoid`, `depart_at` (ISO 8601, défaut maintenant). Renvoie `departAt`, `arriveAt`, `trafficAware: false` |
| `GET /v1/matrix` | `5` | `origins` (`;`), `destinations` (`;`, défaut = `origins`), `mode`. Max **25 points par côté**, **300 cellules** au total. Cache Redis 300 s |
| `GET \| POST /v1/map-matching` | `1` | Recalage GPS. `GET`: `path` (2..100 pts `;`). `POST`: `path` avec `{ location, timestamp?, accuracyMeters? }`. **Sans cache** |
| `GET \| POST /v1/optimize` | `5` | Tournée TSP jusqu'à **50 waypoints**, `mode`, `roundtrip` (`true` défaut), `source` (`any \| first`), `destination` (`any \| last`). Cache Redis 300 s |
| `GET /v1/nearest` | `1` | Snap-to-road : `at` (`lat,lng`), `mode`, `number` (`1..10`, défaut `1`). **Sans cache** |
| `GET /v1/isochrone` | `5` | `center` (`lat,lng`), `contours` (`1..5` valeurs en min de `1` à `60`, ex. `5,10,15`), `mode`. GeoJSON `FeatureCollection`. Cache Redis **3600 s** |

### Exemples `curl`
```bash
# Itinéraire moto évitant routes non goudronnées et péages
curl "http://localhost:3000/v1/directions?from=12.6392,-8.0028&to=12.65,-7.98&mode=motorcycle&avoid=tolls,unpaved"

# Navigation vocale en swahili ou arabe
curl "http://localhost:3000/v1/navigation?from=12.6392,-8.0028&to=12.65,-7.98&mode=tricycle&language=sw"

# Optimisation de tournée de livraison (POST)
curl -X POST http://localhost:3000/v1/optimize \
  -H "Content-Type: application/json" \
  -d '{"waypoints":[{"latitude":12.6392,"longitude":-8.0028},{"latitude":12.65,"longitude":-7.98},{"latitude":12.62,"longitude":-8.01}],"mode":"motorcycle","roundtrip":true,"source":"first"}'
```

---

## 2. Architecture Dual-Engine (`RoutingService`)

[`RoutingService`](../../src/public-api/routing/routing.service.ts) sélectionne le fournisseur selon `OAM_ROUTING_ENGINE` ([`valhalla.config.ts#L19-L23`](../../src/public-api/routing/valhalla/valhalla.config.ts#L19-L23)) :
- `osrm` *(défaut)* : utilise uniquement `OsrmRoutingProvider`.
- `valhalla` : tente `ValhallaRoutingProvider` (si `VALHALLA_BASE_URL` est défini), sinon repli sur `OsrmRoutingProvider`.
- `auto` : tente `OsrmRoutingProvider`, puis `ValhallaRoutingProvider`.

### Cache Redis (`RoutingService`)
- `route`, `matrix`, `optimize` : mis en cache **300 s** (`ROUTE_CACHE_TTL_SECONDS`).
- `isochrone` : mis en cache **3600 s** (`ISOCHRONE_CACHE_TTL_SECONDS`, car chaque calcul mobilise jusqu'à 96 cellules).
- `match` et `nearest` : volontairement **non mis en cache**.

---

## 3. Les 6 profils OSRM Lua calibrés Afrique (`docker/osrm/*.lua`)

Lors de `REBUILD_ROUTING`, `enabledProfiles()` ([`osrm-datasets.ts`](../../src/geo-ops/routing/osrm-datasets.ts)) construit par défaut les 4 profils motorisés (`car`, `moto`, `tricycle`, `truck`). Ajouter `foot,bicycle` dans `OAM_PROFILES` active aussi la construction des profils piéton et vélo.

| Mode API | Profil Lua | Gabarit (H × L × Long / Poids) | Vitesse max / défaut | Pénalité U-turn / virage | Spécificités OSM & Terrain |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `driving` | [`car.lua`](../../docker/osrm/car.lua) | 2,0 m × 1,9 m × 4,8 m / 2 000 kg | — / 10 | 20 / 7,5 | Profil voiture OSRM v4 + `OAM_LEFT_HAND_DRIVING` |
| `motorcycle` | [`moto.lua`](../../docker/osrm/moto.lua) | 1,5 m × 0,9 m × 2,2 m / 250 kg | — / 10 | **8 / 4** | Tags `motorcycle`/`moped`, emprunte **pistes et sentiers** (courant à Bamako/Afrique de l'Ouest) |
| `tricycle` | [`tricycle.lua`](../../docker/osrm/tricycle.lua) | 2,0 m × 1,4 m × 3,2 m / 800 kg | **50 km/h** | 20 / 7,5 | Emprunte **pistes** mais **pas sentiers**, freinage virage comme voiture |
| `truck` | [`truck.lua`](../../docker/osrm/truck.lua) | 4,0 m × 2,55 m × 12 m / 19 000 kg | **70 km/h** | **120 / 15** | Tags `hgv`/`goods`, pistes et sentiers exclus |
| `walking` | [`foot.lua`](../../docker/osrm/foot.lua) | — | 5 km/h (escaliers × 0,7) | 2 / — | Évite `motorway`, `trunk`, `construction`. Exclut `ferry`/`unpaved` |
| `cycling` | [`bicycle.lua`](../../docker/osrm/bicycle.lua) | — | 15 km/h (`cycleway` 18) | 15 / 5 | Tags `bicycle`/`vehicle`. Évite autoroutes & escaliers |

### Règles de bascule sécuritaire et `avoid` ([`osrm.config.ts`](../../src/public-api/routing/osrm/osrm.config.ts), [`osrm-route.ts`](../../src/public-api/routing/osrm/osrm-route.ts))
- **Fallback d'URL (`osrmBaseUrlsFor`)** :
  - `motorcycle` (`OSRM_MOTO_URL`), `tricycle` (`OSRM_TRICYCLE_URL`), `truck` (`OSRM_TRUCK_URL`) se replient sur `OSRM_BASE_URL` (voiture) si aucune instance dédiée n'est configurée.
  - **`walking` (`OSRM_FOOT_URL`) et `cycling` (`OSRM_BIKE_URL`) ne se replient JAMAIS sur voiture** : si l'instance n'est pas configurée, l'API renvoie `503 ROUTING_ENGINE_UNAVAILABLE` plutôt que d'envoyer un piéton sur une voie rapide.
- **Mapping `avoid` vers OSRM `exclude`** : `tolls → toll`, `ferries → ferry`, `highways → motorway`, `unpaved → unpaved`.
- **Vitesses de secours (`SPEED_KMH`)** : `driving: 28`, `motorcycle: 35`, `tricycle: 22`, `truck: 20`, `walking: 5`, `cycling: 15` km/h (utilisées uniquement si OSRM renvoie durée nulle pour distance > 0, et pour calibrer les rayons d'isochrone).

---

## 4. Fournisseur Valhalla ([`src/public-api/routing/valhalla/`](../../src/public-api/routing/valhalla/))

Activé via `docker compose -f docker-compose.yml -f docker-compose.prod.yml --profile valhalla up -d` et `VALHALLA_BASE_URL=http://localhost:8002`.

| Composant | Rôle |
| :--- | :--- |
| [`valhalla.config.ts`](../../src/public-api/routing/valhalla/valhalla.config.ts) | Mappe les 6 modes vers les costings Valhalla (`driving→auto`, `motorcycle→motorcycle`, `tricycle→motor_scooter`, `truck→truck`, `walking→pedestrian`, `cycling→bicycle`), traduit `avoid` (`use_tolls=0`, `use_ferry=0`, `use_highways=0`, `exclude_unpaved=1`), convertit les codes Valhalla `171`/`442` en `422 NO_ROUTE_FOUND` |
| [`valhalla-polyline.ts`](../../src/public-api/routing/valhalla/valhalla-polyline.ts) | Décodeur Polyline précision **1e-6** (polyline6) pur sans dépendance |
| [`valhalla-route.ts`](../../src/public-api/routing/valhalla/valhalla-route.ts) | Appelle `/route`, mappe les 29 types de manœuvres Valhalla vers `RouteManeuver` |
| [`valhalla-isochrone.ts`](../../src/public-api/routing/valhalla/valhalla-isochrone.ts) | Appelle `/isochrone` natif Valhalla (`polygons: true`), extrait directement `Polygon` / `MultiPolygon` exacts |
| `valhalla-matrix.ts`, `valhalla-match.ts`, `valhalla-trip.ts`, `valhalla-nearest.ts` | Implémentations complètes `/sources_to_targets`, `/trace_route`, `/optimized_route`, `/locate` |

---

## 5. Isochrones OSRM par échantillonnage radial ([`osrm-isochrone.ts`](../../src/public-api/routing/osrm/osrm-isochrone.ts))

Parce qu'OSRM ne fournit pas nativement d'isochrones, OpenAfricaMaps utilise un algorithme pur autour du service `/table` :
1. [`isochrone-samples.ts`](../../src/public-api/routing/osrm/isochrone-samples.ts) génère **16 rayons × 6 anneaux = 96 points** autour du centre (total 97 coordonnées avec le centre, juste sous la limite de 100 d'OSRM `/table`), dimensionnés avec une marge `ISOCHRONE_REACH_MARGIN = 1.35` sur `SPEED_KMH[mode]`.
2. Un unique appel `table` récupère distances et durées, converties via `correctedSeconds(meters, mode)`.
3. [`isochrone-geometry.ts`](../../src/public-api/routing/osrm/isochrone-geometry.ts) retient le point le plus éloigné atteignable sur chaque rayon et ferme le polygone GeoJSON. *(Limitation assumée et documentée : pas d'évidement des enclaves internes comme les lacs.)*

---

## 6. Post-traitement géométrique & Instructions vocales en 5 langues

- **Nettoyage & anti-repliement** :
  - [`route-trim.ts`](../../src/public-api/routing/route-trim.ts) (`trimRouteStart` / `trimRouteEnd` / `cleanRouteCoordinates`) supprime les amorces parasites derrière le véhicule au départ, les dépassements après l'arrivée et les sommets à `< 0.5 m`.
  - [`route-shape.ts`](../../src/public-api/routing/route-shape.ts) rejette toute route alternative dont le ratio d'auto-chevauchement (`selfOverlapRatio` à `20 m` d'écart) dépasse `MAX_SELF_OVERLAP_RATIO = 0.08`, tout en conservant toujours l'itinéraire principal.
- **Normalisation & dictionnaire vocal** :
  - [`maneuver-normalizer.ts`](../../src/public-api/routing/osrm/maneuver-normalizer.ts), `maneuver-collect.ts`, `maneuver-combine.ts` : regroupent les ronds-points avec leur numéro de sortie, absorbent les micro-manœuvres `< 25 m` (`MICRO_MANEUVER_MAX_METERS`), et fusionnent les enchaînements rapprochés `< 45 m` (`COMBINED_MANEUVER_MAX_METERS`).
  - [`instruction-phrases.ts`](../../src/public-api/routing/instruction-phrases.ts) & [`instructions.ts`](../../src/public-api/routing/instructions.ts) génèrent pour chaque manœuvre deux chaînes : `instruction` (complète à afficher) et `voiceInstruction` (brève à prononcer), en **`fr`**, **`en`**, **`ar`**, **`pt`** et **`sw`**.

---

## 7. Congestion urbaine, Surcharges flotte, Sharding régional & Rechargement OSRM

1. **Profil de congestion historique (`OAM_TRAFFIC_PROFILE=urban`, [`traffic-profile.ts`](../../src/public-api/routing/traffic-profile.ts))** :
   - Désactivé par défaut (`1.0`). En mode `urban`, les jours de semaine (`Mon`–`Fri`) aux heures de pointe **07:30–09:30** et **17:00–19:30** (heure locale du fuseau), applique un multiplicateur **`1.35`** sur voiture/camion et **`1.15`** sur moto/tricycle (`1.0` pour piéton/vélo).
2. **Surcharges de vitesses issues de traces flotte (`GeoRoutingController`, [`geo-routing.controller.ts`](../../src/geo-ops/controllers/geo-routing.controller.ts))** :
   - `POST /v1/admin/geo/routing/traffic-speeds` accepte jusqu'à **100 000 segments** `{ fromOsmNodeId, toOsmNodeId, speedKmh (1..150) }` et écrit atomiquement `data/osrm/traffic-overrides.csv`.
   - Lors de l'étape `customize` de [`routing.pipeline.ts#L167-L192`](../../src/geo-ops/pipeline/routing.pipeline.ts#L167-L192), ce fichier est passé à `osrm-customize --segment-speed-file`.
3. **Sharding régional (`OAM_ROUTING_SHARDS=regional`, [`regional-shards.ts`](../../src/geo-ops/routing/regional-shards.ts))** :
   - `continent` *(défaut)* : fusionne tous les pays importés dans un seul graphe `all`.
   - `regional` : partitionne par sous-région (`north`, `west`, `central`, `east`, `southern`) dans `data/osrm/<shard>/<profile>/` et injecte automatiquement `OAM_LEFT_HAND_DRIVING=true` si tous les pays du shard roulent à gauche (14 pays en Afrique). Divise la RAM par 3× à 5× sur de grands déploiements.
4. **Rechargement avec validation Standby (`docker/osrm/serve.sh`)** :
   - Chaque conteneur `osrm-*` scrute `/data/<profile>/current` toutes les 15 s. Avant d'arrêter l'instance active sur le port `5000`, il lance la nouvelle version sur un **port standby `5010`**, sonde TCP sur 20 tentatives, et ne bascule que si la nouvelle version démarre sainement (sinon l'ancienne version reste en service).

---

[← 07. Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) | [Accueil](./README.md) | [09. Cartes, Tuiles, SVG Statiques & Offline →](./09-cartes-tuiles-styles-statiques-et-offline.md)
