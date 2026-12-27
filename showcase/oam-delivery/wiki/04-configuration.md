# Configuration

Trois fichiers, jamais suivis par git. L'API refuse de démarrer si une valeur manque ou ne va pas, et dit laquelle.

## `api/.env`

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `DATABASE_URL` | obligatoire | Base PostgreSQL avec PostGIS |
| `JWT_SECRET` | obligatoire, 32 caractères | Signe les jetons courts. La changer déconnecte tout le monde |
| `OAM_URL` | obligatoire | Serveur OpenAfricaMaps, avec `/v1` |
| `OAM_API_KEY` | vide | Clé **privée**, si votre serveur en demande une |
| `PORT` | `4300` | |
| `CORS_ORIGINS` | `http://localhost:4301,http://localhost:4302` | Pages qui ont le droit d'appeler l'API, séparées par des virgules |
| `SERVICE_AREA` | `bamako` | Zone desservie : identifiant d'une limite administrative d'OpenAfricaMaps |
| `SERVICE_TIME_ZONE` | `Africa/Bamako` | Horaires des commerces, jours des statistiques |
| `AREA_MARGIN_METERS` | `12000` | Tolérance autour de la zone |
| `COURIER_RADIUS_METERS` | `10000` | Au-delà, un livreur ne voit pas la commande |
| `OFFERS_PER_WAVE` | `3` | Livreurs prévenus en même temps |
| `OFFER_SECONDS` | `20` | Temps pour répondre |
| `SEARCH_SECONDS` | `900` | Durée totale de la recherche |
| `SHOP_ANSWER_SECONDS` | `600` | Sans réponse du commerce, la commande est refusée |
| `NO_SHOW_SECONDS` | `300` | Attente à la porte avant de pouvoir dire « personne » |
| `TRUST_PROXY` | `0` | Nombre de proxys devant l'API. À régler, sinon la limite de débit compte tout le monde ensemble |
| `RATE_LIMIT_FACTOR` | `1` | Multiplie les limites de débit. Pour les tests seulement |
| `SEED_PASSWORD` | voir l'exemple | Comptes de démonstration. Jamais en ligne |

## `console/.env`

| Variable | Rôle |
| :--- | :--- |
| `API_URL` | L'API vue du **serveur** de la console |
| `API_PUBLIC_URL` | L'API vue du **navigateur** : temps réel et photos |
| `OAM_PUBLIC_URL` | OpenAfricaMaps vu du navigateur |
| `OAM_PUBLIC_KEY` | Clé **publique**, limitée à votre domaine |
| `COOKIE_SECURE` | `true` dès que la console est en `https` |

## L'application

Les adresses se donnent à la compilation. Sans rien, elle vise `localhost`, ou `10.0.2.2` sur un émulateur Android.

| `--dart-define` | Rôle |
| :--- | :--- |
| `API_URL` | L'API, sans `/` final |
| `OAM_URL` | OpenAfricaMaps, avec `/v1` |
| `OAM_KEY` | Clé **publique**, limitée à cette application |

Pour la version web, `scripts/serve-web.mjs` lit les mêmes noms dans l'environnement, et `MOBILE_WEB_PORT` change le port.

**Tout ce qui est compilé dans l'application peut être lu.** N'y mettez jamais la clé privée.

## `.env` à la racine

Facultatif, pour `docker compose` : mot de passe de la base et adresses vues des conteneurs. Voir [`.env.example`](../.env.example).

## Tarifs

Les prix sont dans la base, et se règlent dans la console, **Tarifs**. Un nouveau tarif ne change pas les commandes déjà passées, ni un prix annoncé depuis moins de dix minutes.

| Véhicule | Départ | Compris | Par km | Commandes | Charge |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Moto | 500 F | 2 km | 100 F | 5 | 25 kg |
| Voiture | 1 500 F | 2 km | 250 F | 8 | 150 kg |
| Tricycle | 2 000 F | 2 km | 300 F | 6 | 500 kg |
| Camion | 6 000 F | 3 km | 600 F | 8 | 1 500 kg |

Le total est arrondi aux 25 F du dessus. Ces valeurs sont des exemples, pas une étude de prix.
