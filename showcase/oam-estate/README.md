# OAM-Estate

**Trouver un toit à Bamako, sur une carte.** Des appartements, des maisons, des terrains et des locaux, à louer ou à vendre. On cherche par quartier, par temps de trajet à moto ou en entourant une zone du doigt, puis on écrit ou on appelle l'annonceur. Deux applications natives, un serveur, et une console où chaque annonce est relue avant de paraître.

Les cartes, les quartiers, les trajets et les zones viennent d'[OpenAfricaMaps](https://github.com/openafricamaps/openafricamaps), avec ses SDK Kotlin, Swift et JavaScript.

| Dossier | Ce que c'est | Port |
| :--- | :--- | :--- |
| [`android/`](android/) | L'application Android : Kotlin, Jetpack Compose | |
| [`ios/`](ios/) | L'application iOS : Swift, SwiftUI | |
| [`server/`](server/) | Le serveur : Ktor, PostgreSQL et PostGIS | 4500 |
| [`console/`](console/) | La relecture : Next.js | 4501 |
| [`design/`](design/DESIGN.md) | L'identité, la police et les icônes | |
| [`sdk/`](sdk/README.md) | Les SDK d'OpenAfricaMaps, non modifiés | |

## Ce qu'il fait

- **Chercher**, sans compte : carte et liste, quartier, « à 20 minutes à moto du travail », zone dessinée, prix, surface, type, équipements, titre foncier.
- **Une fiche honnête** : le total à payer pour entrer, le prix habituel du quartier, les papiers déclarés, le trajet depuis ses propres lieux.
- **Une porte protégée** : par défaut, un cercle de 350 mètres. La vraie position ne sort pas du serveur.
- **Se parler** : messages, demande de visite, appel et WhatsApp si l'annonceur le veut.
- **Publier** en cinq étapes, avec photos, puis mettre en pause, baisser le prix, prolonger ou conclure.
- **Relire** : la console signale un numéro caché dans le texte, un prix étrange ou un bien publié deux fois.

L'application ne prend aucun paiement et ne vérifie pas les papiers. Elle le dit.

## Démarrer

Il faut Java 21, Docker, Node.js 24 et pnpm 11 pour la console, le SDK Android 36, un Mac pour iOS, et un serveur OpenAfricaMaps joignable (`http://localhost:3005/v1` par défaut) avec les données du Mali et un moteur d'itinéraires.

```bash
docker compose up -d --wait db

cd server
cp .env.example .env
./gradlew run --args=demo     # 63 annonces inventées, marquées « Démo »
./gradlew run                 # http://localhost:4500
```

```bash
cd console
pnpm install && cp .env.example .env
pnpm dev                      # http://localhost:4501
```

```bash
cd android && ./gradlew installDebug      # émulateur
cd ios && xcodegen && open OAMEstate.xcodeproj
```

Ou le serveur et la console avec Docker : `cp server/.env.example server/.env`, puis `docker compose --profile app up -d --build`.

## Essayer

Aucun SMS ne part en développement : le code s'affiche à l'écran. Tapez les numéros avec `+223`.

| Compte de démonstration | Numéro | Où |
| :--- | :--- | :--- |
| Cherche un logement | `+223 00 00 00 01` | Application |
| Particulier qui publie | `+223 00 00 00 10` | Application |
| Agence | `+223 00 00 00 11` | Application |
| Relecture | `+223 00 00 00 90` | Console |
| Administration | `+223 00 00 00 99` | Console |

Un tour complet, pas à pas : [l'installation](wiki/03-installation.md#essayer).

## Vérifier

```bash
cd server  && ./gradlew test                                     # avec PostGIS
cd android && ./gradlew :app:testDebugUnitTest :app:lintDebug
cd console && pnpm typecheck && pnpm lint && pnpm test
cd ios/EstateKit && swift test                                   # macOS ou Linux
```

Les parcours contre un vrai serveur et une vraie carte sont dans [les tests](wiki/12-testing.md).

## Ce qui n'est pas vérifié

**Sur un téléphone, seule la carte des annonces d'Android a été vue** (Galaxy A16, Android 17), et **l'application iOS n'a jamais été compilée**, faute de Mac. L'application Android est compilée, et ses écrans sont testés sur ordinateur, sans la carte. La partie d'iOS sans écran est testée sous Linux. Le détail, et quoi regarder en premier : [ce qu'aucun test ne couvre](wiki/12-testing.md#ce-quaucun-test-ne-couvre).

Aucune notification n'arrive quand l'application est fermée. Voir [les limites](wiki/09-features.md#limites).

## Documentation

Le [wiki](wiki/01-introduction.md) explique l'architecture, la configuration, l'API, la sécurité et le déploiement. La page [Intégration d'OpenAfricaMaps](wiki/06-openafricamaps-integration.md) montre chaque usage des SDK et les défauts rencontrés.

## Licence

[Apache-2.0](LICENSE). Les données cartographiques sont celles des [contributeurs d'OpenStreetMap](https://www.openstreetmap.org/copyright), sous licence ODbL. Voir [NOTICE](NOTICE).
