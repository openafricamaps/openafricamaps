# Installation

## Ce qu'il faut

- Un serveur Linux **amd64** avec Docker et Docker Compose.
- **8 Go de mémoire** conseillés et au moins 10 Go de disque libre. Pour le Mali, avec voiture et moto, la base, Redis et les deux moteurs de trajet occupent environ 2 Go au repos. L'import demande davantage, surtout pour un grand pays.
- Un accès internet pendant les imports.

## En une commande

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps
./scripts/install.sh ml sn
```

Le script crée `.env` avec cinq secrets tirés au hasard (PostgreSQL, Redis, administration, métriques, première clé d'API), démarre les services, puis importe les pays demandés (`ml` si vous n'en donnez aucun). Il utilise les images déjà construites si elles existent, sinon il les construit ; `OAM_BUILD_LOCAL=true` force la construction.

Votre clé se trouve dans `.env`, à la ligne `OAM_API_KEYS` :

```bash
API_KEY=$(grep '^OAM_API_KEYS=' .env | cut -d= -f2-)
curl -H "Authorization: Bearer $API_KEY" "http://localhost:3000/v1/countries"
```

## À la main

```bash
cp .env.example .env                              # puis remplir les secrets, voir plus bas
docker compose up -d
docker compose exec worker oam doctor             # vérifie que tout est prêt
docker compose exec worker oam add ml
docker compose exec worker oam import ml --wait   # import, puis routes et carte
```

> [!IMPORTANT]
> Avec Docker, l'API tourne toujours en mode production. **Sans aucune clé, elle refuse les requêtes** (`503`). Ajoutez une clé dans `OAM_API_KEYS`, ou écrivez `OAM_AUTH_MODE=open` si vous voulez vraiment une API ouverte à tous.

## Mettre en production

```bash
OAM_DOMAIN=cartes.exemple.org OAM_TLS_EMAIL=admin@exemple.org \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Ce second fichier ajoute **Caddy**, qui obtient le certificat HTTPS, compresse les réponses et ferme `/metrics` à l'extérieur. L'API, la base et Redis n'écoutent que sur la machine elle-même.

À vérifier avant d'ouvrir le service :

