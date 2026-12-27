# Configuration

Tout est dans `.env`, copié de `.env.example`. Rien de secret n'est dans le dépôt.

## Application

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `APP_KEY` | vide | Chiffre les sessions. `php artisan key:generate` |
| `APP_ENV`, `APP_DEBUG` | `local`, `true` | `production` et `false` en ligne |
| `APP_URL` | `http://localhost:4400` | Écrite dans les e-mails |
| `TRUSTED_PROXIES` | vide | L'adresse du proxy en https placé devant, ou `*` |
| `SESSION_LIFETIME` | `480` | Minutes sans activité avant de redemander le mot de passe |
| `SESSION_SECURE_COOKIE` | `false` | `true` derrière https |

## Base

`DB_HOST`, `DB_PORT` (5544), `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`. L'extension PostGIS est créée par la première migration : le compte doit en avoir le droit, ou un administrateur la crée avant.

La file, le cache et les sessions sont dans PostgreSQL. Pour Redis, mettez `redis` dans `QUEUE_CONNECTION`, `CACHE_STORE` et `SESSION_DRIVER`, et donnez `REDIS_HOST`.

## Temps réel

| Variable | Vue de | Défaut |
| :--- | :--- | :--- |
| `REVERB_APP_KEY` | navigateur et serveur | `oam-fleet-local` |
| `REVERB_APP_SECRET` | serveur seulement | à changer |
| `REVERB_SERVER_HOST`, `REVERB_SERVER_PORT` | l'adresse où Reverb écoute | `127.0.0.1`, `4401` |
| `REVERB_HOST`, `REVERB_PORT`, `REVERB_SCHEME` | l'application qui envoie | `127.0.0.1`, `4401`, `http` |
| `LIVE_HOST`, `LIVE_PORT`, `LIVE_SCHEME` | le navigateur qui écoute | `localhost`, puis comme au-dessus |
| `REVERB_ALLOWED_ORIGINS` | sites acceptés | `localhost,127.0.0.1` |

L'application et le navigateur ne voient pas toujours Reverb à la même adresse : dans Docker, l'une dit `reverb:8080` et l'autre `fleet.example.org:443`.

## OpenAfricaMaps

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `OAM_URL` | `http://localhost:3005/v1` | L'adresse appelée par le serveur |
| `OAM_PUBLIC_URL` | comme `OAM_URL` | L'adresse appelée par le navigateur, si elle est différente |
| `OAM_API_KEY` | vide | Clé privée. Ne quitte jamais le serveur |
| `OAM_PUBLIC_KEY` | vide | Clé publique, écrite dans les pages, limitée à votre site |
| `OAM_TIMEOUT` | `8` | Secondes avant d'abandonner |
| `OAM_MAX_RETRIES` | `1` | Nouvel essai après 429 ou 503 |
| `OAM_CACHE` | `true` | Garde une heure les réponses qui ne changent qu'avec la carte |

## E-mails

`MAIL_MAILER=log` écrit les messages dans `storage/logs` : invitations et mots de passe oubliés s'y lisent. En ligne, donnez un serveur SMTP. Une invitation montre aussi son lien à l'écran, pour l'envoyer autrement.

## Démonstration

`SEED_PASSWORD` est le mot de passe des comptes inventés. En production, `db:seed` et `fleet:simulate` refusent de tourner, sauf avec `ALLOW_DEMO=true`.

## Ce qui se règle à l'écran

Dans **Réglages**, chaque organisation choisit son nom, son fuseau horaire, sa limite de vitesse (chaque véhicule peut avoir la sienne), les minutes de silence avant une alerte, et la durée de garde des positions.

## Ports

| Port | Service |
| :--- | :--- |
| 4400 | Site et API des boîtiers |
| 4401 | Reverb, en développement |
| 5544 | PostgreSQL, sur la machine seulement |
