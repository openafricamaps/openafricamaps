# Installation

## Ce qu'il faut

| Pour | Outil |
| :--- | :--- |
| Le serveur | Java 21, Docker |
| La console | Node.js 24, pnpm 11 |
| Android | Le SDK Android 36, par exemple avec Android Studio |
| iOS | Un Mac, Xcode 26, XcodeGen |
| Les cartes | Un serveur OpenAfricaMaps joignable, avec les données du Mali et un moteur d'itinéraires |

Gradle se télécharge tout seul. Sans serveur de cartes, tout démarre quand même : la carte reste vide et les recherches par trajet sont refusées avec une phrase.

## Le serveur

```bash
docker compose up -d --wait db      # PostgreSQL et PostGIS, sur le port 5545
cd server
cp .env.example .env
./gradlew run --args=demo           # 63 annonces inventées, une seule fois
./gradlew run                       # http://localhost:4500
```

`curl http://localhost:4500/health` répond `ok`. Les tables se créent au premier démarrage.

## La console

```bash
cd console
pnpm install
cp .env.example .env
pnpm dev                            # http://localhost:4501
```

## Android

Ouvrez `android/` dans Android Studio et lancez `app` sur un émulateur : il joint déjà le serveur et la carte de l'ordinateur, à `10.0.2.2`. En ligne de commande :

```bash
cd android
./gradlew installDebug
```

### Sur un téléphone

Le téléphone et l'ordinateur doivent être sur le même Wi-Fi. Remplacez `192.168.1.20` par l'adresse de l'ordinateur :

```bash
./gradlew installDebug -Pestate.api=http://192.168.1.20:4500 -Pestate.maps=http://192.168.1.20:3005/v1
```

La version de développement accepte `http`. La version publiée le refuse.

## iOS

```bash
brew install xcodegen
cd ios
xcodegen
open OAMEstate.xcodeproj
```

Le simulateur joint `localhost`. Pour un iPhone, créez `ios/Local.xcconfig` :

```text
ESTATE_API = http:/$()/192.168.1.20:4500
ESTATE_MAPS = http:/$()/192.168.1.20:3005
DEVELOPMENT_TEAM = VOTREEQUIPE
```

Le `$()` n'est pas une erreur : `//` ouvre un commentaire dans ce format.

**L'application iOS n'a encore jamais été compilée sur un Mac.** Voir [ce qu'aucun test ne couvre](12-testing.md#ce-quaucun-test-ne-couvre).

## Tout avec Docker

```bash
cp server/.env.example server/.env
docker compose --profile app up -d --build
docker compose run --rm server demo
```

Le serveur est sur 4500, la console sur 4501.

## Essayer

En développement, aucun SMS ne part : le code s'affiche à l'écran, et l'application le dit. La démonstration crée ces comptes. Leurs numéros commencent par `00`, aucun abonné n'en a de pareil.

| Compte | Numéro | Où |
| :--- | :--- | :--- |
| Awa Coulibaly, cherche un logement | `00 00 00 01` | Application |
| Moussa Diarra, particulier qui publie | `00 00 00 10` | Application |
| Djoliba Immobilier, agence | `00 00 00 11` | Application |
| Équipe de relecture | `00 00 00 90` | Console |
| Administration | `00 00 00 99` | Console |

**Tapez l'indicatif : `+223 00 00 00 01`.** Un numéro qui commence par `00` se lit sinon comme un numéro international.

Un tour complet :

1. Dans l'application, cherchez une location à moins de 20 minutes à moto d'un lieu, ouvrez une fiche, ajoutez-la aux favoris, sans compte.
2. Connectez-vous avec Awa et demandez une visite.
3. Déconnectez-vous, entrez avec l'annonceur nommé sur la fiche, et acceptez la visite.
4. Publiez un bien : type, lieu, photos, prix, envoi.
5. Dans la console, relisez-le et publiez-le. Il apparaît dans l'application.

Pour voir votre propre compte dans la console, inscrivez-vous dans l'application, puis :

```bash
cd server && ./gradlew run --args="admin 70123456"
```
