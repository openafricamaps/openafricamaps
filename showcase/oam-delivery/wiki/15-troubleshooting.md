# Dépannage

## Installation

**`pnpm setup` ne fait rien d'utile.** C'est une commande de pnpm. Écrivez `pnpm run setup`.

**L'API s'arrête avec « Configuration incorrecte ».** Le message nomme la variable. Le plus souvent, `api/.env` n'existe pas ou `JWT_SECRET` est vide. Voir [Configuration](04-configuration.md).

**Le port 5543 est pris.** Changez-le dans `docker-compose.yml` et dans `DATABASE_URL`.

**« Version solving failed » avec `flutter pub get`.** Trois paquets demandent des versions différentes de `dbus`. Les bornes de `connectivity_plus` et `wakelock_plus`, dans `pubspec.yaml`, l'évitent : gardez-les, et gardez `pubspec.lock`.

**« maplibre-gl 6.16.0 attendu ».** `pnpm install` à la racine, puis `pnpm mobile:setup`.

## Cartes et prix

**La carte est vide.** L'appareil ne joint pas OpenAfricaMaps. Ouvrez `OAM_URL` suivi de `/maps/styles/light` depuis le même appareil. Dans la version web, vérifiez aussi que `mobile/web/maplibre/` existe.

**« Le service de cartes ne répond pas ».** L'API n'obtient pas de réponse en six secondes. Son journal nomme l'appel (`matrix`, `eta`…). Un `429` dans ce journal : le quota de 600 demandes par minute est dépassé.

**« Nous ne livrons pas encore jusque-là ».** Le point est à plus de `AREA_MARGIN_METERS` de `SERVICE_AREA`. Loin de Bamako, simulez une position dans Chrome : `More tools`, `Sensors`.

**Un commerce ne livre nulle part.** Sa zone n'a pas pu être calculée. Enregistrez à nouveau l'établissement quand OpenAfricaMaps répond.

**« Trajet calculé pour une voiture ».** Le serveur de cartes n'a pas de moteur pour ce véhicule. Ce n'est pas une panne.

## Livreurs

**Aucune course n'arrive.** Il faut un dossier validé, être en service, une position de moins de cinq minutes, à moins de dix kilomètres du départ, et de la place. Une course de tricycle ne va qu'à un tricycle.

**« Terminez vos livraisons avant de vous arrêter ».** On ne quitte pas le service avec des commandes en main.

**« Attendez encore ».** « Personne à la porte » demande cinq minutes d'attente. Réglable : `NO_SHOW_SECONDS`.

**Le code est bloqué.** Cinq erreurs ferment la saisie cinq minutes. Si le client a perdu son téléphone, l'équipe peut fermer la commande dans la console, avec une raison.

**Une commande reste en route pour toujours.** Le livreur a perdu son téléphone, par exemple. L'équipe la ferme ou l'annule depuis la console.

## Console

**La connexion revient à la page de connexion.** En `http`, `COOKIE_SECURE` doit valoir `false`, sinon le navigateur jette le cookie.

**Rien ne bouge en direct.** Le navigateur doit joindre `API_PUBLIC_URL`, et l'adresse de la console doit être dans `CORS_ORIGINS`.

**Pas de son à l'arrivée d'une commande.** Le navigateur demande un premier geste sur la page. Touchez-la une fois après l'ouverture.

## Application

**« Pas de réseau » sur un téléphone, alors qu'il y en a.** `localhost` désigne le téléphone. Donnez l'adresse de l'ordinateur avec `--dart-define`, puis recompilez.

**La version web garde un ancien écran.** Rechargez deux fois, ou videz les données du site.

**Le livreur n'est plus suivi, écran éteint.** Certains téléphones arrêtent les applications pour ménager la batterie. Autorisez OAM-Delivery à tourner sans restriction dans les réglages.

**Windows : une construction Android échoue sur un nom de fichier trop long.** Rapprochez le projet de la racine du disque.

**La voix parle pendant un essai.** Le bouton du haut-parleur la coupe. Dans les tests, elle est toujours remplacée : voir [les tests](12-testing.md#aucun-son).
