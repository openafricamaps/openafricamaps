# OpenAfricaMaps Showcase

Cinq applications Open Source qui montrent ce que l'on peut construire avec les SDK d'[OpenAfricaMaps](../README.md) (OAM). Chacune est un projet complet et indépendant : son dossier se copie, s'installe, se teste et se déploie seul.

| Projet | Ce que c'est | SDK OAM utilisé | État |
| :--- | :--- | :--- | :--- |
| [`oam-places/`](oam-places/) | Annuaire de lieux et découverte de quartier | JavaScript | Terminé |
| [`oam-ride/`](oam-ride/) | Courses en taxi et moto-taxi | React Native, JavaScript | Terminé |
| [`oam-delivery/`](oam-delivery/) | Livraison de repas, colis et marchandises | Flutter, JavaScript | Terminé |
| [`oam-fleet/`](oam-fleet/) | Gestion de flotte et suivi GPS | Laravel | Terminé |
| [`oam-estate/`](oam-estate/) | Annonces immobilières sur la carte | Kotlin, Swift, JavaScript | Terminé |

## Démarrer OpenAfricaMaps

Les cinq projets appellent un serveur OAM, que vous installez vous-même : voir le [guide d'installation](../OpenAfricaMaps/docs/wiki/Installation.md). Chaque projet reçoit son adresse par une variable d'environnement (`OAM_URL`) et ses clés (`OAM_API_KEY` côté serveur, `OAM_PUBLIC_KEY` dans les pages et les applications).

Les données de démonstration sont à Bamako : le serveur doit avoir importé le Mali (`ml`).

Les projets cherchent le serveur sur le port **3005**, alors qu'il s'installe sur le 3000. Mettez `API_PORT=3005` dans `OpenAfricaMaps/.env`, puis `docker compose up -d` (en développement : `PORT=3005`).

### Les clés

Un serveur installé avec Docker refuse toute demande sans clé (`401`). En développement (`pnpm start:dev`), il est ouvert tant qu'aucune clé n'existe : laissez alors ces réglages vides.

- `OAM_API_KEY` : la clé **secrète**. L'installateur en a créé une, dans `OAM_API_KEYS` de `OpenAfricaMaps/.env`.
- `OAM_PUBLIC_KEY`, `EXPO_PUBLIC_OAM_KEY` (application de courses) et `OAM_KEY` (application de livraison) : une clé **publique**, à créer dans l'administration (`http://localhost:3005/admin`, page « Clés d'accès ») ou ainsi, depuis `OpenAfricaMaps/` :

```bash
OAM_ADMIN_TOKEN=$(grep '^OAM_ADMIN_TOKEN=' .env | cut -d= -f2-)
curl -X POST http://localhost:3005/v1/admin/console/keys \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Exemples","kind":"PUBLIC","allowedOrigins":["localhost","127.0.0.1"]}'
```

La clé (`oam_pk_…`) n'est montrée qu'une fois. Une application de téléphone n'envoie pas de site : pour elle, créez une clé sans `allowedOrigins`.

### La version

Le serveur doit être construit depuis ce dépôt, à jour. Un serveur plus ancien ignore l'ordre imposé des tournées et ne connaît pas `locality(id)`.

## Ports

Tous les projets peuvent tourner en même temps.

| Projet | Application | API | Autre | PostgreSQL |
| :--- | :--- | :--- | :--- | :--- |
| OAM-Places | 4100 | même serveur | | 5541 |
| OAM-Ride | Metro 8081, web 4202 | 4200 | console 4201 | 5542 |
| OAM-Delivery | web 4302 | 4300 | console 4301 | 5543 |
| OAM-Fleet | 4400 | même serveur | temps réel 4401 | 5544 |
| OAM-Estate | téléphone | 4500 | console 4501 | 5545 |

---

## Audit des SDK

Fait le 26 décembre 2026, sur un serveur OAM local qui contient le Mali (données OpenStreetMap du 22 novembre 2026).

### Ce qui a été vérifié

| SDK | Version | Vérification | Résultat |
| :--- | :--- | :--- | :--- |
| JavaScript | 1.0.0 | Toutes les méthodes du client, une par une, sur le serveur | Toutes répondent |
| Laravel | 1.0.0 | Tests `live` du SDK | 41 sur 41 |
| Flutter | 1.0.0 | Tests `live` du SDK | 11 sur 11 |
| React Native | 1.0.0 | Test `live` : pack hors ligne de Bamako | 1 sur 1 |
| Kotlin | 1.0.0 | Tests du module JVM avec le serveur, puis construction des deux bibliothèques | Réussi |
| Swift | 1.0.0 | Tests `Live` sous Linux (Swift 6.4), client et hors ligne. La carte iOS demande un Mac | 12 sur 12 |

