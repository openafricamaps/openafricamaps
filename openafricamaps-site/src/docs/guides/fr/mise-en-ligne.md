# Mettre en ligne

> Votre nom de domaine, le HTTPS, la sauvegarde et les mises à jour.

## Avant de commencer

- Un serveur `linux/amd64` avec Docker, où le service est déjà [installé](/docs/demarrer). 8 Go de mémoire suffisent pour un pays comme le Mali.
- Un nom de domaine qui mène à ce serveur, comme `cartes.exemple.org`.
- Les ports `80` et `443` ouverts. Tous les autres ports du service n’écoutent que sur la machine elle-même.

## Activer le HTTPS

Dans le fichier `.env` du service :

```bash
OAM_DOMAIN=cartes.exemple.org
OAM_TLS_EMAIL=vous@exemple.org
OAM_PUBLIC_URL=https://cartes.exemple.org
```

Démarrez ensuite le service avec le second fichier, fait pour la production :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Il ajoute Caddy, qui obtient le certificat HTTPS et le renouvelle tout seul. À partir de là, donnez les deux `-f` à chaque `docker compose up`.

## Vérifier avant d’ouvrir

- **Les secrets.** `install.sh` en a écrit de longs et différents dans `.env`. Si vous avez écrit ce fichier à la main, vérifiez `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `OAM_ADMIN_TOKEN` (32 caractères au moins) et `OAM_METRICS_TOKEN`.
- **Les clés.** Une clé publique par page ou application, une clé secrète pour vos serveurs. Voir [Clés, erreurs et limites](/docs/cles-erreurs-limites).
- **L’administration.** Si personne n’en a besoin depuis internet, `OAM_ADMIN_UI=false` ferme ses pages.
- **Votre nom.** `OAM_OPERATOR_NAME` et `OAM_OPERATOR_CONTACT` paraissent sur la page `/legal`.

## Surveiller le service

| Adresse | Ce qu’elle dit |
| :--- | :--- |
| `/health/live` | Le programme tourne |
| `/health/ready` | La base répond : `200`, ou `503` |
| `/health` | Le détail : base, cache, carte, trajets en voiture et à moto |

Donnez `/health/ready` à votre outil de surveillance. Pour chercher un problème à la main :

```bash
docker compose ps
docker compose exec worker oam doctor
docker compose logs --tail 100 api
```

## Sauvegarder

**Le plus simple : la sauvegarde de votre hébergeur.** La plupart peuvent copier tout le serveur chaque jour. C’est souvent une option à activer : vérifiez qu’elle l’est, et que vous savez la restaurer.

Votre propre copie reste utile avant une mise à jour, pour changer d’hébergeur, ou si le vôtre n’a pas de sauvegarde. Trois choses ne peuvent pas être refaites : la base, qui contient vos lieux et vos clés, le fichier `.env`, et vos propres fichiers de limites dans `data/boundaries/`. Le reste se télécharge ou se recalcule.

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > oam.dump
```

Pour en faire une chaque nuit à 3 h, ajoutez cette ligne avec `crontab -e`, avec le bon dossier. Elle garde les sept dernières, une par jour de la semaine :

```bash
0 3 * * * cd /srv/openafricamaps/OpenAfricaMaps && docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > ~/oam-new.dump && mv ~/oam-new.dump ~/oam-$(date +\%u).dump
```

Gardez une copie sur une autre machine : elle ne sert à rien si elle se perd avec le serveur.

## Restaurer

Les données actuelles sont remplacées par celles de la copie.

```bash
docker compose stop api worker
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < oam.dump
docker compose up -d
```

Sur un nouveau serveur, remettez d’abord votre `.env` et démarrez la base avec `docker compose up -d --wait postgres`. À la fin, recalculez les trajets et la carte :

```bash
docker compose exec worker oam routing --wait
docker compose exec worker oam tiles --wait
```

## Passer à une nouvelle version

Pour être prévenu des nouvelles versions, ouvrez le [projet sur GitHub](https://github.com/openafricamaps/openafricamaps), puis choisissez **Watch**, **Custom** et **Releases**. GitHub vous signale alors chacune d’elles.

1. Lisez ce qui change dans le [journal des versions](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/CHANGELOG.md), et faites une sauvegarde.
2. Écrivez le nouveau numéro dans `.env`, à la ligne `OAM_VERSION`.
3. Prenez les nouveaux fichiers et les nouvelles images, puis redémarrez :

```bash
git pull
docker compose pull api worker
docker compose up -d
```

La base est mise à jour toute seule au démarrage du service. Vos pays, vos lieux et vos clés restent.

## Aller plus loin

Le [wiki](https://github.com/openafricamaps/openafricamaps/blob/main/OpenAfricaMaps/docs/wiki/Installation.md) donne tous les réglages, l’usage d’un CDN et les pannes courantes.
