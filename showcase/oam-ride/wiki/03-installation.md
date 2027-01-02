# Installation

## Ce qu'il faut

- Node.js 24 et pnpm 11.
- Docker, pour la base.
- Un serveur OpenAfricaMaps joignable, avec le Mali importé et des moteurs d'itinéraires pour la voiture et la moto. Voir son [guide d'installation](https://github.com/openafricamaps/OpenAfricaMaps).
- Pour Android : le SDK Android (plateforme 37, build-tools 36 au moins, NDK) et Java 21, celui d'Android Studio convient. React Native compile avec Java 17 : Gradle le télécharge une fois s'il ne le trouve pas.

Vérifiez d'abord qu'OpenAfricaMaps répond :

```bash
curl "http://localhost:3005/v1/places/autocomplete?q=mosquee&limit=1"
```

Si le serveur répond `401`, il demande une clé : ajoutez `-H "Authorization: Bearer <clé secrète>"`, et mettez cette clé dans `OAM_API_KEY`.

## Installer

```bash
pnpm run setup
cp api/.env.example api/.env
cp console/.env.example console/.env
cp mobile/.env.example mobile/.env
```

`pnpm run setup` installe les quatre dossiers. Écrivez bien `run` : `pnpm setup` est une autre commande de pnpm.

Donnez à `JWT_SECRET`, dans `api/.env`, le résultat de :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## La base

```bash
pnpm db:up
pnpm db:setup
```

`db:setup` crée le schéma, puis les données de démonstration : comptes, dossiers de chauffeurs et 28 jours de courses sur de vrais itinéraires. Les relancer remplace les données de démonstration et ne touche à rien d'autre.

## Lancer

```bash
pnpm -C api dev
pnpm -C console dev
pnpm -C mobile web
```

La console est sur <http://localhost:4201>, la démonstration de l'application sur <http://localhost:4202>.

## Une course dans deux fenêtres

Chaque fenêtre du navigateur a sa propre session. `?position=latitude,longitude` y place la personne ; sans rien, la position est celle de `EXPO_PUBLIC_DEMO_POSITION`, et `?position=gps` rend la main au navigateur.

1. Fenêtre 1 : <http://localhost:4202/?position=12.6596,-7.9893>, connectez la cliente.
2. Fenêtre 2 : <http://localhost:4202/?position=12.6512,-7.9950>, connectez le chauffeur et allumez le lumignon.
3. Commandez dans la première, acceptez dans la seconde.

Avec `EXPO_PUBLIC_SIMULATE` de 1 à 4, le chauffeur roule seul, à cette vitesse, sur l'itinéraire de son guidage. **Il parle** : le bouton du haut-parleur, en haut à droite, coupe la voix.

## Des chauffeurs simulés

```bash
pnpm simulate                          # huit chauffeurs
pnpm simulate --clients 3 --speed 2    # et trois clients qui commandent
```

Ils passent par la même API que tout le monde et suivent de vrais itinéraires. L'interface écrit « Simulation » à côté de leur nom. Arrêtez-les pour jouer une course vous-même : ils accepteraient à votre place.

## Sur un téléphone

Expo Go ne contient pas la carte native. Il faut construire l'application une fois :

```bash
cd mobile
pnpm prebuild:android
pnpm android
```

Téléphone branché en USB, avec `localhost` dans `mobile/.env` :

```bash
adb reverse tcp:4200 tcp:4200
adb reverse tcp:3005 tcp:3005
```

Sans câble, mettez l'adresse de l'ordinateur sur le réseau. L'adresse est lue à la construction : relancez Metro après l'avoir changée.

React Native 0.88 demande la plateforme Android 37, les build-tools 37.0.0 et son propre NDK. Gradle les télécharge s'ils manquent. Pour vous servir de ceux que vous avez, donnez leurs versions avant `prebuild` :

```bash
export ANDROID_NDK_VERSION=28.2.13676358 ANDROID_BUILD_TOOLS_VERSION=36.0.0
pnpm prebuild:android
```

La première construction télécharge plusieurs centaines de mégaoctets. Si le réseau coupe (« Hôte inconnu »), relancez : Gradle reprend où il s'est arrêté. Pour aller plus vite, ne construisez que l'architecture de votre téléphone :

```bash
cd android
./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a
```

Pour iOS, il faut un Mac : `pnpm ios`. Cette cible n'a pas été construite.
