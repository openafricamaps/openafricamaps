# Intégration d'OpenAfricaMaps

OAM-Fleet utilise le SDK Laravel officiel, `openafricamaps/laravel` 1.0.0, copié sans modification dans `packages/openafricamaps-laravel`. Aucune partie n'appelle OpenAfricaMaps sans passer par lui.

## Qui appelle quoi

| Besoin | Fonction du SDK | Fichier |
| :--- | :--- | :--- |
| Les quatre cartes | `<x-oam-map>` et son objet `OamMap` | `resources/views/livewire/`, `resources/js/fleet/map.js` |
| « Missira, à 40 m au nord de… » | `reverse` | `app/Fleet/Map/Atlas.php` |
| Trajet posé sur les routes, distance | `mapMatching` | `app/Fleet/Trips/RoadMatcher.php` |
| Recherche d'un lieu | `autocomplete` | `app/Fleet/Map/Places.php` |
| Contour d'un quartier | `localities`, puis `locality` avec `geometry` | idem |
| Zone « à dix minutes d'ici » | `isochrone` | idem |
| Véhicule le plus proche par la route | `matrix` | idem |
| Trajets de la démonstration | `directions` | `app/Demo/Roads.php`, `fleet:simulate` |
| Pannes simulées dans les tests | `Oam::fake()` | `tests/Feature/ZonesTest.php`, `LateTripsTest.php` |

`app/Fleet/Map` et `RoadMatcher` sont les seuls endroits du serveur qui connaissent le SDK. Un écran demande « le véhicule le plus proche », pas une matrice.

## Du GPS à la route

Le tracé d'un GPS coupe les virages et tremble à l'arrêt. `mapMatching` rend la route suivie et sa longueur. Un trajet y passe quand il est fini :

1. un point tous les vingt mètres suffit, les autres sont retirés ;
2. le reste part par cent, la limite du service, en huit appels au plus. Chaque appel reprend le dernier point du précédent ;
3. le résultat est gardé **seulement s'il est crédible** : entre 0,75 et 1,35 fois la distance du GPS. Sinon l'historique montre le tracé du GPS, et l'écrit.

Sur les 414 trajets de la démonstration, 414 ont été posés, avec un rapport moyen de 1,013.

## Une position devient des mots

`reverse` rend le quartier, et un repère avec sa distance et sa direction. `Atlas` en fait une phrase, et la garde trente jours pour un carré d'environ quarante mètres. Un véhicule qui roule ne redemande un nom qu'après 150 m.

## Dessiner une zone sans dessiner

- **Un quartier** : `localities` donne son contour, relevé par OpenStreetMap ou approché. L'écran dit lequel.
- **Un temps de trajet** : `isochrone` donne ce qu'on atteint. À Bamako, un cercle mentirait : deux kilomètres peuvent cacher le fleuve et vingt minutes.

Le contour est copié dans la base. L'entrée d'un véhicule se calcule ensuite dans PostGIS, sans réseau.

## La carte vivante

`<x-oam-map>` ouvre la carte, avec son thème, ses crédits et sa clé publique. `resources/js/fleet/map.js` y ajoute ce que le SDK n'a pas : une flèche qui montre le cap, un anneau, un carré, un cercle barré. Ce sont des images dans une couche MapLibre, ouverte par `map.maplibre`, que le SDK laisse accessible pour cela.

La liste, à côté, dit tout ce que montre la carte.

## Quand OpenAfricaMaps ne répond pas

| Ce qui manque | Ce que voit la personne |
| :--- | :--- |
| Le fond de carte | « Une partie du fond de carte n’a pas pu être chargée », et la liste reste à jour |
| Le nom d'un lieu | Le dernier nom connu, sinon « nom du lieu à venir » |
| Le tracé sur les routes | Le tracé du GPS, avec la raison. Nouvel essai chaque heure, pendant deux jours |
| La recherche, un quartier, un temps de trajet | Un message, et le dessin à la main reste possible |

**Les positions, les alertes et les trajets n'en dépendent pas.** Le serveur de cartes peut être arrêté une journée sans rien perdre.

## La clé privée reste sur le serveur

`OAM_API_KEY` sert aux appels du serveur. La page ne reçoit que `OAM_PUBLIC_KEY`, limitée à votre site. `MapAddressTest` le vérifie.

## Défauts et limites du SDK constatés

Constatés le 27 décembre 2026 avec la version 1.0.0, contre un serveur local avec les données du Mali. Rien n'a été modifié dans `packages/`. Les défauts marqués « corrigé » le sont dans les paquets embarqués aujourd'hui, avec un serveur OpenAfricaMaps à jour.

### 1. Une seule adresse pour le serveur et pour le navigateur (corrigé)

- **Reproduction** : dans Docker, `OAM_URL=http://host.docker.internal:3005/v1`. Les appels de PHP passent, la carte reste vide : cette adresse est aussi écrite dans la page, et le navigateur ne l'atteint pas.
- **Effet** : l'application est inutilisable dans un conteneur, ou quand le serveur de cartes a une adresse interne.
- **Correction** : la clé `public_url` de `config/openafricamaps.php`, remplie par `OAM_PUBLIC_URL`, est écrite dans les pages. Notre liaison dans `AppServiceProvider` est retirée. `MapAddressTest` vérifie l'adresse.