### Ce que le serveur sait faire

- **Actif** : lieux, recherche, autocomplétion, géocodage direct et inverse, par lots aussi, Plus Codes, vérification d'adresse, itinéraires, navigation guidée, heure d'arrivée, matrices, tournées (un livreur ou une équipe), isochrones, recalage de traces GPS, zones (geofencing), limites administratives, fuseau horaire, tuiles, images de carte, packs hors ligne.
- **Absent** : le trafic en temps réel (`trafficFlow: false`).
- **Modes de trajet** : `driving` et `motorcycle`. Les autres dépendent des moteurs installés.

### Limites à connaître

| Constat | Conséquence pour les applications |
| :--- | :--- |
| Au moment de l'essai, aucun SDK n'était publié. Depuis, ceux pour JavaScript et React Native sont sur npm, celui pour Flutter sur pub.dev, celui pour Laravel sur Packagist, et celui pour Swift a son dépôt | Chaque projet embarque le paquet officiel du SDK, non modifié, dans son propre dossier |
| Marche et vélo : erreur `ROUTING_ENGINE_UNAVAILABLE` si le moteur manque | Lire `capabilities().modes` avant de proposer un mode |
| Camion et tricycle : trajet voiture à la place, signalé dans `meta.modeFallback` | Prévenir la personne |
| Pas de trafic en temps réel | Les durées sont des estimations, à présenter comme telles |
| Pas d'itinéraire sans réseau | Prévoir un état « hors connexion » |
| L'API Places est en lecture seule pour une application : les lieux propres à une installation s'ajoutent par l'administration du serveur | OAM-Places garde ses contributions dans sa base, derrière une interface prévue pour les envoyer plus tard |
| `places()` ne donne pas le nombre total de résultats | Utiliser `aggregatePlaces()` pour compter, `nextCursor` pour la suite |
| Les catégories sont nommées en anglais | Traduire d'après `slug`, qui est stable |
| Une clé publique n'a pas le droit `routing` par défaut | Demander les trajets depuis le serveur, ou donner ce droit à la clé |
| React Native : la carte n'a jamais tourné sur un téléphone, d'après le SDK | Vue dans OAM-Ride sur un Samsung Galaxy A16, jamais sur un iPhone |
| Swift : `OpenAfricaMapsUI` est compilé en CI mais n'a jamais été affiché sur un appareil | À vérifier sur un Mac |

