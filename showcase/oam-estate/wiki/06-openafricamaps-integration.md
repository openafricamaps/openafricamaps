# Intégration d'OpenAfricaMaps

OAM-Estate utilise les SDK officiels, copiés sans modification dans [`sdk/`](../sdk/README.md), comme le ferait un développeur extérieur :

| SDK | Où |
| :--- | :--- |
| `io.github.openafricamaps:openafricamaps` 1.0.0, Kotlin | `server/` |
| `io.github.openafricamaps:openafricamaps-android` 1.0.0, avec la carte | `android/` |
| `OpenAfricaMaps` et `OpenAfricaMapsUI` 1.0.0, Swift | `ios/` |
| `@openafricamaps/sdk` 1.0.0, JavaScript | `console/` |

Aucune partie n'appelle OpenAfricaMaps sans passer par eux.

## Qui appelle quoi

| Besoin | Fonction du SDK | Fichier |
| :--- | :--- | :--- |
| Quartier, repère et Plus Code d'un bien | `reverse` | `server/.../maps/OamMaps.kt` |
| Contour d'un quartier | `locality(id, geometry = true)` | idem |
| « À 20 minutes à moto de… » | `isochrone` | idem |
| Écoles, marchés, soins autour | `aggregatePlaces`, `places` | idem |
| Trajet et durée vers le bien | `directions` | idem |
| Carte d'Android | `OamMap`, `OamMarker`, `OamZone`, `OamLine` | `android/.../maps/EstateMap.kt` |
| Chercher un lieu, Android | `OamSearchField` | idem |
| Nom du point choisi, Android | `reverse` | idem, `OamGuide` |
| Carte d'iOS | `OamMap`, mêmes objets | `ios/App/Map/EstateMap.swift` |
| Chercher un lieu, iOS | `OamSuggester` | idem |
| Nom du point choisi, iOS | `reverse` | `ios/EstateKit/Sources/EstateKit/Guide.swift` |
| Carte d'un dossier | `OamMap` (`sdk/map`) | `console/src/components/estate-map.tsx` |

Chaque partie n'a donc qu'un ou deux fichiers qui connaissent OpenAfricaMaps. Le serveur passe par l'interface `Maps`, et ses tests par une carte de papier.

## La clé privée reste sur le serveur

Une application se démonte : sa clé est publique. Les téléphones n'ont que la carte, la recherche de lieux et le nom d'un point. Les trajets et les isochrones partent du serveur, pour trois raisons :

1. une clé publique n'a pas le droit `routing` par défaut ;
2. l'arrivée d'un trajet doit être la position **montrée**, pas la vraie ;
3. une zone demandée par cent personnes ne se calcule qu'une fois.

## Chercher par temps de trajet

```kotlin
val answer = oam.isochrone(from.geo(), listOf(minutes), TransportMode.MOTORCYCLE)
val polygon = answer.data.firstOrNull { it.reachable }?.polygon
```

Le polygone entre dans la table `zones`. PostGIS répond ensuite à toutes les recherches :

```sql
ST_Intersects(l.shown, (select area from zones where id = ?))
```

Un cercle mentirait : à Bamako, un kilomètre à vol d'oiseau peut cacher le fleuve et un pont embouteillé.

## Chercher par quartier

Le quartier d'un bien vient de `reverse`, avec son identifiant. L'application ne propose que les quartiers où il y a des annonces, avec leur nombre : elle les demande au serveur, pas à OpenAfricaMaps. Le contour se demande une seule fois, puis se garde.

Le contour est parfois une estimation (`boundaryIsApproximate`). L'application l'écrit.

## La carte des applications

`EstateMap` reçoit des repères, des surfaces et un trait, dans les mots de l'application. Il ajoute au SDK ce qui lui manque, par le `controller.maplibre` que le SDK laisse ouvert exprès : la fin d'un déplacement (Android) et le lieu sous un doigt, pour dessiner une zone (les deux).

Les crédits restent affichés : la licence des données l'exige.

## Quand OpenAfricaMaps ne répond pas

| Ce qui manque | Ce que voit la personne |
| :--- | :--- |
| Le fond de carte | Une carte vide. La liste, les fiches et les filtres marchent |
| La recherche d'un lieu | « La recherche d'adresses attend le réseau. » Le point sur la carte reste possible |
| Une zone par trajet | « La carte ne répond pas. Le reste marche : réessayez dans un moment. » |
| Le contour d'un quartier | La recherche dans le quartier marche, sans dessin. Il est redemandé la fois suivante |
| Le quartier d'une annonce qu'on écrit | L'annonce s'enregistre. Le quartier est redemandé à l'envoi |
| Un trajet dans la fiche | Un bouton « Réessayer », à cet endroit seulement |

## Défauts et limites du SDK constatés

