# Dépannage

## Installation

**`could not find driver`** : PHP n'a pas `pdo_pgsql`. Décommentez `extension=pdo_pgsql` dans le `php.ini` donné par `php --ini`.

**`Connection refused` sur le port 5544** : la base n'est pas lancée. `docker compose up -d --wait db`.

**`Vite manifest not found`** : `pnpm build` n'a pas été lancé.

**`Port 4400 is already in use`** : l'application tourne déjà, peut-être dans Docker. `docker compose --profile app stop` la libère sans rien effacer.

## Le direct

**« Direct coupé »** : le navigateur n'atteint pas Reverb.

1. `php artisan reverb:start --port=4401` tourne-t-il ?
2. `LIVE_HOST` et `LIVE_PORT` sont l'adresse vue du **navigateur**.
3. `REVERB_ALLOWED_ORIGINS` contient le nom du site, sans `https://` ni port.
4. Derrière un proxy, l'en-tête `Upgrade` passe-t-il ?

L'écran reste utilisable : il redemande l'état toutes les quinze secondes.

**Les envois prennent 200 ms de plus sous Windows** : `REVERB_HOST=localhost` essaie IPv6 d'abord. Mettez `127.0.0.1`.

## Les cartes

**Le fond est vide dans Docker** : le navigateur n'atteint pas `OAM_PUBLIC_URL`. `host.docker.internal` n'existe que dans les conteneurs.

**La carte est vide et la console parle de `Content Security Policy`** : la politique est faite à partir d'`OAM_PUBLIC_URL`, ou d'`OAM_URL`. Après un changement, `php artisan config:clear`.

**La console signale l'image `townhall` ou des caractères en 404** : c'est le fond de carte d'OpenAfricaMaps, sans effet sur l'application. Voir [l'intégration](06-openafricamaps-integration.md#9-le-fond-de-carte-demande-des-fichiers-absents).

## Trajets

**« Nom du lieu à venir » ne change pas** : `php artisan queue:work` ne tourne pas, ou OpenAfricaMaps ne répond pas. Les trajets en échec repartent chaque heure. Pour ne pas attendre : `php artisan fleet:finish-trips --retry`.

**Aucun trajet, alors que les positions arrivent** : moins de 200 m, ou le véhicule n'est pas sorti d'un rayon de 60 m. La file doit aussi tourner.

**« Les routes connues ne le suivent pas assez »** : le véhicule a roulé hors des routes d'OpenStreetMap, une piste ou un chantier. La distance vient alors du GPS. Ajouter la route à OpenStreetMap aide tout le monde.

**La file garde l'ancien code** : `php artisan queue:restart` après chaque changement.

## Boîtiers

| Réponse | Cause |
| :--- | :--- |
| `401 UNKNOWN_DEVICE` | Jeton changé, révoqué ou mal copié |
| `202` avec `in_future` | L'horloge du boîtier avance. Souvent un fuseau oublié dans `recorded_at` |
| `202` avec `no_position` | Pas encore de satellite |
| `429` | Une demande par position. Groupez-les |

## Fichiers

**« Le fichier n’est pas arrivé »** : il dépasse la limite de PHP, souvent 2 Mo. L'écran affiche la limite réelle. `upload_max_filesize` et `post_max_size` se règlent dans `php.ini`.

## Tests

**« La base des tests doit finir par _test »** : une variable `DB_DATABASE` vise votre vraie base. C'est la protection attendue.

**Playwright ne trouve pas de navigateur** : il utilise le Chrome de la machine. Sans Chrome, `pnpm exec playwright install chromium` puis `CI=1 pnpm test:e2e`.
