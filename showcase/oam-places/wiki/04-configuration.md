# 4. Configuration

Les variables sont lues dans `.env` et contrôlées au premier appel, par `src/lib/env.ts`. Une valeur manquante ou mal écrite arrête la requête avec un message qui la nomme. La construction n'en demande aucune.

## Application

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `DATABASE_URL` | oui | Adresse de la base PostGIS |
| `APP_URL` | oui | Adresse publique, sans barre finale. Elle sert aux liens partagés, au plan du site et au contrôle de l'origine des connexions. En `https://`, les témoins de connexion deviennent `Secure` et l'en-tête HSTS est envoyé |
| `BETTER_AUTH_SECRET` | oui | Signe les sessions. 32 caractères au moins. Le changer déconnecte tout le monde |

## OpenAfricaMaps

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `OAM_URL` | oui | Adresse de l'API, `/v1` compris, appelée par le serveur |
| `OAM_PUBLIC_URL` | non | Adresse appelée par le navigateur pour la carte. `OAM_URL` par défaut |
| `OAM_API_KEY` | non | Clé privée. Elle ne quitte jamais le serveur |
| `OAM_PUBLIC_KEY` | non | Clé publique, écrite dans la page pour la carte. Limitez-la à votre domaine |

Une clé publique n'a pas le droit de calculer un itinéraire. C'est pourquoi le guide le demande depuis son serveur.

## Ville

| Variable | Par défaut | Rôle |
| --- | --- | --- |
| `CITY_NAME` | `Bamako` | Nom affiché |
| `CITY_COUNTRY` | `ml` | Pays, en deux lettres |
| `CITY_CENTER` | `12.6392,-8.0028` | Centre, en `latitude,longitude` |
| `CITY_RADIUS_METERS` | `15000` | Rayon couvert, de 1 000 à 50 000 |
| `CITY_TIMEZONE` | `Africa/Bamako` | Fuseau, pour dire si un lieu est ouvert |

Changer de ville demande un serveur OpenAfricaMaps qui a ses données, puis un nouvel index : videz la table `guide_index`, il se recalculera à la visite suivante.

## Développement et tests

| Variable | Rôle |
| --- | --- |
| `DEMO_PASSWORD` | Mot de passe des comptes de `pnpm db:seed` |
| `DB_PASSWORD` | Mot de passe de la base créée par `docker-compose.yml`. À reporter dans `DATABASE_URL` |
| `DOCKER_OAM_URL` | `OAM_URL` vue depuis le conteneur de l'application |
| `BIND_ADDRESS` | Adresse où écoute le conteneur de l'application, `127.0.0.1` par défaut |
| `E2E_BROWSER` | `chrome` ou `msedge` : le navigateur de la machine pour les parcours |
| `E2E_PORT` | Port du site des parcours, 4110 par défaut |
| `E2E` | Posée par les parcours : coupe la limite des connexions. Ne la mettez jamais en production |

## Ports

| Service | Port |
| --- | --- |
| Application | 4100 |
| Base | 5541, sur 127.0.0.1 |
| Site et relais des parcours | 4110 et 4111 |
