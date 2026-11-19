[Accueil](./README.md) › [09. Cartes, Tuiles, SVG Statiques & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) › **10. Transport Collectif (GTFS)**

# 10 — Transport Collectif (GTFS)

OpenAfricaMaps intègre un module complet d'importation et de recherche d'itinéraires en transport en commun basé sur le standard **GTFS** (bus, BRT, cars rapides, trains de banlieue, ferries), stocké dans PostGIS et calculé en TypeScript pur sans moteur tiers externe.

---

## 1. Modèle de données GTFS ([`prisma/schema.prisma#L451-L547`](../../prisma/schema.prisma#L451-L547))

Ajouté par la migration [`0002_p1_p2_features`](../../prisma/migrations/0002_p1_p2_features/migration.sql), le schéma repose sur 5 tables reliées au pays avec suppression en cascade (`ON DELETE CASCADE`) :

| Table | Rôle | Clé & Index clés |
| :--- | :--- | :--- |
| `transit_feeds` | Réseau / jeu de données GTFS importé (`name`, `agencyName`, `feedUrl`) | `[countryId]` |
| `transit_stops` | Arrêts géolocalisés (`stopCode`, `name`, `nameNormalized`, `location` `geography(Point,4326)`) | ID `<feedId>:<stopId>`, GiST `location`, GIN trigramme `nameNormalized` |
| `transit_routes` | Lignes (`shortName`, `longName`, `routeType` GTFS défaut `3` = bus, `color`, `textColor`) | ID `<feedId>:<routeId>` |
| `transit_trips` | Trajets individuels (`routeId`, `serviceId`, `headsign`, `directionId`) | ID `<feedId>:<tripId>` |
| `transit_stop_times` | Passages horaires par arrêt (`stopSequence`, `arrivalSeconds`, `departureSeconds`) | `[tripId, stopSequence]`, `[stopId, departureSeconds]` |

---

## 2. Parseur & Importateur GTFS (`src/transit/`)

### Parseur ZIP/CSV zéro-dépendance ([`gtfs.parser.ts`](../../src/transit/gtfs.parser.ts))
- Décompresse l'archive `.zip` en réutilisant [`readZip`](../../src/geo-ops/boundaries/zip-reader.ts).
- Vérifie la présence des 4 fichiers obligatoires (`stops.txt`, `routes.txt`, `trips.txt`, `stop_times.txt`) et lit optionnellement `agency.txt`.
- **`parseCsv()`** : implémentation complète RFC-4180 gérant le BOM UTF-8, `CRLF`/`LF`, virgules entre guillemets et échappements `""`.
- **`parseGtfsTimeSeconds()` / `formatGtfsTime()`** : convertit `HH:MM:SS` en secondes depuis minuit, **y compris les heures `>= 24:00:00`** (jusqu'à 3 chiffres d'heure) utilisées en GTFS pour les trajets nocturnes après minuit.

### Importateur transactionnel ([`gtfs.importer.ts`](../../src/transit/gtfs.importer.ts))
Déclenché en CLI via :
```bash
oam import-gtfs sn /data/dakar-dem-dikk.zip --name ddd
```
1. Vérifie que le pays existe en base.
2. Exécute une transaction Prisma **idempotente** : supprime un éventuel ancien feed portant le même `(countryId, name)`, crée le nouveau `TransitFeed`, puis insère par lots :
   - `transit_stops` par paquets de `500` (avec `normalizeQuery(name)` et `ST_MakePoint(...)::geography`),
   - `transit_routes` et `transit_trips` via `createMany` (en filtrant les références orphelines),
   - `transit_stop_times` par paquets de `2000`.

---

## 3. Planificateur d'itinéraires (`TransitService`)

Implémenté dans [`src/transit/transit.service.ts`](../../src/transit/transit.service.ts) (`planTrip` + fonction pure `planTransitItineraries`) :

