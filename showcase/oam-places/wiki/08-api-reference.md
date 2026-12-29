# 8. API

Ces routes servent les pages du guide. Elles sont en lecture, sans compte, et limitées à 120 demandes par minute et par adresse IP. Elles peuvent changer d'une version à l'autre : ce n'est pas une API publique.

Les écritures passent par les [actions du serveur](#actions-du-serveur).

## Formes communes

Une position s'écrit `latitude,longitude`. Une zone s'écrit `ouest,sud,est,nord`.

| Code | Corps | Sens |
| --- | --- | --- |
| 400 | `{ "error": "bad_request" }` | Paramètre absent ou mal écrit |
| 429 | `{ "error": "too_many_requests" }` | Limite atteinte, avec `Retry-After` |
| 503 | `{ "error": "map_service_unavailable" }` | OpenAfricaMaps ne répond pas |
| 500 | `{ "error": "internal" }` | Erreur du guide |

## `GET /api/places`

Lieux d'une zone, du plus proche au plus loin, 40 par page.

| Paramètre | | Sens |
| --- | --- | --- |
| `bounds` | obligatoire | Zone |
| `near` | | Départ des distances. Le milieu de la zone par défaut |
| `section` | | Rubrique, comme `pharmacies` ou `sante` |
| `locality` | | Identifiant d'un quartier |
| `q` | | Texte cherché |
| `open` | | `1` : ouverts maintenant |
| `cursor` | | Suite de la page précédente |

```bash
curl "http://localhost:4100/api/places?bounds=-8.02,12.62,-7.98,12.66&section=pharmacies"
```

```json
{
  "places": [
    {
      "id": "n4413934290",
      "source": "oam",
      "corrected": false,
      "isDemo": false,
      "name": "pharmacie de la nation",
      "category": "pharmacie",
      "position": { "latitude": 12.6394998, "longitude": -8.0020869 },
      "locality": { "id": "cb88e7c5-…", "name": "Bolibana" },
      "openingHours": "Mo-Su 08:00-24:00",
      "isOpenNow": true,
      "distanceMeters": 84
    }
  ],
  "nextCursor": "eyJmcm9tIjo…",
  "sources": { "local": "ok", "oam": "ok" },
  "total": 54
}
```

L'exemple est abrégé. Si OpenAfricaMaps est en panne, la réponse reste 200 avec les lieux du guide et `"oam": "unavailable"`. `total` est une estimation, nulle dès qu'un filtre de texte, de quartier ou d'horaires est posé.

## `GET /api/suggest`

Suggestions pendant la frappe : `q`, et `near` si besoin. Rend `items` (rubriques, lieux, quartiers, rues) et `complete`, faux quand le service n'a pas répondu.

## `GET /api/address`

Adresse parlée d'un point : `at`. Rend `{ "address": … }`, nul hors des pays couverts.

```json
{
  "address": {
    "human": "À côté de BNDA, Bolibana, Bamako",
    "street": "Avenue Mamadou Konaté",
    "locality": { "id": "cb88e7c5-…", "name": "Bolibana" },
    "area": "Bamako",
    "plusCode": { "global": "7C4HJXQW+MV", "local": "JXQW+MV" },
    "country": "ML"
  }
}
```

## `GET /api/route`

Itinéraire : `from`, `to`, et `mode` (`motorcycle` par défaut, ou `driving`). Rend `{ "route": … }` avec la distance en mètres, la durée en secondes et la géométrie en GeoJSON. Nul s'il n'y a pas de route.

## `GET /api/look-alikes`

Lieux proches qui ressemblent à celui que l'on ajoute : `at`, `name`, `category`. Rend cinq lieux au plus, à moins de 150 m.

## `GET /api/city-map`

L'image de la ville pour l'accueil, en WebP. `theme` vaut `light` ou `dark`. Réponse vide avec le code 503 quand OpenAfricaMaps ne répond pas et que l'image n'est pas encore en mémoire. Le cadrage ne se choisit pas : l'adresse ne permet pas de faire dessiner autre chose.

## `GET /api/health`

`{ "status": "ok" }` si la base répond, sinon 503. Cette route ne regarde pas OpenAfricaMaps : le guide fonctionne sans lui.

## `/api/auth/*`

Routes de Better Auth. Voir [Comptes et rôles](10-authentication.md).

## Actions du serveur

| Action | Droit |
| --- | --- |
| `sendNewPlace`, `sendEdit`, `sendReport`, `withdrawContribution` | `contribute` |
| `acceptContribution`, `rejectContribution` | `moderate` |
| `changePlaceStatus`, `forgetCorrection` | `managePlaces` |
| `changeUserRole`, `changeUserSuspension` | `manageUsers` |

Chacune valide son entrée avec Zod, vérifie le droit, et rend soit `{ ok: true, value }`, soit `{ ok: false, message, fields }`. Le message est écrit pour la personne, et `fields` dit quel champ corriger.
