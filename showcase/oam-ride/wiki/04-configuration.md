# Configuration

Chaque partie a son `.env`, copié de son `.env.example`. Aucun n'est versionné. Une valeur manquante ou fausse arrête le démarrage, avec le nom de la variable.

## API, `api/.env`

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `DATABASE_URL` | la base de `docker-compose.yml` | Adresse de PostgreSQL |
| `JWT_SECRET` | à remplir | Signe les jetons, 32 caractères au moins |
| `OAM_URL` | `http://localhost:3005/v1` | Serveur OpenAfricaMaps |
| `OAM_API_KEY` | vide | Sa clé privée, s'il en demande une |
| `PORT` | `4200` | Port de l'API |
| `CORS_ORIGINS` | console et démonstration web | Pages autorisées, séparées par des virgules |
| `SERVICE_AREA` | `bamako` | Zone desservie : identifiant d'une limite d'OpenAfricaMaps |
| `SERVICE_TIME_ZONE` | `Africa/Bamako` | Heure de la nuit, des jours et des semaines |
| `PICKUP_MARGIN_METERS` | `5000` | Tolérance autour de la zone, au départ |
| `DROPOFF_MARGIN_METERS` | `15000` | La même, à l'arrivée |
| `TRUST_PROXY` | `0` | Nombre de proxys devant l'API |
| `SEED_PASSWORD` | dans l'exemple | Mot de passe des comptes de démonstration |

Quatre réglages ne sont pas dans l'exemple, parce qu'ils servent aux tests :

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OFFER_SECONDS` | `20` | Temps d'un chauffeur pour répondre |
| `SEARCH_SECONDS` | `90` | Durée totale de la recherche |
| `NO_SHOW_SECONDS` | `180` | Attente avant qu'un chauffeur puisse repartir |
| `RATE_LIMIT_FACTOR` | `1` | Multiplie les limites de débit |

## Console, `console/.env`

| Variable | Rôle |
| :--- | :--- |
| `API_URL` | L'API, vue du serveur de la console |
| `API_PUBLIC_URL` | L'API, vue du navigateur, pour le temps réel |
| `OAM_PUBLIC_URL`, `OAM_PUBLIC_KEY` | La carte, dessinée par le navigateur |
| `COOKIE_SECURE` | `true` en `https`. En `http`, un cookie « secure » se perd et la connexion échoue. Vrai si la variable manque |
| `SERVICE_TIME_ZONE` | Fuseau des dates affichées |

Ces valeurs sont lues au démarrage, pas à la construction : la même image sert partout.

## Application, `mobile/.env`

Ces valeurs sont écrites **dans** l'application à la construction. N'y mettez aucun secret.

| Variable | Rôle |
| :--- | :--- |
| `EXPO_PUBLIC_API_URL` | L'API |
| `EXPO_PUBLIC_OAM_URL`, `EXPO_PUBLIC_OAM_KEY` | Carte et recherche, avec une clé publique |
| `EXPO_PUBLIC_SIMULATE` | De 1 à 4 : conduite simulée et sa vitesse. Vide : rien |
| `EXPO_PUBLIC_DEMO_POSITION` | Position donnée quand l'appareil n'en a pas |

Laissez les deux dernières vides pour une vraie version.

`APP_VARIANT=production` interdit `http` dans l'application Android et iOS. Sans elle, `http` est permis : il faut pouvoir joindre un ordinateur de développement.

## Changer de ville

1. Importez le pays dans OpenAfricaMaps.
2. Donnez à `SERVICE_AREA` l'identifiant de la limite, trouvé avec `GET /v1/boundaries`.
3. Changez `SERVICE_TIME_ZONE`.
4. Dans `mobile/src/lib/config.ts` et `console/src/app/(central)/live.tsx`, changez le point central, qui ne sert qu'à ouvrir la carte et à écarter les lieux lointains de la recherche.
5. Dans la console, fixez les tarifs.

Les numéros de huit chiffres sont lus comme maliens (`api/src/domain/phone.ts`).
