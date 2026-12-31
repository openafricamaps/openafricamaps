# Clés, erreurs et limites

> Ce qu’il faut savoir avant de mettre une application en ligne.

## Envoyer sa clé

```bash
curl -H "Authorization: Bearer $OAM_KEY" "https://cartes.exemple.org/v1/places/categories"
```

La forme `?key=…` est acceptée seulement pour Maps, car un navigateur ne peut pas toujours ajouter un en-tête à une image. Ailleurs elle est refusée : une adresse finit souvent dans des journaux.

## Choisir le type de clé

| Type | Où | Droits au départ |
| :--- | :--- | :--- |
| **Secrète** | Sur vos serveurs, jamais dans une application | Tous |
| **Publique** | Dans une page web ou une application mobile | `tiles`, `styles`, `geocode`, `places` |

Une clé publique ne calcule donc pas de trajets, sauf si vous lui donnez le droit `routing`. Dans l’[administration](/docs/admin), vous choisissez aussi les sites autorisés, la limite par minute, le quota par jour et la date de fin.

Une clé mise dans une application mobile peut être lue par n’importe qui. Donnez-lui seulement les droits utiles, et une limite.

| Droit | Ce qu’il ouvre |
| :--- | :--- |
| `styles`, `tiles` | [Map Tiles](/docs/map-tiles), [Static Maps](/docs/static-maps) |
| `offline` | [Offline Maps](/docs/offline-maps) |
| `routing` | Toute la famille Routes |
| `places` | [Places](/docs/places) |
| `geocode` | [Geocoding](/docs/geocoding), [Address Validation](/docs/address-validation), l’autocomplétion et toute la famille Regions |

## Rester dans les limites

Chaque clé a 600 unités par minute, sauf autre choix de l’administrateur.

| Coût | Demandes |
| ---: | :--- |
| 1 | Toutes les autres |
| 5 | Matrice, tournée d’un livreur, isochrone, image de carte, comptage de lieux, vérification d’adresse, zones |
| 25 | Tournées de plusieurs livreurs, adresses et positions en lot |

Les en-têtes `X-RateLimit-Limit`, `X-RateLimit-Remaining` et `X-RateLimit-Reset` disent où vous en êtes. Au-delà, la réponse est `429`, avec le nombre de secondes à attendre dans `Retry-After`. Les SDK attendent et recommencent deux fois.

## Lire une erreur

```json
{
  "error": {
    "code": "INVALID_COORDINATES",
    "message": "…",
    "field": "at",
    "requestId": "req_9f12c0a1"
  }
}
```

Testez le `code`, qui ne change pas de sens. Le `message` peut être reformulé.

```ts
import { OamApiError } from '@openafricamaps/sdk';

try {
  await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98] });
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.field, error.requestId);
}
```

```dart
try {
  await oam.directions(from: start, to: end);
} on OamApiException catch (error) {
  print('${error.code} ${error.field} ${error.requestId}');
}
```

| HTTP | Code | Ce qui se passe | Que faire |
| ---: | :--- | :--- | :--- |
| 400 | `MISSING_PARAMETER` | Un paramètre obligatoire manque | Ajouter `field` |
| 400 | `INVALID_PARAMETER` | Valeur interdite ou mal écrite | Corriger `field` |
| 400 | `INVALID_COORDINATES` | Position impossible | Vérifier l’ordre latitude, longitude |
| 400 | `INVALID_CURSOR` | Page suivante illisible | Reprendre à la première page |
| 401 | `MISSING_API_KEY` | Pas de clé | Ajouter l’en-tête `Authorization` |
| 401 | `INVALID_API_KEY` | Clé inconnue, retirée ou expirée | Vérifier la clé |
| 403 | `FORBIDDEN` | Droit manquant, ou site non autorisé | Changer les droits de la clé |
| 403 | `COUNTRY_NOT_ENABLED` | Pays connu, mais pas installé | L’installer |
| 403 | `FEATURE_DISABLED` | Fonction éteinte par l’administrateur | La cacher, d’après `/v1/capabilities` |
| 404 | `RESOURCE_NOT_FOUND` | Lieu, style, pays ou zone introuvable | Vérifier l’identifiant |
| 422 | `NO_ROUTE_FOUND` | Aucun chemin entre ces points | Rapprocher les points avec [Roads](/docs/roads#nearest) |
| 422 | `LOCATION_NOT_COVERED` | Point hors des pays installés | Installer le pays |
| 429 | `RATE_LIMIT_EXCEEDED` | Limite dépassée | Attendre `Retry-After` |
| 500 | `INTERNAL_ERROR` | Erreur du serveur | Donner `requestId` à l’administrateur |
| 503 | `ROUTING_ENGINE_UNAVAILABLE` | Calcul des trajets arrêté | Réessayer plus tard |
| 503 | `GEOCODING_ENGINE_UNAVAILABLE` | Recherche d’adresses arrêtée | Réessayer plus tard |
| 503 | `TILES_NOT_READY` | Carte pas encore préparée | Attendre la fin de l’installation |

## Lire une longue liste

Une liste donne 20 résultats par défaut et 100 au plus. Pour les lieux, renvoyez `meta.nextCursor` dans `cursor` tant qu’il existe.

```ts
let cursor: string | undefined;
do {
  const page = await oam.places({ country: 'ml', category: 'pharmacie', cursor });
  page.data.forEach((place) => console.log(place.name));
  cursor = page.meta.nextCursor ?? undefined;
} while (cursor);
```

## Citer les sources

Les données viennent d’OpenStreetMap et d’autres sources libres. Leurs licences demandent de les citer. `OamMap` le fait seul dans tous les SDK : « © OpenStreetMap » pendant cinq secondes ou jusqu’au premier geste, puis une icône qui ouvre la page des mentions de votre serveur. Avec votre propre MapLibre, `createOamAttributionControl` fait pareil. Sur une image de carte, le crédit est déjà écrit. Le reste est dans `attribution`, dans chaque réponse.

## Ce qui ne changera pas

Toutes les adresses commencent par `/v1`. Un changement qui casserait votre application donnerait un `/v2`. Les anciennes adresses, sans famille (`/v1/directions`, `/v1/geocode`…), répondent toujours : l’en-tête `Link` de leur réponse indique la nouvelle.
