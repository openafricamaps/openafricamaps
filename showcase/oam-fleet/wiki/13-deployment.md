# Déploiement

## Avec Docker

Une seule image, cinq rôles : `migrate` s'arrête après les migrations, puis `web`, `queue`, `reverb` et `scheduler` démarrent.

```bash
cp .env.example .env     # puis réglez-le, voir plus bas
docker compose --profile app up -d --build --wait
```

Le site écoute sur `127.0.0.1:4400` ; `BIND_ADDRESS` change cette adresse, pour un essai. Le direct passe par la même adresse, sous `/app/` : un seul nom de domaine et un seul port à ouvrir.

```mermaid
flowchart LR
  n["Navigateur, boîtiers"] -- https --> p["Votre proxy"]
  p --> w["web :8000<br>FrankenPHP"]
  w -- "/app/*" --> r["reverb :8080"]
  w --> d[("db")]
  q["queue"] --> d
  s["scheduler"] --> d
  w --> r
  q --> r
```

### Réglages pour un site ouvert

```ini
APP_KEY=base64:…                       # docker run --rm --entrypoint php oam-fleet artisan key:generate --show
APP_URL=https://fleet.example.org
TRUSTED_PROXIES=*                      # le port n'écoute que sur la machine
SESSION_SECURE_COOKIE=true
DB_PASSWORD=…
REVERB_APP_KEY=…
REVERB_APP_SECRET=…
REVERB_ALLOWED_ORIGINS=fleet.example.org
LIVE_HOST=fleet.example.org
LIVE_PORT=443
LIVE_SCHEME=https
DOCKER_OAM_URL=https://cartes.example.org/v1
OAM_PUBLIC_URL=https://cartes.example.org/v1
OAM_API_KEY=…
OAM_PUBLIC_KEY=…
MAIL_MAILER=smtp
```

`APP_ENV=production`, `APP_DEBUG=false` et les adresses entre conteneurs sont déjà dans `docker-compose.yml`.

### Le proxy

Avec Caddy, deux lignes suffisent, WebSocket compris :

```caddyfile
fleet.example.org {
	reverse_proxy 127.0.0.1:4400
}
```

Avec nginx, ajoutez les en-têtes `Upgrade` et `Connection`, `X-Forwarded-For`, `X-Forwarded-Proto` et `X-Forwarded-Host`, et `client_max_body_size 48m`.

### La démonstration dans Docker

```bash
docker compose --profile app run --rm -e ALLOW_DEMO=true web php artisan db:seed --force
```

## Sans Docker

PHP-FPM ou FrankenPHP, un serveur web tourné vers `public/`, et trois commandes tenues par systemd ou Supervisor :

```bash
php artisan queue:work --sleep=1 --timeout=60 --max-time=3600
php artisan reverb:start
php artisan schedule:work
```

À chaque version :

```bash
composer install --no-dev --classmap-authoritative
pnpm install --frozen-lockfile && pnpm build
php artisan migrate --force
php artisan optimize
php artisan queue:restart && php artisan reverb:restart
```

`php.ini` doit accepter cinq fichiers de 8 Mo : reprenez [`docker/php.ini`](../docker/php.ini).

## Sauvegarder

```bash
docker compose exec -T db pg_dump -U oam_fleet -Fc oam_fleet > flotte.dump
docker run --rm -v oam-fleet_files:/f -v "$PWD":/s alpine tar czf /s/fichiers.tgz -C /f .
```

La base sans les fichiers perd les photos et les documents.

## Grandir

- **File** : `docker compose --profile app up -d --scale queue=3`. Deux tâches ne touchent jamais le même véhicule en même temps.
- **Cache et file dans Redis** : au-delà de quelques centaines de véhicules.
- **Plusieurs Reverb** : `REVERB_SCALING_ENABLED=true`, avec Redis.
- **Positions** : les partitions tiennent la taille. Réduisez la durée de garde avant d'acheter un disque.

## Surveiller

`GET /up` répond 200 quand l'application est debout. Surveillez aussi la file (`php artisan queue:monitor database:default --max=500`) et `failed_jobs`. Les journaux sortent sur la sortie d'erreur des conteneurs.