```mermaid
flowchart TD
  Req["from, to, depart_at, max_walk_meters (50..3000)"] --> Stops["PostGIS ST_DWithin: max 15 arrêts départ & 15 arrêts arrivée"]
  Stops -->|Vide| Empty["Retourne []"]
  Stops --> Trips["Requête transit_stop_times: trajets dans [departAt, departAt + 4h] (max 400 trips)"]
  Trips --> Direct["1. Recherche trajets directs (0 correspondance): i < j sur le même trip"]
  Trips --> Transfer["2. Recherche trajets à 1 correspondance (transfert au même arrêt ou <= 300 m à pied)"]
  Direct & Transfer --> Sort["Tri par durationSeconds ASC puis transfers ASC, slice(limit)"]
```

### Constantes métier du planificateur ([`transit.service.ts#L78-L80`](../../src/transit/transit.service.ts#L78-L80))
- **Vitesse de marche à pied** (`WALK_SPEED_MPS`) : `1.25 m/s` (soit `4,5 km/h`). Les tronçons de marche d'accès/sortie sont omis si l'arrêt est à `<= 10 m`.
- **Correspondance à pied** (`MAX_TRANSFER_WALK_METERS`) : `300 m` maximum (distance haversine entre l'arrêt de descente et l'arrêt de montée).
- **Marge minimale de correspondance** : `max(MIN_TRANSFER_SECONDS = 180 s, tempsDeMarche + 60 s)` (soit au moins 3 minutes de battement).
- **Fenêtre horaire** : recherche les départs jusqu'à `departAfterSeconds + 14400` (+4 heures).

---

## 4. Référence des 3 endpoints publics (`scope: transit`)

Contrôleur : [`PublicTransitController`](../../src/public-api/controllers/transit.controller.ts).

| Méthode & Route | Paramètres & Validation | Réponse |
| :--- | :--- | :--- |
| `GET /v1/transit/stops` | Au moins un filtre requis parmi `at` (`lat,lng`), `q` (normalisé LIKE), `country`. `radius` (`50..10000` m, défaut `1000`), `limit` (défaut `20`, max `100`) | Liste d'arrêts avec `id`, `stopCode`, `name`, `location`, `distanceMeters?` triée par distance si `at` ou par nom |
| `GET /v1/transit/routes` | `country`, `type` (`0..12`, ex. `3` = bus), `limit` (défaut `50`, max `100`) | Lignes avec `id`, `shortName`, `longName`, `routeType`, `color`, `textColor`, `agencyName` |
| `GET /v1/transit/plan` | `from` *(requis)*, `to` *(requis)*, `depart_at` (`HH:MM`, `HH:MM:SS` ou ISO 8601, défaut heure UTC courante), `max_walk_meters` (`50..3000`, défaut `800`), `limit` (défaut `5`, max `10`) | Itinéraires `{ durationSeconds, transfers, departureTime, arrivalTime, legs: [{ kind: 'walk' \| 'transit', from, to, durationSeconds, distanceMeters?, departureTime?, arrivalTime?, route?, headsign?, stopCount? }] }` |

### Exemple `curl`
```bash
# Arrêts autour d'un point à Dakar
curl "http://localhost:3000/v1/transit/stops?at=14.671,-17.442&radius=1200"

# Lignes de bus importées pour le Sénégal
curl "http://localhost:3000/v1/transit/routes?country=sn&type=3"

# Planifier un trajet à 08:00 avec marche max 800 m
curl "http://localhost:3000/v1/transit/plan?from=14.671,-17.442&to=14.666,-17.435&depart_at=08:00:00&max_walk_meters=800"
```

---

[← 09. Cartes, Tuiles, SVG Statiques & Offline](./09-cartes-tuiles-styles-statiques-et-offline.md) | [Accueil](./README.md) | [11. Pipeline d'Import (geo-ops) & Catalogue Afrique →](./11-pipeline-import-geo-ops-et-catalogue-afrique.md)
