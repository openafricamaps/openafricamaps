# Intégration d'OpenAfricaMaps

OAM-Delivery utilise les SDK officiels, copiés sans modification dans [`vendor/`](../vendor/README.md), comme le ferait un développeur extérieur :

| SDK | Où |
| :--- | :--- |
| `openafricamaps` 1.0.0, pour Flutter | `mobile/` |
| `@openafricamaps/sdk` 1.0.0, pour JavaScript | `api/`, `console/` |

Aucune partie n'appelle OpenAfricaMaps sans passer par eux.

## Qui appelle quoi

| Besoin | Fonction du SDK | Fichier |
| :--- | :--- | :--- |
| Carte de l'application | `OamMap`, `OamCredits` | `mobile/lib/common/widgets/delivery_map.dart` |
| Recherche d'un lieu | `autocomplete`, puis `search` | `mobile/lib/data/repositories/places.dart` |
| Nom d'un point | `reverse` | idem, et `api/src/oam/oam.service.ts` |
| Guidage | `NavigationSession.withLoader` | `mobile/lib/features/courier/guide.dart` |
| Trajet joué | `RouteDrive` | `mobile/lib/data/services/tracker.dart` |
| Carte et recherche de la console | `OamMap` (`sdk/map`), `autocomplete`, `search` | `console/src/components/map/`, `console/src/lib/places.ts` |
| Trajet et durée d'un prix | `directions` | `api/src/oam/oam.service.ts` |
| Livreurs les plus proches, en temps | `matrix` | idem |
| Ordre d'une tournée | `optimize`, avec `before` | idem, et `api/src/couriers/tours.service.ts` |
| Heure d'arrivée | `eta` | idem |
| Itinéraire guidé | `navigation` | idem |
| Zone de livraison d'un commerce | `isochrone` | idem |
| Zone desservie | `geofence` | idem |

## La clé privée reste sur le serveur

L'application et la page de la console n'ont que la clé publique : carte et recherche. Tout ce qui décide d'un montant, d'un ordre ou d'un livreur part de l'API.

Le guidage aussi. `NavigationSession.withLoader` accepte n'importe quelle source d'itinéraires : la nôtre est l'API, qui rend la réponse d'OpenAfricaMaps telle quelle. Le SDK fait le reste : suivre la position, annoncer, voir qu'on s'écarte, redemander un trajet.

```dart
NavigationSession.withLoader(
  (from, _) async {
    final answer = await load(stop.id, from, heading);   // POST /courier/navigation
    final routes = (answer['data'] as Json)['routes'] as List<dynamic>;
    return routes.isEmpty ? null : OamRoute.fromJson(routes.first as Json);
  },
  destination: stop.place.point,
  options: const NavigationOptions(lang: 'fr', arrivalRadiusMeters: 35),
);
```

## Une zone qui suit les rues

Le commerçant dit « vingt minutes de moto ». `isochrone` rend le polygone, gardé dans la base. PostGIS répond ensuite à chaque client, sans nouvel appel. À Bamako, un cercle mentirait : deux kilomètres à vol d'oiseau peuvent cacher un pont et vingt minutes.

## La tournée

```mermaid
flowchart TB
  a["Arrêts : départs et portes"] --> b["optimize, avec before :<br>chaque départ avant sa porte"]
  b -- réponse --> c["method : optimize"]
  b -- panne --> d["Ordre à vol d'oiseau,<br>aucune durée"]
  d --> e["method : distance"]
```

`before` demande un serveur OpenAfricaMaps à jour. Un serveur plus ancien l'ignore sans le dire : l'API vérifie donc l'ordre rendu, l'écrit dans son journal s'il est impossible, et range la tournée à vol d'oiseau.

## La carte de l'application

Un seul fichier touche `OamMap`. Il y ajoute trois choses :

- **Nos cuvettes.** Un repère du SDK est un cercle. Les dessins sont posés au-dessus par le contrôleur `maplibre` que le SDK laisse ouvert « pour ce qui manque ici ». Le cercle, dessous, reçoit toujours la touche.
- **Une moto qui glisse** d'une position à l'autre, douze images par seconde. Rien ne glisse si le téléphone demande moins d'animations.
- **Une description** pour les lecteurs d'écran, avec les mêmes informations en texte à côté.

