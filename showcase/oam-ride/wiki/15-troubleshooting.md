# Dépannage

## Installation

**`pnpm setup` ne fait rien d'utile.** C'est une commande de pnpm. Écrivez `pnpm run setup`.

**« SEED_PASSWORD manque » ou « JWT_SECRET ».** `api/.env` n'existe pas, ou une valeur est vide. Voir [Configuration](04-configuration.md).

**Le port 5542 est pris.** Changez-le dans `docker-compose.yml` et dans `DATABASE_URL`.

**« ENOENT … vendor\\… » sous Linux.** Un lock écrit sous Windows avec des barres inversées. Remplacez `file:..\vendor` par `file:../vendor` dans `package.json` et `pnpm-lock.yaml`.

## Cartes et prix

**« La carte ne s'affiche pas ».** Le téléphone ou le navigateur ne joint pas OpenAfricaMaps. Ouvrez `EXPO_PUBLIC_OAM_URL` suivi de `/maps/styles/light` depuis le même appareil.

**« Pas de prix ».** Le serveur ne joint pas OpenAfricaMaps, ou ses moteurs d'itinéraires sont arrêtés. Regardez les lignes `[OpenAfricaMaps]` du journal de l'API.

**« Hors de la zone desservie ».** Le point est loin de `SERVICE_AREA`. Un appareil à l'étranger donne sa vraie position : utilisez `?position=` sur la démonstration web.

**La recherche ne trouve pas un lieu connu.** Il est peut-être à plus de 35 km, ou absent d'OpenStreetMap. Montrez-le sur la carte.

## Courses

**« Aucun taxi libre près de vous ».** Il faut un chauffeur validé, lumignon allumé, vu depuis moins de 90 secondes, avec le véhicule demandé, à moins de 20 minutes de route.

**Le chauffeur n'est plus appelé.** L'application est en arrière-plan : elle n'envoie plus de position. Rouvrez-la.

**Une course bloque les essais.** Annulez-la depuis la console, page de la course.

**« Vous êtes encore loin du point de départ ».** Le bouton demande d'être à moins de 400 m. En démonstration, activez la conduite simulée.

## Console

**La connexion revient à la page de connexion.** En `http`, `COOKIE_SECURE` doit valoir `false`, sinon le navigateur jette le cookie.

**Les véhicules ne bougent pas.** `API_PUBLIC_URL` doit être joignable par le navigateur, et l'adresse de la console présente dans `CORS_ORIGINS`.

## Application

**Expo Go affiche une erreur de module natif.** C'est normal : il faut une version de développement. Voir [Installation](03-installation.md#sur-un-téléphone).

**« Network request failed » sur un téléphone.** `localhost` désigne le téléphone. Utilisez `adb reverse`, ou l'adresse de l'ordinateur, puis relancez Metro : l'adresse est lue à la construction.

**Metro ne voit pas les changements.** La variable `CI` est définie : elle coupe la surveillance des fichiers.

**Gradle demande un NDK ou des build-tools absents.** Donnez ceux qui sont installés avec `ANDROID_NDK_VERSION` et `ANDROID_BUILD_TOOLS_VERSION`, puis relancez `pnpm prebuild:android`.

**Windows : « ninja: error: mkdir(…): No such file or directory » ou « Filename longer than 260 characters ».** Le `ninja` livré avec le SDK Android s'arrête à 260 caractères, même quand Windows accepte les chemins longs. Expo 58 empêche en plus CMake de raccourcir les noms. `mobile/plugins/with-short-paths.js` corrige les deux, sous Windows seulement : relancez `pnpm prebuild:android`. Si l'erreur reste, le dossier est trop profond. La construction a réussi avec un chemin de 68 caractères jusqu'à `mobile` ; au-delà, rapprochez le projet de la racine du disque.

**La voix parle pendant un essai.** Le bouton du haut-parleur la coupe. Dans les tests, elle est toujours remplacée : voir [Tests](12-testing.md#aucun-test-ne-fait-de-bruit).
