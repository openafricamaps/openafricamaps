[Accueil](./README.md) › [07. Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) › **08. Routage, Navigation & OSRM**

# 08 — Routage Multimodal, Navigation Vocale & OSRM

OpenAfricaMaps expose 8 endpoints de calcul d'itinéraires et d'analyse réseau sous un **contrat public agnostique du moteur** ([`routing.types.ts`](../../src/public-api/routing/routing.types.ts), [`routing-operations.types.ts`](../../src/public-api/routing/routing-operations.types.ts)), propulsé en v1.0 par **OSRM MLD** calibré pour l'Afrique.

---

## 1. Endpoints publics de Routage (`scope: routing`)

| Méthode & Route | Coût | Limites & Paramètres clés |
| :--- |---:| :--- |
| `GET \| POST /v1/directions` | `1` | `GET`: `from`, `to`. `POST`: `waypoints` (`2..25`). Options : `mode`, `alternatives`, `avoid` (`tolls,ferries,highways,unpaved`), `departure_time` (ISO 8601) |
| `GET /v1/navigation` | `1` | Comme `GET /directions` (sans `alternatives`) + `language` (`fr` défaut, `en`, `ar`, `pt`, `sw`) et `destination_name`. Ajoute `instruction` et `voiceInstruction` sur chaque manœuvre, et `landmark` sur les virages sans nom de rue |
| `GET /v1/eta` | `1` | `from`, `to`, `mode`, `avoid`, `depart_at` (ISO 8601, défaut maintenant). Renvoie `departAt`, `arriveAt`, `trafficAware: false` |
| `GET /v1/matrix` | `5` | `origins` (`;`), `destinations` (`;`, défaut = `origins`), `mode`. Max **25 points par côté**, **300 cellules** au total. Cache Redis 300 s |
| `GET \| POST /v1/map-matching` | `1` | Recalage GPS. `GET`: `path` (2..100 pts `;`). `POST`: `path` avec `{ location, timestamp?, accuracyMeters? }`. Une coupure GPS découpe la trace : `segments` donne chaque tronçon continu, `geometry` les met bout à bout. **Sans cache** |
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

## 2. Architecture de Routage & Cache Redis (`RoutingService`)

