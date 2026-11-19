[Accueil](./README.md) › [11. Pipeline d'Import (geo-ops) & Catalogue Afrique](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) › **12. CLI oam, Doctor & Runbooks**

# 12 — CLI `oam`, Diagnostic `doctor` & Runbooks d'Exploitation

La ligne de commande **`oam`** ([`src/cli/oam.ts`](../../src/cli/oam.ts), alias `/usr/local/bin/oam` dans l'image worker via [`docker/bin/oam`](../../docker/bin/oam)) est l'interface opérationnelle principale pour administrer pays, imports, routage, tuiles, packs hors-ligne, Overture et GTFS.

---

## 1. Fonctionnement interne du CLI

- En développement local : `pnpm oam <commande>` (`ts-node src/cli/oam.ts`).
- En Docker Compose : `docker compose exec worker oam <commande>`.
- **Isolation du worker (`src/cli/oam.ts:110-114`)** : le CLI force `GEO_WORKER_ENABLED='false'` afin de ne pas lancer la boucle de scrutinisation ni le scheduler cron pendant une commande ponctuelle.
- **Comportement du flag `--wait` (`afterQueue`, lignes 289–325)** :
  - Sans `--wait` : met le job en file (`PENDING`) pour le processus `worker` et affiche l'identifiant du job.
  - Avec `--wait` : exécute immédiatement le job dans le processus courant via `GeoJobExecutorService.runNow()`, affiche étapes et logs, puis **chaîne automatiquement les jobs de suite `REBUILD_ROUTING` et `BUILD_TILES`** mis en file pendant cet appel (sauf si le worker de fond les a déjà réclamés entre-temps).

---

## 2. Référence complète des 16 commandes `oam`

| Catégorie | Commande & Arguments | Options | Effet |
| :--- | :--- | :--- | :--- |
| **Setup** | `oam help` / `--help` / `-h` | — | Affiche l'aide complète |
| | `oam doctor` | — | Exécute les diagnostics d'infrastructure (exit `0` si OK, `1` si erreur bloquante) |
| | `oam countries` | — | Liste les 54 pays africains avec `●` devant ceux déjà installés (fonctionne même sans `DATABASE_URL`) |
| **Pays** | `oam add <code...>` | `--schedule <S>` | Installe un ou plusieurs pays (`ml sn ci`) en `PENDING` avec leurs métadonnées du catalogue |
| | `oam remove <code> --yes` | `--yes` *(obligatoire)* | Supprime un pays, ses `geo_names` et toutes ses tables liées en cascades |
| | `oam enable <code>` / `oam disable <code>` | — | Rend un pays visible (`READY`/`PENDING`) ou masqué (`DISABLED`) dans l'API |
| | `oam schedule <code> <S\|default>` | — | Configure le planning OSM (`manual`, `daily`, `weekly`, `monthly`, cron 5 champs ou `default`) |
| **Données** | `oam import <code>` | `--wait` | Lance `IMPORT_COUNTRY` (frontières, PBF, staging, localités, rues, lieux) puis suit avec routage & tuiles |
| | `oam update [code...]` | `--force`, `--wait` | Vérifie Geofabrik (`HEAD`) pour les pays importés et ne ré-importe que ceux modifiés (ou tous avec `--force`) |
| | `oam routing` | `--wait` | Lance `REBUILD_ROUTING` pour tous les pays importés actifs |
| | `oam tiles` | `--wait` | Lance `BUILD_TILES` pour tous les pays importés actifs |
| | `oam offline-pack <id> --bbox <w,s,e,n>` | `--maxzoom <0..16>`, `--name "..."`, `--country XX` | Extrait une archive PMTiles bornée dans `data/offline/<id>.pmtiles` + `.meta.json` |
| | `oam import-overture <code> --file <path>` | `--file` *(requis)* | Importe un fichier Overture Places GeoJSON/GeoJSONSeq (dédup 50 m contre OSM) |
| | `oam import-gtfs <code> <zip-path>` | `--name <feed>` | Importe une archive GTFS ZIP de transport collectif dans PostGIS |
| **Jobs** | `oam status` | — | Affiche l'état, la date OSM, les compteurs et jobs actifs de chaque pays |
| | `oam jobs` | `--limit <N>` (défaut `15`) | Liste les travaux récents |
| | `oam job <id>` | — | Affiche la progression étape par étape (`✔`, `✖`, `–`, `…`) et les 10 derniers logs |

---

## 3. Diagnostic pré-vol `oam doctor` ([`src/cli/doctor.ts`](../../src/cli/doctor.ts))

`oam doctor` vérifie chaque prérequis avant de lancer un import long. Les vérifications marquées `optional: true` affichent `!` (avertissement non bloquant) ; les autres affichent `✖` et font échouer `doctor` :

| Vérification | Obligatoire ? | Ce qui est testé | Action si échec |
| :--- | :--- | :--- | :--- |
| `database` | Oui | Connexion PostgreSQL, `postgis_version()`, existence de la table `countries` | Démarrer Postgres, vérifier `DATABASE_URL`, lancer `pnpm db:migrate` |
| `osmium` | Oui | Image `openafricamaps-osmium` (`docker`) ou binaire `osmium --version` (`local`) | `docker build -f docker/osmium.Dockerfile -t openafricamaps-osmium .` |
| `osm2pgsql` | Oui | Image `iboates/osm2pgsql:latest` ou binaire local | `docker pull iboates/osm2pgsql:latest` |
| `osrm-extract` | Oui | Image OSRM épinglée ou binaire local | `docker pull` de l'image OSRM dans `docker-compose.yml` |
| `planetiler` / `pmtiles` | Oui (sauf `OAM_TILES_AFTER_IMPORT=false`) | Selon `OAM_BASEMAP_PROVIDER` (`oam` → `planetiler`, `protomaps` → `pmtiles`) | Pull image ou build image `worker` |
| `disk` | Avertissement (`< 10 Go`) / Bloquant si non inscriptible | Espace libre dans `OAM_DATA_DIR` (`>= 10 Go` conseillé) | Libérer de l'espace ou déplacer `OAM_DATA_DIR` |
| `memory` | Avertissement (`< 8 Go`) | RAM totale (`totalmem() >= 8 Go` recommandé pour OSRM sur grands pays) | Prévoir swap/RAM ou activer `OAM_ROUTING_SHARDS=regional` |
| `geofabrik` | Oui | `HEAD` sur `africa/mali-latest.osm.pbf` | Vérifier connectivité sortante ou configurer `OAM_EXTRACTS_BASE_URL` |
| `protomaps` | Avertissement | (Si `OAM_BASEMAP_PROVIDER=protomaps`) Reachability `builds.json` | Vérifier réseau ; repli garanti sur `oam` au premier build |
| `osrm` | Avertissement | `GET /nearest/v1/driving/0,0` sur la 1ʳᵉ URL de `OSRM_BASE_URL` | Normal avant le 1ᵉʳ `oam routing` |

---

## 4. Runbooks d'exploitation pas à pas

### Runbook 1 — Premier déploiement & import d'un pays (ex. Mali + Sénégal)
```bash
docker compose up -d
docker compose exec worker oam doctor
docker compose exec worker oam add ml sn
docker compose exec worker oam import ml --wait
docker compose exec worker oam import sn --wait
docker compose exec worker oam status
```

### Runbook 2 — Passer à Protomaps (serveur léger, zoom 15)
```bash
# Dans .env :
OAM_BASEMAP_PROVIDER=protomaps

# Redémarrer api & worker, puis reconstruire le basemap :
docker compose up -d api worker
docker compose exec worker oam tiles --wait
```
*(Pour revenir à Planetiler : remettre `OAM_BASEMAP_PROVIDER=oam`, redémarrer et relancer `oam tiles --wait`.)*

### Runbook 3 — Passer en sharding OSRM régional (multi-pays continental)
```bash
# Dans .env :
OAM_ROUTING_SHARDS=regional

docker compose up -d worker
docker compose exec worker oam routing --wait
```
Les graphes sont générés dans `data/osrm/<north|west|central|east|southern>/<profile>/<version>/`.

### Runbook 4 — Ajouter le profil piéton (`foot`) et vélo (`bicycle`)
```bash
# Dans .env :
OAM_PROFILES=car,moto,tricycle,truck,foot,bicycle
OSRM_FOOT_URL=http://osrm-foot:5000
OSRM_BIKE_URL=http://osrm-bike:5000

docker compose up -d
docker compose exec worker oam routing --wait
```

### Runbook 5 — Injecter des vitesses de circulation mesurées par votre flotte
```bash
curl -X POST http://localhost:3000/v1/admin/geo/routing/traffic-speeds \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "segments": [
      { "fromOsmNodeId": 123456789, "toOsmNodeId": 987654321, "speedKmh": 18 }
    ],
    "rebuild": true
  }'
```

### Runbook 6 — Générer un pack cartographique hors-ligne pour une ville
```bash
docker compose exec worker oam offline-pack bamako \
  --bbox -8.12,12.52,-7.88,12.72 \
  --maxzoom 14 \
  --name "Grand Bamako" \
  --country ML
```

### Runbook 7 — Enrichir avec Overture Maps Places & GTFS
```bash
docker compose exec worker oam import-overture ml --file /data/overture-ml.geojsonseq
docker compose exec worker oam import-gtfs sn /data/dakar-transit.zip --name ddd
```

### Runbook 8 — Résolution des incidents courants

| Symptôme | Cause probable | Résolution |
| :--- | :--- | :--- |
| `503 TILES_NOT_READY` sur `/v1/tiles/basemap/...` | Aucun build PMTiles n'a encore abouti | `oam tiles --wait` et inspecter `oam job <id>` |
| `503 ROUTING_ENGINE_UNAVAILABLE` pour `walking` / `cycling` | `OSRM_FOOT_URL` / `OSRM_BIKE_URL` non démarrés ou profils absents de `OAM_PROFILES` | Ajouter `foot,bicycle` à `OAM_PROFILES`, démarrer `osrm-foot`/`osrm-bike`, relancer `oam routing --wait` |
| `409 Un travail est déjà en cours pour ce pays` | Un job `PENDING` ou `RUNNING` existe déjà | Consulter `oam jobs`, attendre la fin ou annuler si `PENDING` via `POST /v1/admin/geo/jobs/:id/cancel` |
| `503 The admin API is disabled` | `OAM_ADMIN_TOKEN` non configuré | Définir `OAM_ADMIN_TOKEN` dans `.env` et redémarrer `api` |
| `P1001` / erreur SSL sur BDD distante | `DATABASE_URL` invalide ou SSL requis | Vérifier `DATABASE_URL` (`pg-pool.factory.ts` active SSL auto pour Neon/Supabase/Render/production) |

---

[← 11. Pipeline d'Import (geo-ops) & Catalogue Afrique](./11-pipeline-import-geo-ops-et-catalogue-afrique.md) | [Accueil](./README.md) | [13. SDK @openafricamaps/sdk & Migration →](./13-sdk-officiel-et-migration.md)