Les défauts trouvés en construisant les applications sont réunis plus bas : [Défauts des SDK](#défauts-des-sdk).

---

## Architecture

| | OAM-Places | OAM-Ride | OAM-Delivery | OAM-Fleet | OAM-Estate |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Application | Next.js | React Native (Expo, build de développement) | Flutter | Laravel, Livewire, Flux | Android : Kotlin, Compose. iOS : Swift, SwiftUI |
| Serveur | Next.js | NestJS | NestJS | Laravel | Ktor (Kotlin) |
| Console | dans l'application | Next.js | Next.js (commerçants et administration) | dans l'application | Next.js (modération) |
| Temps réel | — | WebSocket | WebSocket | Laravel Reverb | — |
| Base | PostgreSQL + PostGIS | PostgreSQL + PostGIS | PostgreSQL + PostGIS | PostgreSQL + PostGIS | PostgreSQL + PostGIS |

### Règles communes

1. **Le SDK d'abord.** Aucun appel HTTP direct à OAM quand le SDK a la méthode, aucune carte MapLibre montée à la main quand le SDK a `OamMap`. Une exception est isolée derrière une interface et expliquée dans le wiki.
2. **Rien d'inventé.** Une méthode absente du SDK n'est pas simulée : la limite est documentée.
3. **Les SDK et le serveur OAM ne sont jamais modifiés** depuis un projet Showcase.
4. **Secrets hors du dépôt.** Seul `.env.example` est versionné.
5. **Données de démonstration annoncées comme telles**, dans l'interface et dans le code.
6. **Interfaces d'administration en Next.js**, jamais en React seul (sauf OAM-Fleet, en Laravel Flux).
7. **Réalités du terrain** : adresse par quartier, repère et Plus Code ; moto par défaut ; réseau lent ou coupé ; montants en francs CFA, sans décimales.
8. **Attribution visible** : les crédits de la carte restent affichés, la licence des données l'exige. Un appui ouvre la fenêtre des sources et de leurs licences.

### Identités visuelles

| Projet | Idée | Couleurs |
| :--- | :--- | :--- |
| OAM-Places | Le guide de quartier, éditorial | Indigo de teinture, jaune mil |
| OAM-Ride | Le taxi, de nuit comme de jour | Encre, jaune taxi |
| OAM-Delivery | Le marché et la cuisine | Bissap, crème |
| OAM-Fleet | Le poste de contrôle, sobre | Bleu pétrole, ardoise |
| OAM-Estate | La maison et la terre | Banco, vert olivier |

## Défauts des SDK

Trouvés en construisant les cinq applications, entre le 26 et le 27 décembre 2026, avec les versions 1.0.0. **Aucun SDK n'a été modifié pour construire les applications.** Chaque défaut est décrit, avec sa reproduction et son contournement, dans la page `wiki/06-openafricamaps-integration.md` du projet indiqué.

### Corrigés depuis

Ces six défauts sont corrigés dans [`OpenAfricaMaps/`](../OpenAfricaMaps/CHANGELOG.md). Les applications embarquent les paquets corrigés et n'ont plus leurs contournements. Elles demandent un serveur OpenAfricaMaps construit depuis ce dépôt, à jour : `before`, `locality(id)` et le recalage à la seconde sont des fonctions du serveur.

| Défaut | SDK | Effet | Correction | Détail |
| :--- | :--- | :--- | :--- | :--- |
| `OamClient` échoue dans un navigateur : « Illegal invocation » | JavaScript | Aucun appel ne passe sans l'option `fetch` | `fetch` est lié à `globalThis` | Ride 1, Estate 8 |
| `setLines` lit `[lat, lng]`, `directions()` rend `[lng, lat]` | JavaScript | Le trajet est dessiné au large de l'Angola, sans erreur | TypeScript refuse les paires `[lng, lat]` de l'API, et la carte prévient en console | Places 1 |
| `mapMatching` écarte les points de la même seconde | JavaScript, Flutter, Laravel | 201 m au lieu de 3 866 m, avec une confiance de 0,98 | Le serveur garde un point par seconde | Ride 2, Delivery 3, Fleet 2 |
| `optimize` peut livrer avant d'avoir pris | Service | Une tournée impossible | `before: [[1, 2]]` impose un ordre entre deux arrêts | Delivery 2 |
| Pas de `locality(id)`, recherche par ordre alphabétique | Tous | « Badalabougou » arrive au 43e rang de sa propre recherche | `locality(id)` avec son contour, noms exacts d'abord | Estate 1, Fleet 4 |
| Une seule adresse pour le serveur et pour la page | Laravel | Carte vide dans Docker | `public_url` (`OAM_PUBLIC_URL`) donne aux pages leur adresse | Fleet 1 |

Les défauts qui suivent restent à corriger.

### Recherche et données

| Défaut | Effet | Détail |
| :--- | :--- | :--- |
| `autocomplete` ignore presque la proximité | « aéroport », à Bamako, donne Kidal, à 1 198 km | Ride 3, Delivery 4, Fleet 3 |
| Aucune suggestion ne nomme sa ville | Quatre « Badala » identiques | Places 5, Delivery 4 |
| `autocomplete` rend `place:n123`, que `place()` refuse | Une suggestion n'ouvre pas sa fiche | Places 6 |
| 85 des 315 « pharmacies » de Bamako sont des arrêts de bus | Totaux et listes faux, aussi pour les banques et les stations | Places 2 |
| `openNow` filtre après le découpage en pages | 5 lieux « ouverts » sur une page de 100 | Places 3 |
| Pas de total quand un filtre est posé | Impossible d'écrire « 36 résultats » | Places 9 |
| `reverse` rend le lieu lui-même comme repère | « Total, près de Total » | Places 10, Ride 11 |
| Catégories en anglais, même en français | Chaque application traduit d'après `slug` | Estate |

### Cartes

| Défaut | SDK | Détail |
| :--- | :--- | :--- |
| Un repère est un cercle : ni image, ni rotation, ni nom pour un lecteur d'écran | Tous | Places 8, Delivery 9, Fleet 5, Estate 4 |
| Rien ne dit que la carte s'est arrêtée | Tous | Places 7, Ride 10, Delivery 10, Estate 2 |
| Pas de passage d'un point de l'écran à une position | Kotlin, Swift | Estate 3 |
| Aucun signal si le style ne se charge pas | React Native, Flutter | Ride 8, Delivery 8 |
| `moveTo` sans marge, `fit` sans zoom maximal | React Native, Flutter, JavaScript | Ride 10, Delivery 10, Fleet 8 |
| Un changement de thème efface les couches ajoutées, sans prévenir | Flutter, JavaScript | Delivery 7, Fleet 6 |
| `<x-oam-map>` écrit sa hauteur dans la page, la carte web impose sa position | Laravel, JavaScript | Fleet 7, Ride 9 |
| Image `townhall` et caractères 1024 à 1279 absents du style | Service | Fleet 9 |
| Pas de style noir pour les écrans OLED | Tous | Estate 7 |
| `OamSearchField` impose sa loupe et son fond | Swift | Estate 5 |

### Navigation

| Défaut | SDK | Détail |
| :--- | :--- | :--- |
| Consignes avec une distance figée, et au « tu » | Service | Ride 7, Delivery 1 |
| Pas de direction de départ : demi-tours inutiles | Service | Delivery 5 |
| `NavigationSession` oublie le nom de l'arrivée | Flutter | Delivery 6 |
| `RouteDrive`, qui rejoue un trajet, manque hors du mobile | JavaScript | Ride 6 |
| Importer un simple hook charge la carte native | React Native | Ride 5 |
| `useOamSuggestions` ne dit pas s'il cherche, a échoué ou n'a rien trouvé | React Native | Ride 4 |
| `distanceMeters` existe mais n'est pas publique | Flutter, Swift | Delivery 11, Estate 6 |

### Limites, sans être des défauts

`matrix` accepte 25 départs. `geofence` refuse un champ en plus et ne donne pas la distance au bord. Camion et tricycle suivent la route d'une voiture. Moto et voiture ont presque la même durée. Il n'y a pas de trafic en temps réel.

## Ce qui a été vérifié, et ce qui ne l'a pas été

Le 27 décembre 2026, sous Windows 11, contre un serveur OAM local avec les données du Mali.

| Projet | Tests réussis | Parcours réussis | Construit |
| :--- | :--- | :--- | :--- |
| OAM-Places | 31 unitaires, 21 avec la base | 26 dans un navigateur | Application web, image Docker |
| OAM-Ride | 28 et 39 pour l'API, 69 pour l'application | 3 dans un navigateur | API, console, images Docker, APK Android |
| OAM-Delivery | 31 et 43 pour l'API, 48 pour l'application | 2 dans un navigateur | API, console, images Docker, APK Android |
| OAM-Fleet | 75 | 2 dans un navigateur, aussi contre l'image Docker | Image Docker |
| OAM-Estate | 36 pour le serveur, 32 pour Android, 22 pour EstateKit, 7 pour la console | 8 pour Android, 5 dans un navigateur | Images Docker, APK Android |

Tous ces tests et ces parcours ont été relancés le même jour avec les SDK corrigés. Les images Docker et les APK ont été reconstruits avec eux, et le nouveau SDK y a été retrouvé, sauf dans l'APK à publier d'OAM-Estate : la réduction du code n'y laisse aucun repère.

Les images Docker des cinq projets ont aussi été lancées sur une base neuve, sans données de démonstration, contre un vrai serveur de cartes.

OAM-Estate et OAM-Delivery, en version de développement, ont été ouvertes sur un Samsung Galaxy A16 sous Android 17 : la carte de Bamako et ses annonces dans la première, la liste des commerces dans la seconde. Rien de plus n'y a été essayé.

OAM-Ride, en version autonome, y a été ouverte le 28 décembre 2026 : connexion, carte claire et sombre, trajet tracé sur la carte, prix, et temps d'arrivée de chauffeurs simulés. Une course y a été commandée, acceptée par un chauffeur simulé, puis annulée. Aucune n'y est allée jusqu'au bout.

**Ce qui n'a pas été vérifié :**

- Pour les trois applications sur téléphone, un parcours complet, le GPS en mouvement, la voix et l'arrière-plan restent à voir en vrai.
- **Aucune application iOS n'a été compilée**, faute de Mac.
- **GitHub ne lit que `.github/workflows/` à la racine d'un dépôt.** Le `ci.yml` de chaque projet ne servira donc qu'une fois ce projet dans son propre dépôt. Ici, les fichiers `showcase-….yml` de la racine reprennent ses vérifications, sans les parcours, qui demandent un serveur : un changement dans l'un se reporte dans l'autre.
- OAM-Fleet n'a reçu aucun vrai boîtier GPS : ses positions viennent d'un simulateur, annoncé comme tel.
- Aucun SMS ni paiement réel. Les applications ne prennent aucun paiement en ligne.

La page `wiki/12-testing.md` de chaque projet dit quoi regarder en premier.

## Licence

Apache-2.0, dans chaque projet. Données cartographiques : © les contributeurs d'OpenStreetMap, sous licence [ODbL](https://opendatacommons.org/licenses/odbl/).
