# 6. Intégration d'OpenAfricaMaps

Tout passe par `@openafricamaps/sdk` 1.0.0. Le projet ne fait aucun appel HTTP direct au service.

## Deux portes

| Porte | Fichier | Usage |
| --- | --- | --- |
| `OamClient` | `src/server/oam.ts` | Données, depuis le serveur, avec la clé privée |
| `OamMap` | `src/components/map/map-view.tsx` | Carte, dans le navigateur, avec la clé publique |

## Les méthodes utilisées

| Méthode | Où | Pour |
| --- | --- | --- |
| `places` | `oam-source.ts` | Listes, voisins, doublons, index du guide |
| `place` | `oam-source.ts` | Fiche |
| `aggregatePlaces` | `oam-source.ts` | Nombre de lieux dans la zone affichée |
| `autocomplete` | `geo.ts` | Suggestions |
| `reverse` | `geo.ts` | Adresse et Plus Code d'un point |
| `directions` | `geo.ts` | Itinéraire |
| `capabilities` | `geo.ts` | Modes de transport disponibles |
| `GET /v1/maps/static` | `city-map.ts` | Dessin de la ville, pour l'accueil |

De `OamMap`, le guide utilise `setMarkers`, `setLines`, `setPosition`, `setTheme`, `moveTo`, `fit`, `zoomBy`, `visibleBounds`, et les crédits, toujours visibles.

## Un appel

```ts
const { data } = await askOam((oam) => oam.reverse(position, { detail: 'address', lang: 'fr' }));
```

`askOam` range les échecs en deux familles :

- un refus (400, 401, 404…) reste une `OamApiError` ;
- une panne (réseau, délai, 429, 5xx) devient `SourceUnavailable`. Le service n'est plus appelé pendant 4 secondes, et la page montre l'état de panne.

Le délai est de 6 secondes, avec une seule reprise : le SDK attend plus longtemps par défaut, ce qui bloquerait une page.

## Traduire et ranger

Le service nomme ses catégories en anglais. `src/domain/categories.ts` les traduit d'après leur `slug`, et les range en rubriques. Un `slug` inconnu s'affiche « Lieu ».

## Envoyer les contributions

L'API Places est en lecture seule pour une application : le SDK n'a aucune méthode d'écriture. Le guide n'envoie donc rien, et ne prétend pas le faire. Les contributions acceptées restent dans sa base, où `localSource` les lit.

Le jour où l'écriture existe, il suffit d'écrire un `PlacePublisher` et de le nommer dans `publisher()`, dans `src/sources/publisher.ts`. Il est appelé après chaque acceptation.

```mermaid
flowchart LR
  A[Contribution acceptée] --> B[(place)]
  B --> C{publisher}
  C -->|aujourd'hui| D["keepLocal : sent = false"]
  C -.->|demain| E[API Places]
```

## Ajouter une source

Écrivez un objet qui répond à `PlaceSource` (`src/sources/place-source.ts`), avec des listes triées par distance, puis ajoutez-le à `createDirectory` dans `directory.ts`. Quand la source ne répond pas, elle lance `SourceUnavailable`.

## Défauts et limites du SDK constatés

Relevés le 26 décembre 2026, avec le SDK 1.0.0 et un serveur local chargé des données du Mali. Le défaut marqué « corrigé » l'est dans le paquet embarqué aujourd'hui. Les reproductions supposent :

```ts
const oam = new OamClient({ baseUrl: 'http://localhost:3005/v1' });
const near = { latitude: 12.6392, longitude: -8.0028 };
```

### 1. `setLines` lisait les paires à l'envers du GeoJSON (corrigé)

**Reproduction.**

```ts
const { data } = await oam.directions({ from, to, mode: 'motorcycle' });
map.setLines([{ id: 'route', points: data.routes[0].geometry.coordinates }]);
```

**Effet.** Aucune erreur, aucun avertissement de TypeScript, et aucune ligne à l'écran. `points` acceptait ce tableau de paires, qu'il lit `[latitude, longitude]`, alors que `directions()` rend du GeoJSON, `[longitude, latitude]`. Le trajet de Bamako était dessiné au large de l'Angola, à 12,6° est et 8° sud.

**Correction.** TypeScript refuse maintenant les paires rendues par `directions()`, et la carte prévient dans la console. La forme normale est la géométrie entière, `points: data.routes[0].geometry` : c'est celle de `MapView`, et un parcours vérifie que la ligne se voit.

### 2. Des arrêts de bus rangés parmi les pharmacies

**Reproduction.** `oam.places({ country: 'ml', near, radiusMeters: 15000, category: 'pharmacie' })`, toutes pages lues : 85 résultats sur 315 portent `highway=bus_stop` ou `public_transport`. « Arrêt Pharmacie Da » est classé d'après son nom.

