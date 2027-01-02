# Installation

## Ce qu'il faut

- Un serveur Linux **amd64** avec Docker et Docker Compose.
- **8 Go de mémoire** conseillés et au moins 10 Go de disque libre. Pour le Mali, avec voiture et moto, la base, Redis et les deux moteurs de trajet occupent environ 2 Go au repos. L'import demande davantage : le calcul des routes prend jusqu'à **17 fois la taille du fichier** OpenStreetMap, tous pays réunis. Pour le Mali (174 Mo), c'est 3 Go de plus ; pour 1 Go de fichiers, 17 Go. Les 54 pays pèsent 8 Go : il faut alors une grosse machine. Sinon, cachez une partie des pays avec `oam disable <code>` avant `oam routing` : un pays caché quitte les routes, la carte **et** la recherche.
- Un accès internet pendant les imports.

## En une commande

```bash
git clone https://github.com/openafricamaps/openafricamaps.git
cd openafricamaps/OpenAfricaMaps
./scripts/install.sh ml sn
```

Le script crée `.env` avec cinq secrets tirés au hasard (PostgreSQL, Redis, administration, métriques, première clé d'API), démarre les services, puis importe les pays demandés (`ml` si vous n'en donnez aucun). Il télécharge les images de la version demandée si elles existent, sinon il les construit ; `OAM_BUILD_LOCAL=true` force la construction. Pour aller plus vite, demandez [les images publiées](#utiliser-les-images-publiées).

Pour le Mali, comptez environ 40 minutes sur un ordinateur à 8 cœurs, construction des images comprise. Sous Windows, avec Docker Desktop, lancez le script depuis Git Bash.

Votre clé se trouve dans `.env`, à la ligne `OAM_API_KEYS` :

```bash
API_KEY=$(grep '^OAM_API_KEYS=' .env | cut -d= -f2-)
curl -H "Authorization: Bearer $API_KEY" "http://localhost:3000/v1/regions/countries"
```

### Choisir les ports

Si un port est déjà pris, Docker refuse de démarrer le service (`port is already allocated`). Donnez-en d'autres devant la commande :

```bash
API_PORT=3005 POSTGRES_PORT=5434 REDIS_PORT=6380 OSRM_CAR_PORT=5011 OSRM_MOTO_PORT=5013 ./scripts/install.sh ml
```

Le script les écrit dans le `.env` qu'il crée. Si `.env` existe déjà, ajoutez-y ces lignes vous-même, puis lancez `docker compose up -d`.

Le [site](../../../openafricamaps-site/README.md) et les [exemples](../../../showcase/README.md) cherchent le service sur le port **3005** : avec `API_PORT=3005`, ils le trouvent sans autre réglage.

### Utiliser les images publiées

Chaque version est publiée avec ses deux images, `api` et `worker`, que tout le monde peut télécharger. La plus récente est la version d'essai `1.0.0-rc.3`. Une version d'essai ne devient jamais `latest` : sans numéro, le script ne trouve donc rien et construit les images sur place.

```bash
OAM_VERSION=1.0.0-rc.3 ./scripts/install.sh ml
echo 'OAM_VERSION=1.0.0-rc.3' >> .env        # après l'installation, pour les prochains démarrages
```

## À la main

```bash
cp .env.example .env                              # puis remplir les secrets, voir plus bas
mkdir -p data/{extracts,osrm,tiles,offline,sources,tmp}
sudo chown -R 1000:1000 data                      # les services tournent avec l'utilisateur 1000
docker compose up -d
docker compose exec worker oam doctor             # vérifie que tout est prêt
docker compose exec worker oam add ml
docker compose exec worker oam import ml --wait   # import, puis routes et carte
```

> [!IMPORTANT]
> Avec Docker, l'API tourne toujours en mode production. **Sans aucune clé, elle refuse les requêtes** (`503`). Ajoutez une clé dans `OAM_API_KEYS`, ou écrivez `OAM_AUTH_MODE=open` si vous voulez vraiment une API ouverte à tous.

## Mettre en production

Dans `.env`, remplissez `OAM_DOMAIN` (votre nom de domaine) et `OAM_TLS_EMAIL` (l'adresse prévenue en cas de problème de certificat), puis :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Ce second fichier ajoute **Caddy**, qui obtient le certificat HTTPS, compresse les réponses et ferme `/metrics` à l'extérieur. L'API, la base et Redis n'écoutent que sur la machine elle-même.

À vérifier avant d'ouvrir le service :

1. Secrets longs et différents : `POSTGRES_PASSWORD` et `REDIS_PASSWORD` (sans eux, rien ne démarre ici), `OAM_ADMIN_TOKEN` (32 caractères au moins), `OAM_METRICS_TOKEN`, `OAM_API_KEYS`.
2. `OAM_PUBLIC_URL` rempli, pour que les liens de la carte ne dépendent pas de la requête reçue.
3. Une clé **publique** pour les pages web et les applications, une clé **secrète** pour vos serveurs : voir [les clés](API.md#les-clés).
4. `/v1/docs` laissé fermé, et `ADMIN_CORS_ORIGIN` vide : les pages d'administration de l'API n'en ont pas besoin.
5. `/admin` protégé par un `OAM_ADMIN_TOKEN` long. Si personne ne s'en sert depuis internet, `OAM_ADMIN_UI=false` ferme ces pages.

PostgreSQL ne lit `POSTGRES_PASSWORD` qu'à son tout premier démarrage. Si votre base existe déjà avec le mot de passe `postgres`, changez-le d'abord dans la base, puis écrivez le même dans `.env` :

```bash
docker compose exec postgres psql -U postgres -c "ALTER USER postgres PASSWORD 'le-nouveau'"
```

### Avec un CDN

Un CDN garde des copies près des utilisateurs.

- **À mettre en cache** : `/static/maps/*` toujours. Si le service est ouvert sans clé, aussi `/v1/maps/tiles/*`, `/v1/maps/static*`, `/v1/maps/offline/packs/*/download` et `/search`. Laissez passer l'en-tête `Range`, qui permet de ne lire qu'un morceau de fichier.
- **Respectez l'en-tête `Cache-Control` de l'API** : elle marque `private` une réponse obtenue avec une clé, et `no-store` une erreur. Pour garder aussi les réponses obtenues avec une clé, le CDN doit vérifier la clé lui-même à chaque demande.
- **À ne jamais mettre en cache** : `/v1/maps/styles*` (la réponse peut contenir la clé), les recherches, les trajets, `/v1/admin/*` et `/metrics`.

## Les réglages

Tout se règle dans `.env`, une ligne par réglage : `NOM=valeur`. Beaucoup, comme le fournisseur de la carte, la fréquence des mises à jour ou les limites, se changent aussi [sur la page `/admin`](Exploitation.md#fonctions-et-réglages), sans redémarrer ; ce choix passe alors avant `.env`. Le fichier d'exemple, `.env.example`, ne contient que l'essentiel :

| À remplir | Quand |
| :--- | :--- |
| Les secrets : `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `OAM_API_KEYS`, `OAM_ADMIN_TOKEN`, `OAM_METRICS_TOKEN` | Toujours ; le script d'installation s'en charge |
| L'adresse publique : `OAM_DOMAIN`, `OAM_TLS_EMAIL`, `OAM_PUBLIC_URL` | Pour un serveur ouvert sur internet |
| Les modes de trajet : `OAM_PROFILES` | Pour ajouter camion, tricycle, piéton ou vélo |
| `DATABASE_URL`, `OSRM_BASE_URL`, `OSRM_MOTO_URL` | Pour développer, quand l'API tourne hors de Docker |

Tous les autres ont une valeur par défaut, donnée ci-dessous. Pour en changer un, **ajoutez sa ligne** dans `.env`, par exemple `OAM_UPDATE_SCHEDULE=daily`. Un ancien `.env` plus long reste valable.

Après un changement dans `.env`, relancez `docker compose up -d` : les services concernés redémarrent avec la nouvelle valeur.

### Serveur

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `PORT`, `API_PORT` | `3000` | Port de l'API ; port vu de la machine avec Docker |
| `NODE_ENV` | `development` | `production` avec Docker |
| `TRUST_PROXY` | vide | Nombre de proxys devant l'API, pour connaître la vraie adresse du client. `1` par défaut avec le fichier de production (Caddy) ; mettez `2` derrière un CDN |
| `CORS_ORIGIN` | tous | Sites autorisés à appeler l'API depuis un navigateur |
| `ADMIN_CORS_ORIGIN` | aucun | Autres sites autorisés à appeler l'administration depuis un navigateur. Inutile pour `/admin` |
| `OAM_PUBLIC_URL` | déduite | Adresse publique, utilisée dans les liens de la carte |
| `OAM_SWAGGER_ENABLED` | fermé en production | `true` ouvre la documentation interactive `/v1/docs` |
| `OAM_SWAGGER_INCLUDE_ADMIN` | non en production | `true` y ajoute l'administration |
| `LOG_FORMAT` | texte | `json` pour des journaux structurés. `json` par défaut avec le fichier de production |
| `OAM_ERRORS_DOCS_URL` | page [API](API.md#les-erreurs) | Adresse citée dans les erreurs |
| `THROTTLE_TTL`, `THROTTLE_LIMIT` | `60`, `100` | Limite par adresse IP, hors API publique. N'écrivez pas `0` : cela bloque tout, même `/health` |

### Base et cache

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `postgres`, `postgres`, `oam` | Accès à la base. **Changez le mot de passe** avant le premier démarrage : ensuite, PostgreSQL garde l'ancien |
| `POSTGRES_PORT`, `REDIS_PORT` | `5433`, `6379` | Ports sur la machine |
| `REDIS_MAXMEMORY` | `256mb` | Mémoire du cache avec Docker. Quand elle est pleine, les réponses les moins utilisées partent |
| `DATABASE_URL` | déjà réglé avec Docker | Hors Docker : adresse de la base, avec le même mot de passe |
| `DATABASE_SSL`, `DATABASE_SSL_CA`, `DATABASE_SSL_INSECURE` | vide | Connexion chiffrée à une base distante ; certificat ; désactivation du contrôle (développement seulement ; `DATABASE_SSL_REJECT_UNAUTHORIZED=false` fait la même chose hors Docker) |
| `PRISMA_LOG_QUERIES` | non | Affiche les requêtes SQL |
| `REDIS_URL`, ou `REDIS_HOST` + `REDIS_PORT` + `REDIS_PASSWORD` | déjà réglé avec Docker | Hors Docker : accès au cache. Sans réglage, celui de la machine, avec le mot de passe de `REDIS_PASSWORD` |

### Accès

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_AUTH_MODE` | vide | `open` ouvre l'API à tous, même en production, tant qu'aucune clé n'existe |
| `OAM_API_KEYS` | vide | Clés secrètes avec tous les droits, pour vos serveurs, séparées par des virgules. Les clés publiques ou limitées se créent [par l'administration](Exploitation.md#les-clés-daccès) |
| `OAM_RATE_LIMIT_PER_MINUTE` | `600` | Requêtes par minute et par clé ; `0` enlève la limite |
| `OAM_ADMIN_TOKEN` | vide = fermée | Ouvre l'administration |
| `OAM_ADMIN_UI` | `true` | `false` ferme les pages d'administration (`/admin`). Les adresses `/v1/admin` restent ouvertes avec le code |
| `OAM_METRICS_TOKEN` | vide = fermées | Ouvre les métriques en production |

### Trajets

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_PROFILES` | `car,moto` | Modes utilisés : `car`, `moto`, `tricycle`, `truck`, `foot`, `bicycle`. Voir [Ajouter un mode](Itineraires.md#ajouter-un-mode) |
| `OSRM_BASE_URL`, `OSRM_MOTO_URL`, `OSRM_TRICYCLE_URL`, `OSRM_TRUCK_URL`, `OSRM_FOOT_URL`, `OSRM_BIKE_URL` | déjà réglé avec Docker | Sans Docker : adresse de chaque moteur. Plusieurs adresses possibles, séparées par des virgules : la suivante sert de secours |
| `OSRM_CAR_PORT`, `OSRM_MOTO_PORT`, `OSRM_TRICYCLE_PORT`, `OSRM_TRUCK_PORT`, `OSRM_FOOT_PORT`, `OSRM_BIKE_PORT` | `5001`, `5003` à `5007` | Ports sur la machine |
| `OAM_ROUTING_AFTER_IMPORT` | `true` | Recalculer les routes après un import |
| `OAM_TRAFFIC_PROFILE` | éteint | `urban` allonge les durées aux heures de pointe |
| `OAM_RUSH_HOURS` | `07:30-09:30,17:00-19:30` | Heures de pointe, à l'heure du pays traversé |
| `OAM_RUSH_DAYS` | `mon,tue,wed,thu,fri` | Jours concernés, parmi `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |
| `OAM_RUSH_FACTOR`, `OAM_RUSH_FACTOR_MOTO` | `1.35`, `1.15` | Allongement des durées aux heures de pointe ; la seconde valeur sert à la moto et au tricycle |
| `OAM_ETA_FACTOR` | `1` | Multiplie toutes les durées, si vos trajets réels sont plus lents ou plus rapides |

### Carte

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_BASEMAP_PROVIDER` | `protomaps` | `protomaps` ou `oam` : voir [Cartes](Cartes-et-hors-ligne.md#les-deux-façons-de-fabriquer-la-carte). |
| `OAM_PROTOMAPS_BUILDS_URL`, `OAM_PROTOMAPS_FILES_URL` | serveurs Protomaps | Copie personnelle des fichiers Protomaps |
| `OAM_PLANETILER_MEMORY` | `2g` | Mémoire donnée à Planetiler |
| `OAM_TILES_AFTER_IMPORT` | `true` | Refaire la carte après un import |

### Import et recherche

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_UPDATE_SCHEDULE` | `weekly` | Fréquence : `manual`, `daily`, `weekly`, `monthly` ou expression cron |
| `OAM_UPDATE_WINDOW` | `02:00-05:00` | Heures permises pour vérifier (sans effet sur une expression cron). `00:00-23:59` pour toute heure |
| `TZ` | `UTC` | Fuseau horaire de ces heures. Hors Docker, celui de la machine |
| `GEO_WORKER_ENABLED` | `true` | Faire les travaux dans ce programme. `false` pour l'API avec Docker |
| `OAM_DATA_DIR` | `./data` | Dossier des fichiers. Pour les conteneurs, il est fixé par Compose |
| `OAM_EXTRACTS_BASE_URL` | Geofabrik | Copie des extraits OpenStreetMap |
| `OAM_BOUNDARIES_BASE_URL` | GitHub | Copie des fichiers de limites (`ml.geojson.gz`…) |
| `OAM_TOOLS` | `docker` | `docker` lance un conteneur par outil, `local` utilise les outils installés (cas du worker) |
| `OAM_DOCKER_NETWORK`, `OAM_DOCKER_DB_HOST` | `openafricamaps_default`, `postgres` | Réseau et base vus par les outils en mode `docker` |
| `OAM_OSMIUM_IMAGE`, `OAM_OSM2PGSQL_IMAGE`, `OAM_OSRM_IMAGE`, `OAM_PLANETILER_IMAGE`, `OAM_PMTILES_IMAGE` | images fixées | Autres images pour ces outils, en mode `docker` |
| `OAM_OSRM_PROFILES_DIR` | `/opt` | Dossier des règles de conduite, en mode `local` |
| `GEOCODING_LIMIT` | `6` | Nombre de réponses du moteur d'adresses |
| `GEOCODING_CACHE_TTL_SECONDS` | `86400` | Durée de garde des réponses d'adresses |
| `OAM_DEFAULT_RADIUS_METERS` | `5000` | Rayon de recherche autour d'un point, quand la demande n'en donne pas |
| `OAM_DEFAULT_LANGUAGE` | `fr` | Langue des réponses quand la demande n'en donne pas : `fr`, `en`, `ar`, `pt`, `sw` |

### Limites d'une demande

Elles protègent la machine. Le maximum est ce que le moteur de trajet accepte. Les valeurs en cours sont dans `limits`, sur `GET /v1/capabilities`.

| Variable | Défaut | Maximum | Rôle |
| :--- | :--- | :--- | :--- |
| `OAM_MAX_BATCH_ITEMS` | `100` | `500` | Adresses ou points d'un lot |
| `OAM_MAX_WAYPOINTS` | `25` | `100` | Points d'un trajet |
| `OAM_MAX_TOUR_STOPS` | `50` | `100` | Arrêts d'une tournée |
| `OAM_MAX_FLEET_VEHICLES`, `OAM_MAX_FLEET_STOPS` | `20`, `80` | `50`, `99` | Livreurs et arrêts d'une tournée partagée |
| `OAM_MAX_MATRIX_SIDE`, `OAM_MAX_MATRIX_CELLS` | `25`, `300` | `100`, `10000` | Tableau des distances : points par côté, cases en tout |
| `OAM_MAX_ISOCHRONE_MINUTES` | `60` | `120` | Durée d'une zone de temps de trajet |
| `OAM_MAX_GEOFENCE_POINTS`, `OAM_MAX_GEOFENCE_ZONES` | `100`, `50` | `1000`, `200` | Points et zones à comparer |

### Exploitant

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_OPERATOR_NAME` | vide | Nom de l'exploitant, affiché sur la page `/legal` |
| `OAM_OPERATOR_CONTACT` | vide | Son adresse e-mail, ou un lien `https://…` |

### Docker et installation

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_DOMAIN`, `OAM_TLS_EMAIL` | `localhost`, `admin@example.org` | En production : domaine servi par Caddy ; adresse donnée pour le certificat HTTPS |
| `OAM_VERSION` | `latest` | Version des images de l'API et du worker. À remplir tant qu'il n'y a que des versions d'essai : voir [les images publiées](#utiliser-les-images-publiées) |
| `OAM_API_IMAGE`, `OAM_WORKER_IMAGE` | images du projet | Autres images pour l'API et le worker |
| `OAM_BUILD_LOCAL` | `false` | Devant la commande `install.sh`, pas dans `.env` : `true` construit les images sur place |

## Développer sur sa machine

Il faut Node.js 22, pnpm 11 et Docker. L'API tourne directement sur la machine, la base et les outils restent dans Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres redis
pnpm prisma:generate && pnpm db:migrate && pnpm seed
pnpm start:dev
```

Dans un second terminal :

```bash
pnpm oam doctor
pnpm oam add ml
pnpm oam import ml --wait
docker compose up -d osrm-car osrm-moto
```

L'API écoute sur le port 3000. Pour le site et les exemples, ajoutez `PORT=3005` dans `.env`. Si un port de la base ou des moteurs change, changez-le aussi dans `DATABASE_URL`, `OSRM_BASE_URL` et `OSRM_MOTO_URL`.

Dans ce mode, l'API est ouverte tant qu'il n'y a aucune clé, ni dans `OAM_API_KEYS` ni dans l'administration, et fait elle-même les travaux d'import. Le premier import prépare ses outils : il télécharge leurs images Docker et construit celle d'`osmium`, une seule fois.
