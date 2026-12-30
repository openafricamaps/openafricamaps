# OAM-Fleet

**La journée d'une flotte, sur une carte et dans une liste.** Un poste de suivi pour les entreprises qui font rouler des camions, des camionnettes, des motos et des tricycles : où est chaque véhicule, d'où il vient, qui le conduit, s'il est entré dans une zone, et quand son assurance expire.

Les cartes, les noms de lieux, le tracé des trajets sur les routes, les zones en minutes de trajet et le véhicule le plus proche viennent d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), avec son SDK Laravel.

## Ce qu'il fait

- **Direct** : la flotte sur la carte et en liste, sans recharger. Rouler, tourner au ralenti, être arrêté et se taire ont chacun une forme, pas seulement une couleur.
- **Historique** : trajets découpés seuls, posés sur les vraies routes, rejoués de 30 à 300 fois la vitesse, excès en rouge.
- **Zones** : cercle, contour dessiné, quartier d'OpenStreetMap, ou « à dix minutes d'ici ». Alerte à l'entrée, à la sortie, pour toute la flotte ou quelques véhicules.
- **Alertes** : zones, vitesse, silence d'un véhicule qui roulait, documents qui expirent. Le bruit du GPS n'en crée pas.
- **Au plus près** : quel véhicule arrive le premier à une adresse, par la route.
- **Flotte** : véhicules, chauffeurs et affectations, documents avec leurs fichiers, incidents suivis jusqu'à leur clôture, statistiques et export CSV.
- **Organisations** : chacune ne voit qu'elle, même en base. Quatre rôles, invitations, journal des actions.
- **Boîtiers** : une route HTTP simple. Tout appareil qui sait envoyer du JSON convient, et un lot renvoyé deux fois n'est compté qu'une.

Une journée de réseau coupé n'est pas perdue : le boîtier renvoie ses positions, l'historique se complète, et aucune vieille alerte ne sonne.

## Démarrer

Il faut PHP 8.3 ou plus avec `pdo_pgsql`, Composer 2, Node.js 24, pnpm 11, Docker, et un serveur OpenAfricaMaps joignable (`http://localhost:3005/v1` par défaut) avec les données du Mali et un moteur d'itinéraires.

```bash
composer install
pnpm install
cp .env.example .env
php artisan key:generate
docker compose up -d --wait db     # PostgreSQL et PostGIS, sur le port 5544
php artisan migrate --seed         # tables, et quatorze jours de démonstration
pnpm build
```

Puis trois commandes, chacune dans son terminal :

```bash
php artisan serve --port=4400          # http://localhost:4400
php artisan queue:work                 # trajets, lieux
php artisan reverb:start --port=4401   # le direct
```

## Essayer

`migrate --seed` crée « Transports du Fleuve », une entreprise inventée de Bamako, et une seconde pour voir que rien ne passe de l'une à l'autre. Leur mot de passe est `SEED_PASSWORD`, dans `.env.example`.

| Compte | Rôle |
| :--- | :--- |
| `proprietaire@fleuve.example` | Propriétaire |
| `gestion@fleuve.example` | Gestionnaire |
| `repartition@fleuve.example` | Répartiteur |
| `lecture@fleuve.example` | Lecture seule |
| `proprietaire@kayes.example` | Propriétaire de l'autre entreprise |

Pour faire rouler les véhicules sous vos yeux :

```bash
php artisan fleet:simulate
```

Ils suivent de vraies routes, demandées à OpenAfricaMaps, et envoient leurs positions par la même route HTTP qu'un vrai boîtier. L'écran les nomme « Simulation ».

## Vérifier

```bash
composer check                          # style et analyse statique
php artisan test --exclude-testsuite=Live
php artisan test --testsuite=Live       # avec un vrai serveur OpenAfricaMaps
pnpm test:e2e                           # parcours complets dans un navigateur
```

Le détail est dans [les tests](wiki/12-testing.md).

## Ce qui n'est pas vérifié

**Aucun vrai boîtier GPS n'a été branché.** Les positions viennent du simulateur et des tests. Un boîtier du commerce qui parle son propre protocole binaire (Teltonika, Queclink, Concox) demande une passerelle, qui n'est pas fournie. Voir [les limites](wiki/09-features.md#limites).

## Documentation

Le [wiki](wiki/01-introduction.md) explique l'architecture, la configuration, l'API des boîtiers, la sécurité et le déploiement. La page [Intégration d'OpenAfricaMaps](wiki/06-openafricamaps-integration.md) montre chaque usage du SDK, et les défauts rencontrés. L'identité visuelle est dans [`design/DESIGN.md`](design/DESIGN.md).

## Licence

[Apache-2.0](LICENSE). Les données cartographiques sont celles des [contributeurs d'OpenStreetMap](https://www.openstreetmap.org/copyright), sous licence ODbL. Voir [NOTICE](NOTICE).

Une exception : les composants d'interface viennent de [Flux](https://fluxui.dev), dans sa version gratuite. **Flux n'est pas un logiciel libre**, il a ses propres conditions. Composer l'installe, ce dépôt n'en contient rien.