### 2. `mapMatching` coupait l'heure à la seconde, en silence (corrigé)

- **Reproduction** : une trace de 95 points. Un point toutes les dix secondes rend 8 145 m ; les mêmes points toutes les 500 ms, 3 004 m ; tous dans la même seconde, une erreur « Aucun résultat pour ces points ».
- **Effet** : les points dont la seconde se répète sont écartés sans avertissement, et la distance est fausse. Même défaut dans les SDK JavaScript et Flutter.
- **Correction** : le service garde un point par seconde. `PositionIntake` n'en garde pas plus non plus, pour ne pas remplir la base, et `RoadMatcher` refuse encore une distance peu crédible : un signal faible peut aussi la fausser.

### 3. `autocomplete` préfère le nom à la proximité

- **Reproduction** : `autocomplete('aéroport', at: [12.6392, -8.0029])`, à Bamako. Les cinq premières réponses : Kidal (1 198 km), Bourem (951), Ansongo (977), Ménaka (1 174), Kenieba (353). Sénou, à 13 km, est sixième.
- **Effet** : avec cinq suggestions, l'aéroport de la ville n'apparaît pas. Aucune réponse ne dit sa ville : on ne distingue pas deux « Grand Marché ».
- **Contournement** : demander vingt réponses, mettre devant celles à moins de cinquante kilomètres de la flotte, et écrire la distance.
- **Proposition** : un poids plus fort pour `at`, et la localité ou la région dans la réponse.

### 4. Pas de `locality(id)`, et une recherche rangée par nom (corrigé)

- **Reproduction** : `localities(q: 'Missira', geometry: true)` rendait d'abord trois « Mission », puis « Missira ». `country()`, `area()` et `place()` existaient, pas `locality()`.
- **Effet** : le contour d'un quartier choisi obligeait à refaire la recherche et à y retrouver l'identifiant.
- **Correction** : `locality($id, geometry: true)` donne le quartier, et la recherche rend les noms exacts d'abord. Entre deux quartiers du même nom, `Places` met encore devant le plus proche de la flotte.

### 5. Les marqueurs sont des ronds

- **Reproduction** : `Marker` accepte une couleur et un titre, pas de forme, d'image ni de rotation.
- **Effet** : impossible de montrer le cap d'un véhicule, ou de distinguer deux états sans la couleur.
- **Contournement** : une couche MapLibre à nous.
- **Proposition** : `icon` et `rotation` dans `setMarkers`.

### 6. Un changement de thème efface les couches ajoutées, sans le dire

- **Reproduction** : ajouter une couche par `map.maplibre`, puis `map.setTheme('dark')`. Les couches du SDK reviennent, la nôtre non.
- **Contournement** : écouter `style.load` de MapLibre, et redessiner après le SDK.
- **Proposition** : un évènement `themechange`, émis quand les couches du SDK sont en place.

### 7. `<x-oam-map>` impose une hauteur dans la page

- **Reproduction** : sans attribut `height`, la balise reçoit `style="height: 400px"`.
- **Effet** : une feuille de style ordinaire ne peut pas donner sa hauteur à la carte, et une politique `style-src` sans `unsafe-inline` la réduit à zéro.
- **Contournement** : une règle `!important` hors des couches CSS, et `unsafe-inline` pour les styles seulement.
- **Proposition** : une classe et une variable CSS, sans style écrit dans la balise.

### 8. `fit` n'a pas de zoom maximal

- **Reproduction** : `map.fit()` sur deux véhicules garés côte à côte.
- **Effet** : la carte se colle à un mur.
- **Contournement** : `showPoints`, qui fixe le zoom à 15 sous huit millièmes de degré.
- **Proposition** : une option `maxZoom`.

### 9. Le fond de carte demande des fichiers absents

- **Reproduction** : ouvrir n'importe quelle carte de Bamako. La console signale l'image `townhall`, absente du sprite, et les caractères 1024-1279, qui répondent 404.
- **Effet** : une mairie sans icône, et des erreurs dans la console de chaque page. Le défaut est dans l'API, pas dans le SDK.
- **Proposition** : ajouter l'image et la plage de caractères.

### Limites, sans défaut

- `matrix` accepte vingt-cinq départs : « Au plus près » garde d'abord les vingt-cinq véhicules les plus proches à vol d'oiseau.
- Sans moteur pour les camions et les tricycles, le service répond avec une route de voiture. Une distance de camion peut donc emprunter une rue qui lui est interdite.
- `geofence()` dit dedans ou dehors, sans la distance au bord. Il ne peut pas servir à des alertes : au bord, le bruit du GPS en ferait des dizaines.
- `reverse` peut rendre comme repère le lieu où l'on est. Sous vingt mètres, `Atlas` écrit son nom sans « près de ».
- Le paquet est copié ici : l'application a été faite avant sa publication sur [Packagist](https://packagist.org/packages/openafricamaps/laravel).