Sur le web, le SDK charge son moteur depuis un CDN, sauf si on le lui donne. `scripts/web-engine.mjs` le copie dans l'application, et `main.dart` appelle `OamMap.webEngineFolder('maplibre')`. Aucune demande ne sort alors de vos serveurs. Les boutons posés sur la carte sont dans un `PointerInterceptor`, comme le demande le SDK.

## Quand OpenAfricaMaps ne répond pas

| Ce qui manque | Ce que voit la personne |
| :--- | :--- |
| La carte | Le fond reste vide. Les adresses, les étapes et les boutons sont là |
| La recherche | « La carte d'OpenAfricaMaps ne répond pas », et le point sur la carte reste possible |
| Un prix | « Le service de cartes ne répond pas ». Rien n'est estimé |
| `matrix` | Les courses s'affichent sans durée d'approche |
| `optimize` | La tournée est rangée à vol d'oiseau, sans durée, et l'écran l'écrit |
| Le guidage | Le dernier trajet reste à l'écran, avec « Pas de réseau » |

L'API attend six secondes, réessaie une fois, puis répond `503 MAPS_UNAVAILABLE`.

## Le quota

Un serveur OpenAfricaMaps accepte 600 demandes par minute et par clé. L'API garde donc trente minutes les adresses et les zones déjà demandées, et ne recalcule une heure d'arrivée que toutes les 45 secondes.

## Défauts et limites du SDK constatés

Constatés le 26 décembre 2026 avec les versions 1.0.0, contre un serveur local avec les données du Mali. Rien n'a été modifié dans `vendor/`. Les défauts marqués « corrigé » le sont dans les paquets embarqués aujourd'hui, avec un serveur OpenAfricaMaps à jour.

### SDK Flutter

#### 1. La consigne écrite porte une distance figée, et tutoie

- **Reproduction** : `navigation(lang: 'fr')` de `12.6596,-7.9851` à `12.6231,-7.9966`, puis lire `maneuver.instruction` pendant qu'on roule.
- **Effet** : « Dans 300 mètres, tu fais demi-tour » reste à l'écran à quarante mètres du virage. `voiceInstruction` n'a pas de distance, mais tutoie aussi. Aucune option ne change le registre.
- **Contournement** : `turnWords`, dans `guide.dart`, écrit la phrase d'après `type`, `modifier` et `streetName`. Un test et le parcours complet vérifient ces phrases.
- **Proposition** : une phrase sans distance, et une option `formal`.

#### 2. `optimize` ne connaissait pas l'ordre imposé entre deux arrêts (corrigé)

- **Reproduction** : départ en `12.664,-7.984`, commerce en `12.6231,-7.9966`, client en `12.6642,-7.9841`. `waypointOrder` rend `[0, 2, 1]`.
- **Effet** : la tournée passe chez le client avant d'avoir pris son plat. `optimizeFleet` sait lier un départ et une arrivée, mais pour des livraisons connues d'avance et un véhicule vide.
- **Correction** : `before: [[1, 2]]` impose un ordre entre deux arrêts. Avec lui, la même demande rend `[0, 1, 2]`. La recherche de l'ordre sur les durées de `matrix` est retirée.

#### 3. `mapMatching` coupait l'heure à la seconde (corrigé)

- **Reproduction** : une trace de 6 733 m, 90 points au plus. Un point toutes les cinq secondes rend 3 237 m ; les mêmes points toutes les 500 ms, 1 276 m ; tous dans la même seconde, `NO_ROUTE_FOUND`.
- **Effet** : `DateTime` est divisé par 1 000 sans arrondi ni avertissement, et les points dont l'heure se répète sont écartés en silence. C'est le défaut déjà vu dans le SDK JavaScript.
- **Correction** : le service garde un point par seconde. OAM-Delivery ne se sert pas de `mapMatching` : ses prix sont fixés avant le départ.

#### 4. L'autocomplétion ne tient pas compte de la proximité, et ne nomme pas la ville

- **Reproduction** : `autocomplete('aéroport', country: 'ML', near: <Bamako>)` rend Kidal, Bourem, Ansongo, Ménaka et Kéniéba, mais pas Bamako. `autocomplete('Missira', …)` rend cinq « Missira », toutes avec `address.city` vide.
- **Effet** : deux lignes identiques, dont une à 100 km.
- **Contournement** : écarter ce qui est à plus de 40 km, puis passer à `search`, qui a un rayon.
- **Proposition** : trier par distance quand `near` est donné, ajouter `radiusMeters`, et rendre la ville.

#### 5. `navigation` n'accepte pas la direction du véhicule

