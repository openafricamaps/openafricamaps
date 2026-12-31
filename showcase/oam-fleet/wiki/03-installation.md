# Installation

## Ce qu'il faut

| Outil | Version | Remarque |
| :--- | :--- | :--- |
| PHP | 8.3 ou plus | avec `pdo_pgsql`, `mbstring`, `openssl`, `curl`, `fileinfo` |
| Composer | 2 | |
| Node.js, pnpm | 24, 11 | pour construire les fichiers du site |
| Docker | récent | pour PostgreSQL et PostGIS |
| OpenAfricaMaps | 1.0 | avec les données du Mali et un moteur d'itinéraires, à `http://localhost:3005/v1` |

Le SDK Laravel est copié dans `packages/openafricamaps-laravel`, et Composer l'installe de là : l'application a été faite avant sa publication sur [Packagist](https://packagist.org/packages/openafricamaps/laravel).

## Installer

```bash
composer install
pnpm install
cp .env.example .env
php artisan key:generate
docker compose up -d --wait db
php artisan migrate --seed
pnpm build
```

`migrate --seed` prend une trentaine de secondes : il fait passer quatorze jours de positions par le vrai chemin d'entrée, celui des boîtiers. Sans démonstration, lancez `php artisan migrate`, puis créez votre organisation sur `/inscription`.

`composer run setup` fait la même chose d'un coup, sans la base ni les données de démonstration.

## Lancer

Trois commandes, dans trois terminaux :

```bash
php artisan serve --port=4400
php artisan queue:work
php artisan reverb:start --port=4401
```

Une quatrième, si vous voulez les alertes de silence et les rappels de documents :

```bash
php artisan schedule:work
```

Ouvrez `http://localhost:4400`. Après la première installation, la file met environ trois minutes à donner un nom et un tracé aux quatre cents trajets de démonstration, les plus récents d'abord.

## Essayer

1. Connectez-vous avec `repartition@fleuve.example` et le mot de passe `SEED_PASSWORD` de `.env.example`.
2. Lancez `php artisan fleet:simulate` : les huit véhicules partent sur de vraies routes. Choisissez-en un, puis « Suivre ».
3. Dans **Zones**, dessinez un cercle devant un véhicule. Son entrée arrive dans **Alertes** sans recharger.
4. Dans **Historique**, prenez « Camion 1 » hier : il a dépassé 80 km/h sur la route de Koulikoro. Appuyez sur « Rejouer ».
5. Dans **En direct**, onglet « Au plus près », cherchez « hôpital du Mali » : les véhicules sont rangés par durée de trajet.
6. Connectez-vous avec `proprietaire@kayes.example` dans une fenêtre privée : rien de ce qui précède n'existe pour cette entreprise.

`php artisan fleet:simulate --cuts` coupe de temps en temps le réseau d'un véhicule : ses positions arrivent plus tard, en lot.

## Brancher un vrai boîtier

Dans **Boîtiers GPS**, « Installer un boîtier » crée un jeton, montré une fois, avec une commande `curl` prête à copier. L'écran dit quand le premier envoi arrive. Le format est dans [la référence de l'API](08-api-reference.md).

## Windows

- `REVERB_HOST=127.0.0.1` et non `localhost` : Windows essaie d'abord IPv6 et perd 200 ms à chaque envoi.
- `php artisan serve` répond à une demande à la fois. C'est assez pour essayer, pas pour mesurer.
- PHP limite souvent un envoi de fichier à 2 Mo (`upload_max_filesize`). L'écran affiche la limite réelle.