1. Secrets longs et différents : `POSTGRES_PASSWORD`, `REDIS_PASSWORD` (obligatoire ici), `OAM_ADMIN_TOKEN` (32 caractères au moins), `OAM_METRICS_TOKEN`, `OAM_API_KEYS`.
2. `OAM_PUBLIC_URL` rempli, pour que les liens de la carte ne dépendent pas de la requête reçue.
3. Une clé **publique** pour les pages web et les applications, une clé **secrète** pour vos serveurs : voir [les clés](API.md#les-clés).
4. `/v1/docs` laissé fermé, et `ADMIN_CORS_ORIGIN` vide si aucun site d'administration n'appelle l'API.

### Avec un CDN

Un CDN garde des copies près des utilisateurs.

- **À mettre en cache** : `/v1/tiles/*`, `/v1/maps/static*`, `/static/maps/*`, `/v1/offline/packs/*/download` et `/search`. Laissez passer l'en-tête `Range`, qui permet de ne lire qu'un morceau de fichier.
- **À ne jamais mettre en cache** : `/v1/maps/styles*` (la réponse peut contenir la clé), les recherches, les trajets, `/v1/admin/*` et `/metrics`.

## Les réglages

Tout se règle par variables d'environnement, dans `.env`. Seuls les secrets sont indispensables.

> [!WARNING]
> **Limite connue.** Avec Docker Compose, les variables marquées ◆ ne sont pas transmises aux services : les écrire dans `.env` n'a aucun effet. En attendant une correction, ajoutez-les dans un fichier `docker-compose.override.yml` :
> ```yaml
> services:
>   api:
>     environment:
>       OAM_RATE_LIMIT_PER_MINUTE: '1200'
> ```
> Si vous lancez Compose avec `-f`, ajoutez aussi ce fichier avec `-f`.

### Serveur

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `PORT`, `API_PORT` | `3000` | Port de l'API ; port vu de la machine avec Docker |
| `NODE_ENV` | `development` | `production` avec Docker |
| `TRUST_PROXY` ◆ | vide | Nombre de proxys devant l'API, pour connaître la vraie adresse du client. Mis à `1` par le fichier de production |
| `CORS_ORIGIN` | tous | Sites autorisés à appeler l'API depuis un navigateur |
| `ADMIN_CORS_ORIGIN` | aucun | Sites autorisés à appeler l'administration depuis un navigateur |
| `OAM_PUBLIC_URL` | déduite | Adresse publique, utilisée dans les liens de la carte |
| `OAM_SWAGGER_ENABLED` | fermé en production | `true` ouvre la documentation interactive `/v1/docs` |
| `OAM_SWAGGER_INCLUDE_ADMIN` ◆ | non en production | `true` y ajoute l'administration |
| `LOG_FORMAT` ◆ | texte | `json` pour des journaux structurés. Mis à `json` par le fichier de production |
| `OAM_ERRORS_DOCS_URL` ◆ | page [API](API.md#les-erreurs) | Adresse citée dans les erreurs |
| `THROTTLE_TTL`, `THROTTLE_LIMIT` ◆ | `60`, `100` | Limite par adresse IP, hors API publique |

### Base et cache

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `postgres`, `postgres`, `oam` | Accès à la base. **Changez le mot de passe** |
| `POSTGRES_PORT`, `REDIS_PORT` | `5433`, `6379` | Ports sur la machine |
| `DATABASE_URL` | base locale | Adresse de la base, hors Docker |
| `DATABASE_SSL`, `DATABASE_SSL_CA`, `DATABASE_SSL_INSECURE` | vide | Connexion chiffrée à une base distante ; certificat ; désactivation du contrôle (développement seulement ; `DATABASE_SSL_REJECT_UNAUTHORIZED=false` ◆ fait la même chose) |
| `PRISMA_LOG_QUERIES` ◆ | non | Affiche les requêtes SQL |
| `REDIS_URL`, ou `REDIS_HOST` + `REDIS_PORT` + `REDIS_PASSWORD` | local | Accès au cache |

### Accès

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_AUTH_MODE` | vide | `open` ouvre l'API à tous, même en production |
| `OAM_API_KEYS` | vide | Clés secrètes, pour vos serveurs |
| `OAM_PUBLIC_KEYS` | vide | Clés publiques, pour navigateurs et applications |
| `OAM_KEY_ALLOWED_ORIGINS` | vide | Sites autorisés à utiliser les clés publiques |
| `OAM_API_KEYS_FILE` | vide | Fichier JSON de clés, relu toutes les 15 s |
| `OAM_RATE_LIMIT_PER_MINUTE` ◆ | `600` | Requêtes par minute et par clé ; `0` enlève la limite |
| `OAM_ADMIN_TOKEN` | vide = fermée | Ouvre l'administration |
| `OAM_METRICS_TOKEN` | vide = fermées | Ouvre les métriques en production |

### Trajets

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_PROFILES` | `car,moto` | Modes à calculer : `car`, `moto`, `tricycle`, `truck`, `foot`, `bicycle` |
| `OSRM_BASE_URL`, `OSRM_MOTO_URL` | local | Moteurs voiture et moto. Plusieurs adresses possibles, séparées par des virgules : la suivante sert de secours |
| `OSRM_TRICYCLE_URL`, `OSRM_TRUCK_URL`, `OSRM_FOOT_URL`, `OSRM_BIKE_URL` | vide | Moteurs des autres modes : voir [Itinéraires](Itineraires.md#ajouter-un-mode) |
| `OSRM_CAR_PORT`, `OSRM_MOTO_PORT`, `OSRM_TRICYCLE_PORT`, `OSRM_TRUCK_PORT`, `OSRM_FOOT_PORT`, `OSRM_BIKE_PORT` | `5001`, `5003` à `5007` | Ports sur la machine |
| `OAM_ROUTING_AFTER_IMPORT` ◆ | `true` | Recalculer les routes après un import |
| `OAM_TRAFFIC_PROFILE` ◆ | éteint | `urban` allonge les durées aux heures de pointe |
| `OAM_ETA_FACTOR` ◆ | `1` | Multiplie toutes les durées, si vos trajets réels sont plus lents ou plus rapides |

### Carte

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_BASEMAP_PROVIDER` | `protomaps` | `protomaps` ou `oam` : voir [Cartes](Cartes-et-hors-ligne.md#les-deux-façons-de-fabriquer-la-carte). Hors Docker et sans réglage, le code prend `oam` |
| `OAM_PROTOMAPS_BUILDS_URL`, `OAM_PROTOMAPS_FILES_URL` | serveurs Protomaps | Copie personnelle des fichiers Protomaps |
| `OAM_PLANETILER_MEMORY` | `2g` | Mémoire donnée à Planetiler |
| `OAM_TILES_AFTER_IMPORT` ◆ | `true` | Refaire la carte après un import |

### Import et recherche

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_UPDATE_SCHEDULE` | `weekly` | Fréquence : `manual`, `daily`, `weekly`, `monthly` ou expression cron |
| `OAM_UPDATE_WINDOW` | `02:00-05:00` | Heures permises pour vérifier (sans effet sur une expression cron) |
| `TZ` | `UTC` | Fuseau horaire de ces heures |
| `GEO_WORKER_ENABLED` | `true` | Faire les travaux dans ce programme. `false` pour l'API avec Docker |
| `OAM_DATA_DIR` | `./data` | Dossier des fichiers. Pour les conteneurs, il est fixé par Compose |
| `OAM_EXTRACTS_BASE_URL` ◆ | Geofabrik | Copie des extraits OpenStreetMap |
| `OAM_TOOLS` | `docker` | `docker` lance un conteneur par outil, `local` utilise les outils installés (cas du worker) |
| `OAM_DOCKER_NETWORK`, `OAM_DOCKER_DB_HOST` | `openafricamaps_default`, `postgres` | Réseau et base vus par les outils en mode `docker` |
| `OAM_OSMIUM_IMAGE`, `OAM_OSM2PGSQL_IMAGE`, `OAM_OSRM_IMAGE`, `OAM_PLANETILER_IMAGE`, `OAM_PMTILES_IMAGE` | images fixées | Autres images pour ces outils, en mode `docker` |
| `OAM_OSRM_PROFILES_DIR` | `/opt` | Dossier des règles de conduite, en mode `local` |
| `GEOCODING_LIMIT` ◆ | `6` | Nombre de réponses du moteur d'adresses |
| `GEOCODING_CACHE_TTL_SECONDS` ◆ | `86400` | Durée de garde des réponses d'adresses |

### Docker et installation

`OAM_VERSION`, `OAM_API_IMAGE` et `OAM_WORKER_IMAGE` choisissent les images. `OAM_BUILD_LOCAL` force leur construction par le script. `OAM_DOMAIN` et `OAM_TLS_EMAIL` servent à Caddy.

## Développer sur sa machine

Il faut Node.js 22, pnpm 11 et Docker. L'API tourne directement sur la machine, la base et les outils restent dans Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres redis
pnpm prisma:generate && pnpm db:migrate && pnpm seed
docker build -f docker/osmium.Dockerfile -t openafricamaps-osmium .   # une seule fois
pnpm start:dev
```

Dans un second terminal :

```bash
pnpm oam doctor
pnpm oam add ml
pnpm oam import ml --wait
docker compose up -d osrm-car osrm-moto
```

Dans ce mode, l'API est ouverte sans clé et fait elle-même les travaux d'import.