- **Reproduction** : `navigation` prend un départ sans direction, en Dart comme en JavaScript. Le service ignore aussi un paramètre `bearing` ajouté à la main : la réponse est la même.
- **Effet** : l'itinéraire part du côté de la rue le plus court, et peut demander un demi-tour à une moto qui roule dans l'autre sens. Nous l'avons vu à chaque essai autour de la rue 40.
- **Contournement** : aucun. L'écran affiche le demi-tour, et un nouveau trajet est demandé si le livreur continue tout droit.
- **Proposition** : `bearing` dans le service, `navigation` et `RouteLoader`. OSRM sait déjà le faire (`bearings`).

#### 6. `NavigationSession` oublie le nom de la destination

- **Effet** : la session faite avec un client appelle `navigation` sans `destinationName`. L'annonce d'arrivée ne dit donc jamais chez qui.
- **Contournement** : `withLoader`.
- **Proposition** : `destinationName` dans `NavigationOptions`.

#### 7. `onReady` ne vient qu'une fois

- **Reproduction** : changer `theme` d'un `OamMap` déjà affiché.
- **Effet** : le style est rechargé et les couches du SDK sont redessinées, mais pas celles de l'application, qui n'est pas prévenue.
- **Contournement** : une `key` liée au thème, donc une nouvelle carte.
- **Proposition** : un `onStyleReady` à chaque chargement.

#### 8. La carte ne signale pas un échec

- **Effet** : un style introuvable laisse un fond vide. Il n'y a ni `onError`, ni délai.
- **Proposition** : `onError`, comme dans le SDK JavaScript.

#### 9. Un repère est un cercle

- **Effet** : ni image, ni vue personnalisée, ni nom pour un lecteur d'écran, ni passage au clavier. `position` n'a pas de direction.
- **Contournement** : une couche de symboles ajoutée par `controller.maplibre`. Il faut alors déclarer `maplibre_gl` en dépendance directe, pour ses types.
- **Proposition** : `OamMarker.image` et `positionHeading`.

#### 10. `moveTo` n'a pas de marge, et rien ne dit que la carte s'est arrêtée

- **Effet** : la moto se retrouve sous le panneau du bas. Et pour poser un point sous une épingle fixe, il faut deviner la fin du geste.
- **Contournement** : viser un point plus loin devant (`navigation_screen.dart`), et lire le centre quand la personne valide.
- **Proposition** : `padding` dans `moveTo`, comme dans `fit`, et `onIdle`.

#### 11. Petites choses

- `distanceMeters` existe dans le SDK mais n'est pas exportée : nous avons la nôtre.
- `OamPlacesList` écrit « 1.2 km », avec un point, et les catégories en anglais (« Pharmacy »).
- Le crédit déplié de `OamCredits` est en anglais.
- `matrix` refuse plus de 25 origines (`INVALID_PARAMETER`), ce que la documentation du code ne dit pas.
- `Place` du SDK porte un nom très courant : nous l'importons avec `hide Place`.
- `reverse` sur un lieu connu rend ce lieu comme repère : « À côté de Pharmacie Da » pour Pharmacie Da. Nous gardons alors le quartier.

### SDK JavaScript

Les défauts déjà décrits par OAM-Ride, un autre projet du Showcase, ont été revus ici :

| Défaut | Le SDK Flutter est-il touché ? |
| :--- | :--- |
| `fetch` refusé dans un navigateur (corrigé) | Non : il utilise le paquet `http` |
| `setLines` en `[lat, lng]`, `directions` en `[lng, lat]` (corrigé) | Non : `route.points` rend des `GeoPoint` |
| `geofence` refuse un champ en plus | Non : ses zones et ses points sont typés |
| `mapMatching` et l'heure (corrigé) | Oui, voir le défaut 3 |
| L'autocomplétion et la proximité | Oui, voir le défaut 4 |
| `reverse` rend le lieu lui-même | Oui, c'est le service |
| 25 origines pour `matrix` | Oui, c'est le service |

### Le service

- **Ni tricycle, ni camion** : seuls `driving` et `motorcycle` ont un moteur sur ce serveur. Pour les autres, la réponse porte `meta.modeFallback`, et l'interface écrit « trajet calculé pour une voiture ».
- **Moto et voiture se ressemblent trop** : 245 s à moto contre 234 s en voiture pour le même trajet. Une moto passe pourtant où une voiture attend.
- **Pas de trafic en temps réel** : les durées sont celles d'une route dégagée.
