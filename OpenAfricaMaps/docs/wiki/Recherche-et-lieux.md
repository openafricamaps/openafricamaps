# Recherche et lieux

## Quelle adresse utiliser ?

| Besoin | Adresse |
| :--- | :--- |
| Une barre de recherche | `/v1/places/search` : lieux **et** adresses, dans deux listes |
| Compléter pendant la frappe | `/v1/places/autocomplete` |
| Trouver la position d'un quartier, d'une rue ou d'un Plus Code | `/v1/places/geocode` |
| Vérifier une adresse écrite par un client | `/v1/places/address-validation` |
| Changer une position en Plus Code, ou l'inverse | `/v1/places/plus-codes` |
| Savoir où se trouve un point GPS | `/v1/places/geocode/reverse` |
| Lister des lieux avec des filtres | `/v1/places` |

## Chercher

```bash
curl -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3000/v1/places/search?q=pharmacie%20hamdallaye&near=12.6392,-8.0028"
```

La recherche **ignore les accents et les majuscules**, accepte les fautes de frappe et les mots collés (`kalabancoura` trouve « Kalaban Coura »). Elle comprend les types de lieux en français, anglais, portugais, swahili et arabe : `pharmacie`, `pharmacy`, `farmacia`, `duka`, `صيدلية`.

L'ordre de recherche dépend du texte saisi :

1. un **Plus Code** est décodé tout de suite ;
2. un **type de lieu** (« pharmacie hamdallaye ») cherche les lieux de ce type dont le nom, le quartier ou la zone contient les autres mots, jusqu'à 50 km de `near` si vous ne donnez pas de `radius` ;
3. un **nom d'endroit** (« badalabougou ») cherche d'abord les quartiers, villes et régions, puis les rues et les lieux.

**Donnez la position de la personne** avec `at` (ou `near` pour `/v1/places/search`). Beaucoup d'endroits portent le même nom : le Mali compte 20 « Hamdallaye » et 38 « Madina ». À nom égal, le plus proche passe alors en premier, et une ville passe avant la région du même nom. Sans position, le plus grand passe en premier : un pays ou une grande ville, une région, une petite ville, puis un village ou un quartier.

Les résultats sont ensuite classés selon la ressemblance du nom, l'importance de la route et la distance. Les doublons à moins de 300 m sont réunis. L'autocomplétion renvoie `matchedSubstrings`, pour mettre en gras les lettres trouvées.

Avec `/v1/places/search`, une panne du moteur d'adresses ne vide jamais la liste des lieux.

## Où suis-je ?

```bash
curl -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3000/v1/places/geocode/reverse?at=12.6392,-8.0028&detail=address&language=fr"
```

La réponse contient :

| Champ | Contenu |
| :--- | :--- |
| `country`, `breadcrumb` | Pays, région, cercle, commune |
| `locality` | Quartier ou village |
| `landmark` | Meilleur repère à moins de 500 m, avec distance et direction |
| `humanAddress` | Adresse comme on la dirait : « À 220 m au sud-ouest de Cscom de Médine, Medine, Segou » |
| `plusCode` | `global` : code complet, à afficher. `local` : code raccourci par rapport au quartier, parfois réduit à `+22`, donc inutilisable seul |
| `resolution` | Façon dont l'endroit a été trouvé |

**Le repère est le plus connu, pas le plus proche** : un hôpital à 60 m passe devant une boutique à 30 m. À moins de 15 m, aucune direction n'est donnée, car l'erreur du GPS est plus grande que la distance.

