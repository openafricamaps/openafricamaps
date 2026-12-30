# OAM-Delivery

**Le marché de Bamako, porté jusqu'à la porte.** Un service de livraison complet : des repas et des courses, des colis d'un point à un autre, des marchandises qui demandent un tricycle ou un camion. Le client voit le prix avant de commander, le commerçant prépare, le livreur est guidé d'arrêt en arrêt, et chacun voit l'état changer en direct.

Les cartes, la recherche, les trajets, les tournées et les zones de livraison viennent d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), avec ses SDK Flutter et JavaScript.

| Dossier | Ce que c'est | Port |
| :--- | :--- | :--- |
| [`mobile/`](mobile/) | L'application, pour le client et le livreur : Flutter | démonstration web 4302 |
| [`api/`](api/) | Le serveur : NestJS, PostgreSQL et PostGIS, temps réel | 4300 |
| [`console/`](console/) | L'espace du commerçant et celui de l'équipe : Next.js | 4301 |
| [`contract/`](contract/) | Les types échangés entre les trois | |

## Ce qu'il fait

- **Client** : commerces en liste ou sur la carte, produits, panier, adresse par position, recherche, repère ou point sur la carte avec une consigne écrite, frais détaillés avant la commande, colis et marchandises, suivi du livreur, historique.
- **Livreur** : dossier validé, courses proposées aux plus proches, tournée rangée dans le bon ordre, guidage vocal, remise contre un code à quatre chiffres, gains et espèces à remettre. Les étapes faites sans réseau partent dès son retour.
- **Commerçant** : comptoir lisible à deux mètres, produits et photos, horaires, zone de livraison en minutes de moto, ventes.
- **Équipe** : dossiers à valider, commandes en direct, comptes, tarifs, statistiques, journal des actions.

Le paiement se fait en espèces, à la remise. L'application n'affiche aucun paiement mobile.

## Démarrer

Il faut Node.js 24, pnpm 11, Flutter 3.47, Docker, et un serveur OpenAfricaMaps joignable (`http://localhost:3005/v1` par défaut) avec les données du Mali et un moteur d'itinéraires.

```bash
pnpm run setup
cp api/.env.example api/.env
cp console/.env.example console/.env
```

Dans `api/.env`, donnez une valeur à `JWT_SECRET` :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Puis la base, avec ses données de démonstration :

```bash
pnpm db:up      # PostgreSQL et PostGIS, sur le port 5543
pnpm db:setup   # tables, commerces, comptes et 30 jours de commandes de démonstration
```

Et les trois parties, chacune dans son terminal :

```bash
pnpm -C api dev       # http://localhost:4300
pnpm -C console dev   # http://localhost:4301
pnpm mobile:web       # http://localhost:4302, l'application dans un navigateur
```

Sur un téléphone : voir [l'installation](wiki/03-installation.md#sur-un-téléphone).

## Essayer une commande

`pnpm db:setup` crée ces comptes. Leur mot de passe est `SEED_PASSWORD`, dans `api/.env.example`.

| Compte | Numéro | Où |
| :--- | :--- | :--- |
| Équipe | `20 00 00 01` | Console |
| Cliente | `20 00 00 02` | Application |
| Livreur | `20 00 00 03` | Application |
| Commerçante | `20 00 00 04` | Console |

Ouvrez l'application dans deux fenêtres privées, et la console dans une troisième. Le détail, pas à pas, est dans [l'installation](wiki/03-installation.md#essayer). Avec un compte de démonstration, le livreur peut **simuler** son trajet : la moto roule sur la vraie route, et l'écran affiche « Simulation ».

Pour une ville qui bouge, `pnpm simulate` met en ligne des livreurs simulés, toujours nommés comme tels.

## Vérifier

```bash
pnpm typecheck && pnpm lint
pnpm test                         # calculs et écrans, sans serveur
pnpm -C api test:integration      # avec PostGIS et OpenAfricaMaps
pnpm test:e2e                     # parcours complets, sur les versions construites
```

Le détail est dans [les tests](wiki/12-testing.md).

## Ce qui n'est pas vérifié

L'application a été compilée pour Android et testée avec Flutter et dans un navigateur. **Sur un téléphone, seule la liste des commerces a été vue** (Galaxy A16, Android 17). Elle n'a jamais été compilée pour iOS. La carte native, le GPS, le suivi écran éteint, la voix du téléphone et le stockage chiffré n'ont donc jamais été vus à l'œuvre.

Elle n'envoie pas de notification quand elle est fermée. Voir [les limites](wiki/09-features.md#limites).

## Documentation

Le [wiki](wiki/01-introduction.md) explique l'architecture, la configuration, l'API, la sécurité et le déploiement. La page [Intégration d'OpenAfricaMaps](wiki/06-openafricamaps-integration.md) montre chaque usage des SDK, et les défauts rencontrés. L'identité visuelle est dans [`design/DESIGN.md`](design/DESIGN.md).

## Licence

[Apache-2.0](LICENSE). Les données cartographiques sont celles des [contributeurs d'OpenStreetMap](https://www.openstreetmap.org/copyright), sous licence ODbL. Voir [NOTICE](NOTICE).
