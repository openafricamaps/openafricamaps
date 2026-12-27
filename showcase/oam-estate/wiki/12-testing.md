# Tests

## Tout lancer

```bash
docker compose up -d --wait db

cd server  && ./gradlew test                                      # avec PostGIS, sans OpenAfricaMaps
cd android && ./gradlew :app:testDebugUnitTest :app:lintDebug     # sans serveur, sans téléphone
cd console && pnpm typecheck && pnpm lint && pnpm test
cd ios/EstateKit && swift test                                    # macOS ou Linux
```

Avec un serveur OpenAfricaMaps et les données du Mali :

```bash
cd server && ./gradlew test -Plive      # les mêmes, et six tests contre la vraie carte
scripts/live.sh android                 # les écrans d'Android contre un vrai serveur
scripts/live.sh ios                     # EstateKit contre un vrai serveur
```

Et la console, dans un navigateur :

```bash
cd server  && ./gradlew installDist
cd console && pnpm build && pnpm test:e2e
```

`live.sh` et les parcours utilisent une base à part, `oam_estate_e2e`, vidée et remplie à chaque fois. Les tests du serveur ont la leur, `oam_estate_test`. **Vos données ne sont pas touchées** : l'option qui vide refuse toute base dont le nom ne finit pas par `_e2e`.

Sans Swift sur la machine, `live.sh ios` passe par Docker.

## Ce qui est couvert

| Suite | Nombre | Contenu |
| :--- | :-: | :--- |
| Serveur | 30 | Connexion, vie d'une annonce, position cachée, droits, photos, filtres, pagination, zones, messages, relecture. Sur une vraie base PostGIS |
| Serveur, carte réelle | 6 | Quartier, contour, isochrone, trajet par un pont, alentours, panne |
| Android | 32 | Prix et dates, réseau coupé ou menteur, favoris, écrans, textes agrandis |
| Android, serveur réel | 8 | Chercher, filtrer, lire une fiche, se connecter, écrire, publier un bien entier avec ses photos |
| EstateKit | 22 | Prix et dates, réseau, état, recherche, publication. Dont trois contre un vrai serveur |
| Console | 7 et 5 | Doutes ; relire, publier, refuser, signaler, suspendre, accès refusé, écran étroit |

### Exemples de règles tenues par un test

- La vraie porte ne sort jamais du serveur : ni dans la fiche, ni dans la recherche, ni dans un trajet.
- Changer le bien repasse en relecture, changer le prix non.
- Les pages se suivent sans trou ni doublon, même à prix égal.
- Une photo perd sa position GPS et se remet droite.
- Sans carte, une annonce s'écrit quand même.
- Un Wi-Fi qui répond par une page de connexion ne ferme pas l'application.

## Regarder les écrans d'Android

Les tests dessinent de vrais écrans avec Robolectric. Pour les garder en images :

```bash
scripts/live.sh android mes-images
```

La carte n'y est pas : MapLibre dessine avec la carte graphique du téléphone. Sa place reste vide.

## Résultats

Le 27 décembre 2026, sous Windows 11, contre un serveur OpenAfricaMaps local avec les données du Mali :

| Vérification | Résultat |
| :--- | :--- |
| Serveur, avec la carte réelle | 36 sur 36 |
| Android, sans serveur | 32 sur 32, lint sans remarque |
| Android, contre un vrai serveur | 8 parcours sur 8 |
| EstateKit, sous Linux | 22 sur 22, dont 3 contre un vrai serveur |
| Console | 7 sur 7, types et lint propres |
| Console, dans Chrome | 5 parcours sur 5 |
| APK publiés, non signés | arm64 14,5 Mo, armv7 11,5 Mo, x86_64 14,9 Mo |
| Images Docker | Construites et essayées : serveur 359 Mo, console 210 Mo |

Tout, sauf les images Docker, a été lancé sur une copie propre du dossier, sans `.env` ni fichier construit.

## Ce qu'aucun test ne couvre

**Sur un téléphone, seule la carte des annonces d'Android a été vue**, sur un Galaxy A16 sous Android 17. L'application Android est compilée, en version de développement et en version publiée. **L'application iOS n'a jamais été compilée** : il faut un Mac. EstateKit, qui contient ses modèles, ses règles et ses phrases, est compilé et testé sous Linux. Les écrans ont été relus par le compilateur Swift contre une imitation de SwiftUI : les types sont cohérents, le rendu n'a pas été vu.

À vérifier en premier sur un appareil :

1. la carte native : épingles, cercle, zone, trajet, thème clair et sombre ;
2. le dessin d'une zone au doigt ;
3. l'épingle fixe à la publication, et l'adresse qui suit ;
4. la position, son refus, et l'appareil photo ;
5. la session après un redémarrage du téléphone ;
6. un lecteur d'écran, d'un bout à l'autre d'une recherche.

La CI est écrite, elle compile l'application iOS sur macOS, mais elle n'a jamais tourné.
