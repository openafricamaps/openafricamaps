# OAM-Ride

**Le taxi de Bamako, de nuit comme de jour.** Une application de courses en moto-taxi et en taxi : le client dit où il va et connaît le prix avant de partir, le chauffeur est guidé jusqu'à lui puis jusqu'à la destination, et le central suit tout en direct.

Les cartes, la recherche, les itinéraires, les temps de trajet et la distance facturée viennent d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), avec ses SDK React Native et JavaScript.

| Dossier | Ce que c'est | Port |
| :--- | :--- | :--- |
| [`mobile/`](mobile/) | L'application, pour le client et le chauffeur : React Native et Expo | Metro 8081, démonstration web 4202 |
| [`api/`](api/) | Le serveur : NestJS, PostgreSQL et PostGIS, temps réel | 4200 |
| [`console/`](console/) | Le central, pour l'administration : Next.js | 4201 |
| [`contract/`](contract/) | Les types échangés entre les trois | |

## Ce qu'elle fait

- **Client** : départ par la position du téléphone, destination par un nom, un repère ou un point posé sur la carte, choix moto ou taxi, prix en FCFA avant de commander, suivi du chauffeur, reçu, note et historique.
- **Chauffeur** : dossier validé par l'administration, lumignon allumé ou éteint, demandes à accepter en vingt secondes, guidage vocal, encaissement, revenus par jour et par semaine.
- **Central** : chauffeurs en direct sur la carte, courses avec le trajet prévu et le trajet roulé, dossiers, comptes, tarifs essayés avant d'être enregistrés, statistiques et journal des actions.

Le paiement se fait en espèces, entre le client et le chauffeur. L'application n'affiche aucun paiement mobile.

## Démarrer

Il faut Node.js 24, pnpm 11, Docker, et un serveur OpenAfricaMaps joignable (`http://localhost:3005/v1` par défaut) avec les données du Mali et un moteur d'itinéraires.

```bash
pnpm run setup
cp api/.env.example api/.env
cp console/.env.example console/.env
cp mobile/.env.example mobile/.env
```

Dans `api/.env`, donnez une valeur à `JWT_SECRET` :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Puis la base, avec ses données de démonstration :

```bash
pnpm db:up      # PostgreSQL et PostGIS, sur le port 5542
pnpm db:setup   # schéma, comptes et 28 jours de courses de démonstration
```

Et les trois parties, chacune dans son terminal :

```bash
pnpm -C api dev       # http://localhost:4200
pnpm -C console dev   # http://localhost:4201
pnpm -C mobile web    # http://localhost:4202, la démonstration dans un navigateur
```

Sur un téléphone, l'application demande une version de développement : Expo Go n'a pas la carte native. Voir [l'installation](wiki/03-installation.md#sur-un-téléphone).

## Essayer une course

`pnpm db:setup` crée ces comptes. Leur mot de passe est `SEED_PASSWORD`, dans `api/.env.example`.

| Compte | Numéro |
| :--- | :--- |
| Administration | `20 00 00 01` |
| Cliente | `20 00 00 02` |
| Chauffeur de moto | `20 00 00 03` |

Ouvrez deux fenêtres privées : <http://localhost:4202/?position=12.6596,-7.9893> pour la cliente, <http://localhost:4202/?position=12.6512,-7.9950> pour le chauffeur. Allumez le lumignon, commandez, acceptez. Avec `EXPO_PUBLIC_SIMULATE=4`, le chauffeur roule seul sur le vrai itinéraire, quatre fois plus vite.

Pour une ville qui bouge, `pnpm simulate` met en ligne des chauffeurs et des clients simulés. L'interface les nomme toujours « Simulation ».

## Vérifier

```bash
pnpm typecheck && pnpm lint
pnpm test                         # calculs et écrans, sans serveur
pnpm -C api test:integration      # avec PostGIS et OpenAfricaMaps
pnpm -C console build && pnpm -C mobile build:web && pnpm test:e2e
```

Le détail est dans [les tests](wiki/12-testing.md).

## Ce qui n'est pas vérifié

L'application mobile a été testée dans un navigateur et avec Jest, puis ouverte sur un Samsung Galaxy A16 : connexion, carte native, trajet, prix, commande et annulation. **Aucune course n'est allée jusqu'au bout sur un téléphone.** Le GPS, la voix, une coupure du réseau et la carte hors connexion n'y ont pas été essayés. Rien n'a tourné sur un iPhone.

Elle ne suit pas le chauffeur quand l'application est en arrière-plan, et n'envoie pas de notification. Voir [les limites](wiki/09-features.md#limites).

## Documentation

Le [wiki](wiki/01-introduction.md) explique l'architecture, la configuration, l'API, la sécurité et le déploiement. La page [Intégration d'OpenAfricaMaps](wiki/06-openafricamaps-integration.md) montre chaque usage du SDK, et les défauts rencontrés.

## Licence

[Apache-2.0](LICENSE). Les données cartographiques sont celles des [contributeurs d'OpenStreetMap](https://www.openstreetmap.org/copyright), sous licence ODbL. Voir [NOTICE](NOTICE).
