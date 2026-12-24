[Accueil](./README.md) › [05. Architecture API Publique & Sécurité](./05-architecture-api-publique-et-securite.md) › **06. Géocodage, Recherche & Géographie**

# 06 — Géocodage, Recherche Unifiée, Plus Codes & Géographie Administrative

Ce module rassemble les référentiels territoriaux (`/countries`, `/areas`, `/localities`), le géocodage direct/inverse/autocomplétion/batch, la recherche unifiée `/search`, les **Plus Codes** sans dépendance et le moteur linguistique multilingue (`fr`, `en`, `ar`, `pt`, `sw`).

---

## 1. Endpoints de Géographie Administrative (`scope: geocode`)

| Méthode & Route | Description | Paramètres principaux |
| :--- | :--- | :--- |
| `GET /v1/countries` | Liste les pays couverts (`PublicGeoService.listCountries()`, mis en cache Redis 1 h sous `oam:public:countries`) | — |
| `GET /v1/countries/:iso2` | Détail d'un pays avec les libellés nationaux de niveaux (`levelLabels`) | `:iso2` (`ml`, `sn`…) |
| `GET /v1/countries/:iso2/areas` | Liste les aires administratives d'un pays (`ADM1`–`ADM4`) sans figer de vocabulaire régional dans l'URL | `level` (1..4), `parent`, `q`, `limit` |
| `GET /v1/areas/:idOrSlug` | Détail d'une aire avec son `breadcrumb` complet ordonné par `level ASC` via `ltree @>` ([`area-breadcrumb.query.ts`](../../src/public-api/geo/area-breadcrumb.query.ts)) | `:idOrSlug` |
| `GET /v1/localities` | Liste les localités (`CITY`, `TOWN`, `VILLAGE`, `SUBURB`, `NEIGHBOURHOOD`, `HAMLET`, `QUARTER`) | `country`, `q`, `kind`, `area`, `limit`, `geometry=true\|false` |
| `GET /v1/buildings` | Emprises de bâtiments : celui sous le point (ou le plus proche à moins de 25 m), ou ceux d'une zone. Liste vide si l'exploitant n'en a pas importé ([07 § 6](./07-lieux-poi-overture-et-custom-places.md)) | `at` **ou** `bbox` (`ouest,sud,est,nord`, 0,05° max par côté), `limit` (défaut `100`, max `500`), `cursor` |

