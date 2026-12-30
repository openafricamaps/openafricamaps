# OAM-Places

**Le guide de quartier.** Un annuaire de lieux pour Bamako : une carte et une liste qui se suivent, des fiches qui disent où c'est comme on le dit sur place, et des habitants qui ajoutent ce qui manque.

L'application est construite avec le SDK JavaScript d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps). Les lieux, les adresses, la carte et les itinéraires viennent du service ; les contributions vivent dans une base PostGIS propre au guide.

## Ce qu'elle fait

- **Chercher** : par nom, catégorie, quartier ou rue, autour de soi, et parmi les lieux ouverts maintenant.
- **Lire une fiche** : le repère le plus proche, le Plus Code, les horaires, le téléphone, les lieux voisins, l'itinéraire à moto ou en voiture.
- **Contribuer** : ajouter un lieu, corriger une fiche, signaler une erreur, suivre la réponse.
- **Modérer** : une file, une comparaison avant et après, un refus toujours motivé, des statistiques et un journal.

Quand OpenAfricaMaps ne répond pas, le guide le dit et montre ce que sa propre base sait encore.

## Démarrer

Il faut Node.js 22.12 ou plus, pnpm 11, Docker, et un serveur OpenAfricaMaps joignable (`http://localhost:3005/v1` par défaut) avec les données de la ville.

```bash
pnpm install
cp .env.example .env
```

Dans `.env`, donnez une valeur à `BETTER_AUTH_SECRET` :

```bash
openssl rand -base64 32
```

Puis :

```bash
pnpm db:up        # PostgreSQL et PostGIS, sur le port 5541
pnpm db:migrate
pnpm db:seed      # index du guide, comptes et contributions de démonstration
pnpm build
pnpm start        # http://localhost:4100
```

Pour développer, `pnpm dev` remplace les deux dernières commandes.

`pnpm db:seed` lit environ 7 600 lieux dans OpenAfricaMaps pour écrire le sommaire du guide : comptez une quinzaine de secondes. Il crée quatre comptes, dont le mot de passe est `DEMO_PASSWORD` dans `.env` :

| Compte | Rôle |
| --- | --- |
| `awa@demo.test`, `moussa@demo.test` | Membre |
| `moderation@demo.test` | Modération |
| `administration@demo.test` | Administration |

Leurs contributions sont fictives et portent l'étiquette « Démo ». `pnpm db:seed --remove` enlève les comptes et tout ce qu'ils ont produit. Le script refuse de tourner en production.

## Vérifier

```bash
pnpm lint
pnpm typecheck
pnpm test               # tests unitaires
pnpm test:integration   # avec PostGIS
pnpm build && pnpm test:e2e   # parcours, avec le vrai serveur OpenAfricaMaps
```

Les parcours utilisent le navigateur de Playwright (`pnpm exec playwright install chromium`), ou celui de la machine avec `E2E_BROWSER=chrome`.

## Documentation

| | |
| --- | --- |
| [Présentation](wiki/01-introduction.md) | [Fonctions](wiki/09-features.md) |
| [Architecture](wiki/02-architecture.md) | [Comptes et rôles](wiki/10-authentication.md) |
| [Installation](wiki/03-installation.md) | [Sécurité](wiki/11-security.md) |
| [Configuration](wiki/04-configuration.md) | [Tests](wiki/12-testing.md) |
| [Technologies](wiki/05-technologies.md) | [Déploiement](wiki/13-deployment.md) |
| [Intégration d'OpenAfricaMaps](wiki/06-openafricamaps-integration.md) | [Contribuer](wiki/14-contributing.md) |
| [Base de données](wiki/07-database-schema.md) | [Dépannage](wiki/15-troubleshooting.md) |
| [API](wiki/08-api-reference.md) | [Choix techniques](TECH_STACK.md) |

## Licence

Le code est sous [Apache-2.0](LICENSE). Les données des lieux et de la carte sont à OpenStreetMap, sous ODbL ; les autres mentions sont dans [NOTICE](NOTICE).