[`RoutingService`](../../src/public-api/routing/routing.service.ts) délègue au fournisseur [`OsrmRoutingProvider`](../../src/public-api/routing/osrm.provider.ts) derrière l'interface agnostique `RoutingProvider` :
- `route`, `matrix`, `optimize` : mis en cache **300 s** (`ROUTE_CACHE_TTL_SECONDS`).
- `isochrone` : mis en cache **3600 s** (`ISOCHRONE_CACHE_TTL_SECONDS`, car chaque calcul mobilise jusqu'à 96 cellules).
- `match` et `nearest` : volontairement **non mis en cache**.

---

## 3. Les 6 profils OSRM Lua calibrés Afrique (`docker/osrm/*.lua`)

Lors de `REBUILD_ROUTING`, `enabledProfiles()` ([`osrm-datasets.ts`](../../src/geo-ops/routing/osrm-datasets.ts)) construit par défaut le mode **VPS Light** (`car`, `moto`). Définir `OAM_PROFILES=car,moto,tricycle,truck,foot,bicycle` (et démarrer Compose avec `--profile full`) active la construction et le service des 4 profils additionnels.

| Mode API | Profil Lua | Gabarit (H × L × Long / Poids) | Vitesse max / défaut | Pénalité U-turn / virage | Spécificités OSM & Terrain |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `driving` | [`car.lua`](../../docker/osrm/car.lua) | 2,0 m × 1,9 m × 4,8 m / 2 000 kg | — / 10 (`motorway=90`, `trunk=75`, `primary=60`) | 20 / 7,5 | Profil voiture OSRM v4 + `OAM_LEFT_HAND_DRIVING` |
| `motorcycle` | [`moto.lua`](../../docker/osrm/moto.lua) | 1,5 m × 0,9 m × 2,2 m / 250 kg | — / 10 | **8 / 4** | Tags `motorcycle`/`moped`, emprunte **pistes et sentiers** (courant à Bamako/Afrique de l'Ouest) |
| `tricycle` | [`tricycle.lua`](../../docker/osrm/tricycle.lua) | 2,0 m × 1,4 m × 3,2 m / 800 kg | **50 km/h** | 20 / 7,5 | Emprunte **pistes** mais **pas sentiers**, freinage virage comme voiture (`--profile full`) |
| `truck` | [`truck.lua`](../../docker/osrm/truck.lua) | 4,0 m × 2,55 m × 12 m / 19 000 kg | **70 km/h** | **120 / 15** | Tags `hgv`/`goods`, pistes et sentiers exclus (`--profile full`) |
| `walking` | [`foot.lua`](../../docker/osrm/foot.lua) | — | 5 km/h (escaliers × 0,7) | 2 / — | Évite `motorway`, `trunk`, `construction`. Exclut `ferry`/`unpaved` (`--profile full`) |
| `cycling` | [`bicycle.lua`](../../docker/osrm/bicycle.lua) | — | 15 km/h (`cycleway` 18) | 15 / 5 | Tags `bicycle`/`vehicle`. Évite autoroutes & escaliers (`--profile full`) |

### Règles de bascule sécuritaire et `avoid` ([`osrm.config.ts`](../../src/public-api/routing/osrm/osrm.config.ts), [`osrm-route.ts`](../../src/public-api/routing/osrm/osrm-route.ts))
- **Fallback d'URL (`osrmBaseUrlsFor`)** :
  - `motorcycle` (`OSRM_MOTO_URL`), `tricycle` (`OSRM_TRICYCLE_URL`), `truck` (`OSRM_TRUCK_URL`) se replient sur `OSRM_BASE_URL` (voiture) si aucune instance dédiée n'est configurée, ou si elle ne répond pas.
  - **Ce repli est signalé** dans `meta.modeFallback`, sur les 8 endpoints de routage. Un camion peut sinon être envoyé sur une route interdite ou trop étroite. Le champ est absent quand le bon moteur a répondu. Une application camion ou tricycle doit le lire et prévenir le conducteur :
    ```json
    "meta": {
      "modeFallback": {
        "requested": "truck",
        "used": "driving",
        "message": "No \"truck\" routing engine answered: this result was computed for a car. Roads, restrictions and durations may not suit the requested vehicle."
      }
    }
    ```
  - **`walking` (`OSRM_FOOT_URL`) et `cycling` (`OSRM_BIKE_URL`) ne se replient JAMAIS sur voiture** : si l'instance n'est pas configurée, l'API renvoie `503 ROUTING_ENGINE_UNAVAILABLE` plutôt que d'envoyer un piéton sur une voie rapide.
- **Mapping `avoid` vers OSRM `exclude`** : `tolls → toll`, `ferries → ferry`, `highways → motorway`, `unpaved → unpaved`.
- **Vitesses de secours (`SPEED_KMH`)** : `driving: 28`, `motorcycle: 35`, `tricycle: 22`, `truck: 20`, `walking: 5`, `cycling: 15` km/h (utilisées uniquement si OSRM renvoie durée nulle pour distance > 0, et pour calibrer les rayons d'isochrone).

---

## 4. Isochrones OSRM par échantillonnage radial ([`osrm-isochrone.ts`](../../src/public-api/routing/osrm/osrm-isochrone.ts))

Parce qu'OSRM ne fournit pas nativement d'isochrones, OpenAfricaMaps utilise un algorithme pur autour du service `/table` :
1. [`isochrone-samples.ts`](../../src/public-api/routing/osrm/isochrone-samples.ts) génère **16 rayons × 6 anneaux = 96 points** autour du centre (total 97 coordonnées avec le centre, juste sous la limite de 100 d'OSRM `/table`), dimensionnés avec une marge `ISOCHRONE_REACH_MARGIN = 1.8` sur `SPEED_KMH[mode]`.
2. Un unique appel `table` récupère distances et durées, avec les durées réelles d'OSRM (`resolveDurationSeconds`) ; la vitesse de secours ne sert que si OSRM renvoie une durée nulle.
3. [`isochrone-geometry.ts`](../../src/public-api/routing/osrm/isochrone-geometry.ts) cherche sur chaque rayon où la durée demandée est atteinte, en interpolant entre deux anneaux, et ferme le polygone GeoJSON. *(Limitation assumée et documentée : pas d'évidement des enclaves internes comme les lacs.)*

---

## 5. Post-traitement géométrique & Instructions vocales en 5 langues

- **Nettoyage & anti-repliement** :
  - [`route-trim.ts`](../../src/public-api/routing/route-trim.ts) (`trimRouteStart` / `trimRouteEnd` / `cleanRouteCoordinates`) supprime les amorces parasites derrière le véhicule au départ, les dépassements après l'arrivée et les sommets à `< 0.5 m`.
  - [`route-shape.ts`](../../src/public-api/routing/route-shape.ts) rejette toute route alternative dont le ratio d'auto-chevauchement (`selfOverlapRatio` à `20 m` d'écart) dépasse `MAX_SELF_OVERLAP_RATIO = 0.08`, tout en conservant toujours l'itinéraire principal.
- **Normalisation & dictionnaire vocal** :
  - [`maneuver-normalizer.ts`](../../src/public-api/routing/osrm/maneuver-normalizer.ts), `maneuver-collect.ts`, `maneuver-combine.ts` : regroupent les ronds-points avec leur numéro de sortie, absorbent les micro-manœuvres `< 25 m` (`MICRO_MANEUVER_MAX_METERS`), et fusionnent les enchaînements rapprochés `< 45 m` (`COMBINED_MANEUVER_MAX_METERS`).
  - [`instruction-phrases.ts`](../../src/public-api/routing/instruction-phrases.ts) & [`instructions.ts`](../../src/public-api/routing/instructions.ts) génèrent pour chaque manœuvre deux chaînes : `instruction` (complète à afficher) et `voiceInstruction` (brève à prononcer), en **`fr`**, **`en`**, **`ar`**, **`pt`** et **`sw`**.
- **Navigation par repères ([`maneuver-landmarks.ts`](../../src/public-api/routing/maneuver-landmarks.ts))** : un virage sans nom de rue reçoit le lieu connu le plus parlant à moins de 50 m (`prominenceScore >= 20`), avec sa position par rapport au sens de marche : « tu tournes à droite **après** / **juste avant** / **au niveau de** Pharmacie X ». Une seule requête SQL par itinéraire ; si la base ne répond pas, l'itinéraire est servi sans repères.

---

## 6. Congestion urbaine, Surcharges flotte & Rechargement OSRM

1. **Profil de congestion historique (`OAM_TRAFFIC_PROFILE=urban`, [`traffic-profile.ts`](../../src/public-api/routing/traffic-profile.ts))** :
   - Désactivé par défaut (`1.0`). En mode `urban`, les jours de semaine (`Mon`–`Fri`) aux heures de pointe **07:30–09:30** et **17:00–19:30** (heure locale du pays de départ, `Country.timezone`), applique un multiplicateur **`1.35`** sur voiture/camion et **`1.15`** sur moto/tricycle (`1.0` pour piéton/vélo).
2. **Surcharges de vitesses issues de traces flotte (`GeoRoutingController`, [`geo-routing.controller.ts`](../../src/geo-ops/controllers/geo-routing.controller.ts))** :
   - `POST /v1/admin/geo/routing/traffic-speeds` accepte jusqu'à **100 000 segments** `{ fromOsmNodeId, toOsmNodeId, speedKmh (1..150) }` et écrit atomiquement `data/osrm/traffic-overrides.csv`.
   - Lors de l'étape `customize` de [`routing.pipeline.ts`](../../src/geo-ops/pipeline/routing.pipeline.ts), ce fichier est passé à `osrm-customize --segment-speed-file`.
   - `refresh: true` (ou `oam traffic`) lance `REFRESH_TRAFFIC` ([`traffic-refresh.pipeline.ts`](../../src/geo-ops/pipeline/traffic-refresh.pipeline.ts)) : seul `osrm-customize` est rejoué, sur une nouvelle version qui partage les fichiers inchangés avec celle en service. Une liste `segments` vide retire les surcharges.
3. **Conduite à gauche automatique (`OAM_LEFT_HAND_DRIVING`)** :
   - Lorsque tous les pays importés roulent à gauche (`driveSide === 'left'`, 14 pays africains), `routing.pipeline.ts` injecte `OAM_LEFT_HAND_DRIVING=true` dans `osrm-extract`.
4. **Rechargement avec validation Standby (`docker/osrm/serve.sh`)** :
   - Chaque conteneur `osrm-*` scrute `/data/<profile>/current` toutes les 15 s. Avant d'arrêter l'instance active sur le port `5000`, il lance la nouvelle version sur un **port standby `5010`**, sonde TCP sur 20 tentatives, et ne bascule que si la nouvelle version démarre sainement (sinon l'ancienne version reste en service).

---

[← 07. Lieux (POI), Overture, Custom Places & Horaires](./07-lieux-poi-overture-et-custom-places.md) | [Accueil](./README.md) | [09. Cartes, Tuiles, SVG Statiques & Offline →](./09-cartes-tuiles-styles-statiques-et-offline.md)
