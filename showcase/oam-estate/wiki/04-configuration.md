# Configuration

## Le serveur : `server/.env`

Les variables d'environnement passent avant le fichier.

| Variable | Par défaut | Sens |
| :--- | :--- | :--- |
| `ESTATE_ENV` | `development` | `production` refuse les réglages d'essai et ajoute HSTS |
| `HOST`, `PORT` | `0.0.0.0`, `4500` | Où écouter |
| `DATABASE_URL` | `jdbc:postgresql://127.0.0.1:5545/oam_estate` | Une adresse JDBC |
| `DATABASE_USER`, `DATABASE_PASSWORD` | `oam_estate` | |
| `FILES_DIR` | `files` | Le dossier des photos. À sauvegarder avec la base |
| `APP_SECRET` | valeur d'essai | Décale les positions approximatives, protège les codes. **Obligatoire en production**, 32 caractères au moins |
| `OAM_URL` | `http://localhost:3005/v1` | OpenAfricaMaps, vu du serveur |
| `OAM_API_KEY` | vide | Clé secrète, si le serveur de cartes en demande une. Il lui faut le droit `routing` |
| `SMS_MODE` | `screen` | `screen` montre le code dans l'application. `http` l'envoie. **`screen` est refusé en production** |
| `SMS_URL`, `SMS_TOKEN`, `SMS_SENDER` | vides, `OAM Estate` | La passerelle : `POST {to, from, text}`, avec `Authorization: Bearer` |
| `DIAL_CODE` | `223` | Indicatif ajouté à un numéro tapé sans lui |
| `LISTING_DAYS` | `60` | Durée de vie d'une annonce |
| `TRUST_PROXY` | `false` | `true` derrière votre proxy, sinon tous les visiteurs partagent la même limite de débit. Jamais sans proxy : l'adresse se forgerait |

**Ne changez plus `APP_SECRET` une fois en ligne.** Les cercles se déplaceraient tous, et comparer l'ancien et le nouveau aiderait à retrouver les vraies positions.

`ALLOW_DEMO=true` autorise la commande `demo` en production. Elle mélange des annonces inventées aux vraies : ne le faites que pour une démonstration publique.

## La console : `console/.env`

| Variable | Par défaut | Sens |
| :--- | :--- | :--- |
| `API_URL` | `http://localhost:4500` | Le serveur, vu de la console |
| `API_PUBLIC_URL` | `http://localhost:4500` | Le serveur, vu du navigateur : les photos |
| `OAM_PUBLIC_URL` | `http://localhost:3005/v1` | La carte, vue du navigateur |
| `OAM_PUBLIC_KEY` | vide | La clé **publique**, visible de tous |
| `COOKIE_SECURE` | `false` dans l'exemple | `true` dès que la console est en `https` |

## Android : `android/gradle.properties`, ou `-P`

| Propriété | Par défaut |
| :--- | :--- |
| `estate.api` | `http://10.0.2.2:4500` |
| `estate.maps` | `http://10.0.2.2:3005/v1` |
| `estate.mapsKey` | vide. La clé **publique** : elle se lit dans l'APK |

La signature vient de l'environnement : `ESTATE_KEYSTORE`, `ESTATE_KEYSTORE_PASSWORD`, `ESTATE_KEY_ALIAS`, `ESTATE_KEY_PASSWORD`. Sans eux, l'APK publié n'est pas signé et ne s'installe pas.

## iOS : `ios/Local.xcconfig`

`ESTATE_API`, `ESTATE_MAPS`, `ESTATE_MAPS_KEY` et `DEVELOPMENT_TEAM`. Ce fichier est ignoré par git ; `Config.xcconfig` donne les valeurs de développement.

## Docker : `.env` à la racine

`DB_PASSWORD`, `BIND_ADDRESS`, `DOCKER_OAM_URL`, et les adresses publiques données à la console. Tout est commenté dans [`.env.example`](../.env.example).

## Ce qui se règle dans le code

| Règle | Valeur | Où |
| :--- | :--- | :--- |
| Rayon du cercle montré | 350 m | `listings/Models.kt`, et `circle` dans chaque application |
| Décalage de la position | 120 à 300 m | `listings/Places.kt`, `shownPoint` |
| Photos par annonce | 12 | `listings/Listings.kt` |
| Annonces en préparation | 10 par personne | idem |
| Annonces nécessaires pour un prix médian | 5 | idem, `market` |
| Épingles sur la carte | 250 | `listings/Search.kt` |
| Conversations nouvelles par jour | 30 | `talks/Talks.kt` |
| Codes par numéro | 1 toutes les 45 s, 8 par jour | `accounts/Accounts.kt` |

Le rayon doit rester plus grand que le décalage maximal : sinon le bien sortirait de son cercle.