`resolution` vaut `POLYGON` (le point est dans un vrai contour), `VORONOI` (dans une [zone de quartier calculée](Donnees.md#les-zones-de-quartier)) ou `NEAREST` (quartier le plus proche, à 5 km au plus).

`detail=address` ajoute la rue et le numéro s'ils existent, sans remplacer le quartier. `language` accepte `fr`, `en`, `ar`, `pt` et `sw`.

## Vérifier une adresse

`/v1/places/address-validation` lit une adresse morceau par morceau. Les morceaux sont séparés par des virgules, dans n'importe quel ordre.

```bash
curl -G -H "Authorization: Bearer $API_KEY" "http://localhost:3000/v1/places/address-validation" \
  --data-urlencode "address=Rue 14, Badalabugu, Bamako" -d country=ml
```

- `verdict` : `CONFIRMED` (tout est trouvé), `TO_CONFIRM` (montrer `suggestedAddress` et demander) ou `NOT_FOUND`.
- `parts` donne l'état de chaque morceau : `CONFIRMED`, `CORRECTED` (écrit autrement), `AMBIGUOUS` (plusieurs endroits du même nom), `NOT_FOUND`, `NOT_CHECKED`.
- Les repères sont compris : « derrière la grande mosquée ».
- Un numéro de porte est gardé, mais jamais confirmé : les cartes libres n'en ont presque pas ici.

Pour une adresse en plusieurs morceaux, elle est plus sûre que `/v1/places/geocode`, qui cherche un seul nom.

## Les Plus Codes

Un Plus Code est une adresse courte calculée à partir de la position, partout sur Terre et sans registre : `7C4HJXQ9+22` à Bamako. Le code court, `JXQ9+22`, suffit si l'on connaît la ville ; `at` donne alors l'endroit de référence. Le calcul est fait dans le projet, sans service extérieur.

`/v1/places/plus-codes?at=…` donne le code d'une position, avec sa forme courte si vous ajoutez `near`. `?code=…` fait l'inverse. `length=11` désigne un carré de 3 m au lieu de 14.

## Lister des lieux

`/v1/places` combine tous les filtres :

```bash
# Pharmacies ouvertes maintenant, à moins de 2 km
curl -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3000/v1/places?category=pharmacie&near=12.6392,-8.0028&radius=2000&openNow=true"
```

- `area` comprend les zones qu'elle contient : une région donne aussi les lieux de ses communes.
- `radius` demande `near` : 5 km par défaut, 50 km au plus.
- `source=custom` garde seulement [vos propres lieux](Donnees.md#ajouter-vos-propres-lieux) ; `osm` et `overture` existent aussi.
- Tri : par distance avec `near`, sinon par ressemblance du nom avec `q`.

Les [18 catégories](Donnees.md#les-lieux) sont données par `/v1/places/categories`.

### Le long d'un trajet

`POST /v1/places/along-route` trouve les lieux proches d'un itinéraire, par exemple les stations-service à moins de 400 m :

```json
{
  "route": { "type": "LineString", "coordinates": [[-8.0028, 12.6392], [-7.9850, 12.6480]] },
  "bufferMeters": 400,
  "category": "station-service"
}
```

Le trajet a 1 000 points et 15 000 km au plus. La largeur va de 25 à 5 000 m, 300 m par défaut.

### Compter

`POST /v1/places/aggregate` compte les lieux par catégorie dans un cercle (50 km au plus) ou un polygone (1 000 points au plus), sans les lister. C'est utile pour comparer des quartiers.

## Les horaires

`openingHours` reprend le texte d'OpenStreetMap (`Mo-Fr 08:00-18:00`). `isOpenNow` est calculé à l'heure du pays et comprend les pauses, les nuits (`18:00-02:00`) et les jours fermés. Il vaut `null` quand on ne sait pas : horaire absent, jours fériés, lever du soleil. **`null` ne veut pas dire fermé.**

## Le cache

Les réponses sont gardées dans Redis : adresses 24 h, pays 1 h, catégories 2 min, listes de lieux 1 min. Un import ou l'ajout de vos lieux vide le cache concerné. Si Redis est arrêté à ce moment-là, d'anciennes réponses peuvent rester jusqu'à la fin de ces durées : voir [comment le vider](Exploitation.md#vider-le-cache).