Constatés le 27 décembre 2026 avec les versions 1.0.0, contre un serveur local avec les données du Mali. Rien n'a été modifié dans `sdk/`. Les défauts marqués « corrigé » le sont dans les paquets embarqués aujourd'hui, avec un serveur OpenAfricaMaps à jour.

### SDK Kotlin et Swift

#### 1. Pas de `locality(id)`, et une recherche par ordre alphabétique (corrigé)

- **Reproduction** : `localities(country = "ML", q = "Badalabougou", limit = 100)`. Les huit « Badalabougou » exacts étaient aux rangs 43 à 50. Les premiers résultats étaient « abbabougou » et « Adamabougou ».
- **Effet** : `reverse` donne l'identifiant d'un quartier, mais rien ne permettait de lire ce quartier. Avec la limite par défaut, le bon ne venait pas.
- **Correction** : `locality(id, geometry = true)` rend le quartier et son contour, et la recherche met les noms exacts en premier. `OamMaps.boundary` fait une seule petite demande, toujours gardée : un quartier ne bouge pas.

#### 2. La carte ne dit pas qu'elle s'est arrêtée

- **Reproduction** : poser un bien sous une épingle fixe, au centre. `onUserMove` dit que la personne bouge la carte, rien ne dit qu'elle a fini.
- **Effet** : impossible de demander l'adresse du point au bon moment.
- **Contournement** : Android ajoute `addOnCameraIdleListener` à `controller.maplibre`. Sur iOS, la carte a déjà un délégué, celui du SDK : l'application lit le centre toutes les 300 ms pendant cette étape, et demande l'adresse quand il ne change plus.
- **Proposition** : `onIdle` sur `OamMap`, dans tous les SDK.

#### 3. Pas de passage de l'écran à la carte

- **Reproduction** : dessiner une zone au doigt demande la position sous chaque point touché.
- **Contournement** : `projection.fromScreenLocation` (Android), `convert(_:toCoordinateFrom:)` (iOS), pris à MapLibre.
- **Proposition** : `controller.positionAt(x, y)` et l'inverse.

#### 4. Un repère est un cercle avec un texte

- **Effet** : ni forme, ni image, ni vue. La plaque de prix de l'application ne peut pas être une épingle : le prix s'écrit à côté d'un point de couleur. Un lecteur d'écran ne voit pas les repères.
- **Contournement** : la vue en liste donne les mêmes biens, dans le même ordre, et se lit entièrement.
- **Proposition** : `OamMarker.image`, et un nom accessible.

#### 5. `OamSearchField` impose son apparence sur iOS

- **Reproduction** : en Kotlin, le champ accepte `leadingIcon`, `label` et `placeholder`. En Swift, la loupe est celle du système et le fond aussi.
- **Contournement** : `PlaceField`, sur `OamSuggester`, le moteur du même SDK. La recherche est identique.
- **Proposition** : un `label` et un style, comme en Kotlin.

#### 6. `distanceMeters` est cachée en Swift

- **Reproduction** : publique en Kotlin, `package` en Swift.
- **Contournement** : OAM-Estate n'en a pas besoin, les distances viennent du serveur.
- **Proposition** : la rendre publique.

#### 7. Pas de carte noire

- **Effet** : les applications ont un thème noir pour les écrans OLED. La carte reste alors en sombre, plus claire que le reste.
- **Proposition** : un style `black`.

### SDK JavaScript

#### 8. `OamClient` échouait dans un navigateur (corrigé)

- **Reproduction** : `new OamClient({ baseUrl })` dans une page, puis n'importe quel appel : `TypeError: Illegal invocation`.
- **Cause** : `client.ts` gardait `globalThis.fetch` dans `this.fetchImpl`, puis appelait `this.fetchImpl(url)`. `fetch` refuse un autre `this` que la fenêtre. Node.js ne vérifie pas : les tests du SDK passaient.
- **Correction** : le SDK lie `fetch` à la page. Notre option `fetch` est retirée de la console.

### Le service

- **Les catégories sont en anglais**, même avec `lang=fr` : « Pharmacy ». Les applications traduisent d'après `slug`, qui est stable.
- **Des arrêts de bus sont classés en pharmacies** : 85 des 315 « pharmacies » de Bamako, comptées par OAM-Places, un autre projet du Showcase. La fiche écrit donc « Ce que la carte connaît. Il peut manquer des lieux », et donne le nom du lieu le plus proche, qui se vérifie.
- **`reverse` peut rendre le lieu lui-même comme repère.** Sous vingt mètres, `OamMaps` donne le nom seul, sans « À 0 m au nord de ».
- **Moto et voiture donnent presque la même durée.** La fiche dit : « Durée calculée sans les embouteillages. »
- **Les SDK sont copiés dans `sdk/`** : l'application a été faite avant leur publication sur Maven Central et dans Swift Package Manager.
