# Put it online

> Your domain name, HTTPS, the backup and the updates.

## Before you start

- A `linux/amd64` server with Docker, where the service is already [installed](/docs/get-started). 8 GB of memory is enough for a country the size of Mali.
- A domain name that points to this server, such as `maps.example.org`.
- Ports `80` and `443` open. All the other ports of the service only listen on the machine itself.

## Turn on HTTPS

In the `.env` file of the service:

```bash
OAM_DOMAIN=maps.example.org
OAM_TLS_EMAIL=you@example.org
OAM_PUBLIC_URL=https://maps.example.org
```

Then start the service with the second file, made for production:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

It adds Caddy, which obtains the HTTPS certificate and renews it by itself. From then on, give both `-f` to every `docker compose up`.

## Check before you open

- **The secrets.** `install.sh` has written long and different ones in `.env`. If you wrote this file by hand, check `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `OAM_ADMIN_TOKEN` (32 characters or more) and `OAM_METRICS_TOKEN`.
- **The keys.** One public key for each page or application, one secret key for your servers. See [Keys, errors and limits](/docs/keys-errors-limits).
- **The administration.** If nobody needs it from the internet, `OAM_ADMIN_UI=false` closes its pages.
- **Your name.** `OAM_OPERATOR_NAME` and `OAM_OPERATOR_CONTACT` appear on the page `/legal`.

## Watch the service

| Address | What it says |
| :--- | :--- |
| `/health/live` | The program runs |
| `/health/ready` | The database answers: `200`, or `503` |
| `/health` | The detail: database, cache, map, car and motorcycle routes |

Point your monitoring tool at `/health/ready`. To look for a problem by hand:

```bash
docker compose ps
docker compose exec worker oam doctor
docker compose logs --tail 100 api
```

## Back up

**The simplest: the backup of your host.** Most of them can copy the whole server every day. It is often an option to turn on: check that it is, and that you know how to restore it.

A copy of your own is still useful before an update, to change hosts, or when yours has no backup. Three things cannot be made again: the database, which holds your places and your keys, the `.env` file, and your own boundary files in `data/boundaries/`. The rest can be downloaded or computed again.

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > oam.dump
```

To make one every night at 3, add this line with `crontab -e`, with the right folder. It keeps the last seven, one per day of the week:

```bash
0 3 * * * cd /srv/openafricamaps/OpenAfricaMaps && docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > ~/oam-new.dump && mv ~/oam-new.dump ~/oam-$(date +\%u).dump
```

Keep a copy on another machine: it does not help if it is lost with the server.

## Restore

The current data is replaced by the data of the copy.

```bash
docker compose stop api worker
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < oam.dump
docker compose up -d
```

On a new server, put your `.env` back first and start the database with `docker compose up -d --wait postgres`. At the end, compute the routes and the map again:

```bash
docker compose exec worker oam routing --wait
docker compose exec worker oam tiles --wait
```

## Move to a new version

To hear about new versions, open the [project on GitHub](https://github.com/openafricamaps/openafricamaps), then choose **Watch**, **Custom** and **Releases**. GitHub then tells you about each one.

1. Read what changes in the [changelog](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/CHANGELOG.md), and make a backup.
2. Write the new number in `.env`, on the line `OAM_VERSION`.
3. Take the new files and the new images, then start again:

```bash
git pull
docker compose pull api worker
docker compose up -d
```

The database is brought up to date by itself when the service starts. Your countries, your places and your keys stay.

## Go further

The [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/Installation.md), in French, lists every setting, the use of a CDN and the common failures.