> **Remarque sur `geometry=true` dans `/v1/localities`** ([`localities.controller.ts:29-38`](../../src/public-api/controllers/geo/localities.controller.ts#L29-L38)) : joindre les polygones GeoJSON est volontairement plafonné par `localityLimit()` pour protéger la bande passante et la latence.

---

## 2. Endpoints de Géocodage & Recherche

| Méthode & Route | Scope | Coût Rate-Limit | Paramètres & Limites |
| :--- | :--- |---:| :--- |
| `GET /v1/geocode` | `geocode` | `1` | `q` *(requis)*, `country`, `lang`, `at` (`lat,lng`), `worldwide`, `limit` (défaut `20`, max `100`) |
| `POST /v1/geocode/batch` | `geocode` | `10` | Body `{ items: [{ q, country?, lang?, at?, limit? }] }`, max **100 items**, parallélisme borné **5** ([`batch.controller.ts`](../../src/public-api/controllers/geocode/batch.controller.ts)) |
| `GET /v1/geocode/autocomplete` | `geocode` | `1` | Identique à `/geocode` ; sous `MIN_AUTOCOMPLETE_LENGTH = 3` caractères, renvoie `[]` sans interroger la BDD ; ajoute `matchedSubstrings` |
| `GET /v1/geocode/reverse` | `geocode` | `1` | `at` *(requis, `lat,lng`)*, `detail=address` (optionnel, ajoute rue/numéro sans jamais remplacer le quartier OAM), `language` (`fr` défaut, `en`, `ar`, `pt`, `sw`, pour `humanAddress`), `includeBuilding=true` (ajoute `building`, ou `null` si aucun n'est connu) |
| `POST /v1/geocode/reverse/batch` | `geocode` | `10` | Body `{ points: [{ latitude, longitude, detail? }] }`, max **100 points**, parallélisme borné **5** |
| `GET /v1/search` | `places` | `1` | `q` *(requis)*, `near`, `radius`, `country`, `worldwide`, `limit` (appliqué à **chaque** source : `places` et `addresses`) |

### Repère et adresse parlée (`/v1/geocode/reverse`)

- **`landmark`** : à moins de 500 m, le lieu le plus parlant et non le plus proche. La distance est divisée par `1 + prominenceScore / 20` ([`landmark-rank.sql.ts`](../../src/public-api/geo/landmark-rank.sql.ts)) : un hôpital à 60 m passe devant une boutique à 30 m. `direction` (`N`, `NE`, `E`…) dit où se trouve le point vu du repère.
- **`humanAddress`** ([`human-address.ts`](../../src/public-api/geo/human-address.ts)) : l'adresse telle qu'on la donnerait de vive voix, par exemple « À 220 m au sud-ouest de Cscom de Médine, Medine, Segou ». Sous 15 m, aucune direction n'est annoncée (« À côté de… »), car l'erreur du GPS dépasse la distance.

### Exemples `curl`
```bash
# Géocodage direct d'un Plus Code ou d'un quartier (insensible aux accents)
curl "http://localhost:3000/v1/geocode?q=segou&country=ml&lang=fr"

# Autocomplétion avec biais de proximité et mise en évidence `matchedSubstrings`
curl "http://localhost:3000/v1/geocode/autocomplete?q=badal&at=12.6392,-8.0028&country=ml"

# Géocodage inverse avec quartier + repère à 500 m + Plus Code + rue
curl "http://localhost:3000/v1/geocode/reverse?at=12.6392,-8.0028&detail=address"

# Recherche unifiée (retourne deux tableaux séparés : data.places et data.addresses)
curl "http://localhost:3000/v1/search?q=pharmacie%20hamdallaye&near=12.6392,-8.0028&radius=5000"
```

---

## 3. Architecture à double source (`GeoSearchService`)

[`GeoSearchService`](../../src/public-api/geocoding/geo-search.service.ts) orchestre deux sources complémentaires avec **arbitrage sensible aux requêtes de catégorie** ([`geo-search-geocode.ts`](../../src/public-api/geocoding/geo-search-geocode.ts)) :

1. **Plus Codes** (`tryPlusCodeMatch`) : si `q` est un Plus Code complet (ou court accompagné d'un biais `at`), il est décodé immédiatement et enrichi via `reverseGeocode` pour produire `type: "plus_code"`, `id: "olc:<code\>"`, `confidence: 1`.
2. **Requêtes de catégorie POI** (`typeQuery(normalizeQuery(q)) !== null`, ex. `"hôpital point g"`, `"aéroport bamako sénou"`, `"pharmacie badalabougou"`) : le moteur local `LocalGeocodingProvider` (avec jointure sur `localities` et `admin_area` pour résoudre `<catégorie> <quartier/ville>`) passe en premier afin qu'une localité générique ne masque pas l'établissement demandé ; `geo_names` complète les emplacements restants.
3. **Noms de quartiers / villes / régions** (ex. `"aci 2000"`, `"kalabancoura"`, `"badalabougou"`) : l'**index territorial OpenAfricaMaps** (`geo_names`, [`forward-geocode.query.ts`](../../src/public-api/geo/forward-geocode.query.ts)) reste prioritaire — il inclut tous les noms officiels (`OFFICIAL`, `isPreferred=true`) et gère la correspondance exacte, préfixe, trigramme et **sans espaces** (`kalabancoura` → `Kalaban Coura`) avec déduplication par `(entityType, entityId)` ; le moteur local rues/POI complète jusqu'à `limit`.

Pour `/v1/search` ([`geo-search-unified.ts`](../../src/public-api/geocoding/geo-search-unified.ts)), `PublicPlacesService.list()` et `GeocodingService.searchOrEmpty()` sont exécutés **en parallèle** (`Promise.all`) et renvoyés dans deux tableaux séparés (`places` et `addresses`). Une défaillance du sous-moteur d'adresses ne vide jamais `places`.

Dans `places`, un type suivi d'un nom ou d'un quartier (`"pharmacie hamdallaye"`) est filtré par [`typed-place-filter.sql.ts`](../../src/public-api/places/typed-place-filter.sql.ts) : lieux de ce type dont le nom, la localité ou l'aire porte tous les autres mots, jusqu'à 50 km de `near` si `radius` est absent. Sans résultat, la recherche par nom reprend. `/v1/places?q=` et `/v1/places/along-route` suivent la même règle.

---

## 4. Moteur linguistique multilingue (`local-query.ts` & `LocalGeocodingProvider`)

Implémenté sans dépendance dans [`src/public-api/geocoding/local/local-query.ts`](../../src/public-api/geocoding/local/local-query.ts) :

1. **Normalisation Unicode & Arabe (`normalizeQuery`, lignes 9–22)** :
   - Décomposition `NFD` et suppression des marques diacritiques latines (`\p{M}`) : `Ségou` → `segou`.
   - Suppression des voyelles/diacritiques arabes (`\u064B-\u065F`, `\u0670`) et unification des variantes orthographiques : `أإآٱ → ا`, `ة → ه`, `ى → ي`.
   - Unification des apostrophes (`’`, `` ` ``, `´` → `'`), minuscules et nettoyage des ponctuations.
2. **Dictionnaire multilingue de catégories (`CATEGORY_WORDS`, lignes 35–148)** :
   - Reconnaît des mots-types en **5 langues** :
     - **Français** : `pharmacie`, `hopital`, `clinique`, `dispensaire`, `ecole`, `marche`, `banque`, `station`, `mosquee`, `eglise`, `mairie`, `boulangerie`, `quincaillerie`, `garage`, `gare`…
     - **Anglais** : `pharmacy`, `chemist`, `hospital`, `clinic`, `school`, `market`, `bank`, `atm`, `fuel`, `mosque`, `church`, `bakery`, `mechanic`…
     - **Portugais** : `farmacia`, `clinica`, `escola`, `mercado`, `banco`, `posto`, `mesquita`, `igreja`, `padaria`, `oficina`…
     - **Swahili** : `duka`, `hospitali`, `kliniki`, `shule`, `chuo`, `soko`, `benki`, `mafuta`, `msikiti`, `kanisa`, `polisi`, `hoteli`, `mgahawa`.
     - **Arabe (normalisé)** : `صيدليه`, `مستشفي`, `عياده`, `مدرسه`, `جامعه`, `سوق`, `بنك`, `صراف`, `وقود`, `مطعم`, `فندق`, `مسجد`, `شرطه`, `مخبز`.
   - `typeQuery()` extrait ce mot-type et filtre les mots vides (`STOPWORDS` en 5 langues : `de`, `du`, `the`, `of`, `da`, `do`, `ya`, `wa`, `في`, `من`…) afin qu'une requête comme `"pharmacie hamdallaye"` cible précisément les lieux avec `osmKey = ...=pharmacy` dont le nom contient `hamdallaye` ([`local.provider.ts:315-339`](../../src/public-api/geocoding/local/local.provider.ts#L315-L339)).
3. **Formule de classement (`score()`, lignes 246–285)** :
   $$\text{Score} = \text{KindScore} + (10 \times \text{similarity}) + \text{RoadBonus} + (5 \times \text{categoryHit}) + (25 \times \text{coverage}) + \text{Proximity}$$
   - `KindScore` : `exact=100`, `prefix=80`, `word=65`, `contains=50`, `fuzzy=20`.
   - `RoadBonus` : `motorway/trunk=6`, `primary=5`, `secondary=4`, `tertiary=3`, `residential=1`.
   - `Proximity` : $\frac{15}{1 + \text{distanceMeters} / 3000} \times \text{coverage}$.
   - Déduplication géospatiale (`dedupe` à `SAME_PLACE_METERS = 300 m`) pour fusionner les doublons OSM (nœud + contour bâtiment).
4. **Surlignage UI (`computeMatchedSubstrings`, lignes 291–361)** :
   - Calcule les indices `{ offset, length }` dans la chaîne **originale** (accents et casse inclus) en maintenant une table de correspondance caractère par caractère lors de la normalisation.

---

## 5. Implémentation pure des Plus Codes (`plus-code.ts`)

[`src/public-api/geocoding/plus-code.ts`](../../src/public-api/geocoding/plus-code.ts) implémente la spécification Open Location Code (alphabet base-20 `23456789CFGHJMPQRVWX`, 5 paires de résolution `20°` à `0.000125°` puis grille `5×4` jusqu'à 15 chiffres) :
- `isValidPlusCode`, `isFullPlusCode`, `isShortPlusCode`
- `encodePlusCode(lat, lng, codeLength = 10)`
- `decodePlusCode(rawCode)` → `{ south, west, north, east, latitude, longitude, codeLength }`
- `shortenPlusCode(fullCode, refLat, refLng)` → coupe le préfixe si la distance est inférieure à `0.3 × résolution` (ex. `7C4HJXQ9+22` → `JXQ9+22`).
- `recoverNearestPlusCode(shortCode, refLat, refLng)` → reconstruit le Plus Code global le plus proche d'un point de référence.

---

## 6. Cascade du géocodage inverse au quartier (`reverse-geocode.query.ts`)

[`reverseGeocode`](../../src/public-api/geo/reverse-geocode.query.ts) et [`reverse-geocode.sql.ts`](../../src/public-api/geo/reverse-geocode.sql.ts) résolvent n'importe quel point dans un pays `READY` (sinon `422 LOCATION_NOT_COVERED`) selon la cascade suivante :

```mermaid
flowchart TD
  Pt["Point lat,lng (SRID 4326)"] --> Ctry["coveredCountryAt (boundary ou bbox READY)"]
  Ctry -->|Absent| Err["422 LOCATION_NOT_COVERED"]
  Ctry -->|Trouvé| Par["Exécution parallèle (Promise.all)"]
  Par --> Area["deepestAreaAt via admin_area_parts + breadcrumb ltree"]
  Par --> Cover["localityCovering (ST_Covers sur boundary, priorité NEIGHBOURHOOD/QUARTER > SUBURB > VILLAGE > TOWN, OSM avant DERIVED_VORONOI)"]
  Par --> Land["nearestLandmarkNear (ST_DWithin 500 m dans places)"]
  Cover -->|Absent| Near["specificLocalityNear (ST_DWithin 5000 m, priorité spécificité puis distance)"]
  Cover -->|Trouvé| Res["Plus Code { global, local } + resolution (POLYGON / VORONOI / NEAREST)"]
  Near --> Res
  Area --> Res
  Land --> Res
```

### Règle de résolution (`resolution`)
- `'POLYGON'` : couvert par un polygone natif OSM de localité (`source !== 'DERIVED_VORONOI'`) ou contenu dans une aire administrative `admin_area_parts`.
- `'VORONOI'` : couvert par une cellule Voronoi de quartier générée à l'import (`source === 'DERIVED_VORONOI'`, rayon max 2,5 km).
- `'NEAREST'` : aucune géométrie englobante ; localité rapprochée par proximité (`specificLocalityNear` ≤ 5 km) ou simple rattachement pays.

Lorsque `?detail=address` est passé, `GeoSearchService.streetDetail(point)` interroge `LocalGeocodingProvider.reverse()` (`streets` dans un rayon de `60 m` et `places` dans un rayon de `30 m` si `zoom >= 18`) de manière tolérante aux pannes, **sans jamais écraser** `locality`, `breadcrumb` ou `resolution`.

---

[← 05. Architecture API Publique & Sécurité](./05-architecture-api-publique-et-securite.md) | [Accueil](./README.md) | [07. Lieux (POI), Overture, Custom Places & Horaires →](./07-lieux-poi-overture-et-custom-places.md)