**Effet.** 27 % des pharmacies annoncées sont des arrêts. La proportion est de 32 % pour les stations-service, 28 % pour les banques, 15 % pour la santé, et 53 lieux de sport sur 56. Les totaux de `aggregatePlaces` les comptent aussi.

**Contournement.** `toPlace` leur donne une catégorie propre, « Arrêt de transport » : ils ne paraissent plus dans les rubriques, et gardent leur vraie nature dans « Tout ». Les totaux de la zone affichée sont écrits « environ ». L'index du guide, lui, compte après ce tri.

**Proposition.** Une catégorie pour les transports, prioritaire sur le nom.

### 3. `openNow` filtre page par page

**Reproduction.** `oam.places({ country: 'ml', near, radiusMeters: 15000, openNow: true, limit: 100 })` rend 5 lieux et un `nextCursor`.

**Effet.** Une page presque vide n'est pas la fin de la liste. Une application qui s'arrête là annonce 5 lieux ouverts à Bamako.

**Contournement.** `directory.ts` lit jusqu'à six pages pour réunir douze lieux.

**Proposition.** Filtrer avant de couper en pages, ou documenter le comportement.

### 4. Presque aucun horaire

**Reproduction.** Sur 8 495 lieux dans un rayon de 15 km, 264 ont `openingHours`, soit 3 %.

**Effet.** « Ouvert maintenant » écarte 97 % des lieux, dont beaucoup sont ouverts. C'est une limite des données, que le SDK dit bien : `isOpenNow` vaut `null`.

**Contournement.** Le guide écrit « horaires inconnus », propose de les voir aussi, et invite à les compléter.

### 5. Quatre « Badala » que rien ne distingue

**Reproduction.** `oam.autocomplete({ q: 'Badala', country: 'ml', near, limit: 10 })` rend quatre localités nommées « Badala » et quatre « Badalabougou », toutes avec `displayName: null`.

**Effet.** Impossible de savoir laquelle est à Bamako.

**Contournement.** `suggest` garde les localités proches de la ville et écrit « Quartier de Bamako ».

**Proposition.** Remplir `displayName` avec la région, et accepter un rayon.

### 6. Un identifiant, deux écritures

**Reproduction.** `autocomplete` rend `place:n4413934290` et `placeId: null`. `places` rend `n4413934290`. `oam.place('place:n4413934290')` répond « No place with id ».

**Effet.** Une suggestion n'ouvre pas sa fiche.

**Contournement.** `suggest` retire le préfixe `place:`.

**Proposition.** Remplir `placeId`, ou accepter les deux écritures dans `place()`.

### 7. Ni survol, ni fin de déplacement sur `OamMap`

**Reproduction.** `OamMap` prévient au clic sur un repère, et envoie `usermove` au début d'un déplacement.

**Effet.** Sans la fin du déplacement, on ne peut pas proposer « Chercher dans cette zone ». Sans le survol, la carte ne peut pas éclairer la ligne de la liste.

**Contournement.** `MapView` écoute `moveend` et la couche `oam-sdk-markers` sur `map.maplibre`. Le nom de cette couche n'est pas documenté : une mise à jour du SDK peut le changer.

**Proposition.** Des évènements `moveend` et `markerhover`.

### 8. Repères hors de portée du clavier

**Reproduction.** Les repères sont dessinés dans le canevas.

**Effet.** Ni le clavier ni un lecteur d'écran ne les atteignent.

**Contournement.** La liste contient chaque lieu de la carte, dans le même ordre et avec le même numéro. Pour placer un point, on déplace la carte aux flèches puis on appuie sur « Placer au centre ».

### 9. Pas de total avec un filtre

**Reproduction.** `meta` de `places()` contient `count`, `limit` et `nextCursor` : `count` est la taille de la page. `aggregatePlaces` donne un total, sans filtre de texte, de quartier ni d'horaires.

**Contournement.** Le guide n'écrit un total que sans ces filtres, et sinon « 36 affichés ».

### 10. `reverse` désigne le lieu lui-même

**Reproduction.** `oam.reverse(position de la pharmacie de la nation)` rend « À côté de pharmacie de la nation ».

**Effet.** Sur la fiche de cette pharmacie, le repère n'apprend rien.

**Contournement.** `surroundings` calcule le repère d'après le lieu voisin le plus proche, avec sa direction.

**Proposition.** Une option pour écarter un lieu.

### 11. Détails

- Dans `client.d.ts`, le commentaire de `search()` est placé au-dessus de `validateAddress()`.
- Le style de carte demande une image `townhall` absente de ses icônes : un avertissement paraît dans la console.
