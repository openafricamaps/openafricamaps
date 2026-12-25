# API

Toutes les adresses commencent par `/v1`, sauf `/health*`, `/metrics`, `/legal` et les polices et icônes de `/static/maps/`. Un changement qui casserait les applications donnera un `/v2`.

La documentation interactive est à `/v1/docs` : ouverte en développement, fermée en production sauf avec `OAM_SWAGGER_ENABLED=true`.

## Les conventions

- **Position dans une adresse** : `latitude,longitude`, par exemple `at=12.6392,-8.0028`. C'est l'ordre de Google Maps.
- **Position dans une réponse** : `{ "latitude": …, "longitude": … }`. Seules les géométries GeoJSON sont en `[longitude, latitude]`, comme leur norme l'impose.
- **Rectangle** (`bbox`) : `ouest,sud,est,nord`.
- **Listes** : 20 résultats par défaut, 100 au plus. `/v1/places` donne un `cursor` à renvoyer pour la page suivante.
- **Paramètre inconnu** dans un corps JSON : refusé.

Chaque réponse JSON a la même forme :

```json
{
  "data": { },
  "meta": { },
  "attribution": [{ "source": "OpenStreetMap", "license": "ODbL-1.0", "url": "https://www.openstreetmap.org/copyright" }],
  "requestId": "req_9f12c0a1"
}
```

`requestId` se retrouve dans les journaux du serveur : donnez-le quand vous signalez un problème. Vous pouvez envoyer le vôtre dans l'en-tête `X-Request-Id` (64 caractères au plus : lettres, chiffres, `.`, `_`, `-`).

## Les adresses

### Sans clé

| Adresse | Rôle |
| :--- | :--- |
| `GET /v1` | Liste des adresses |
| `GET /v1/capabilities` | Fonctions disponibles (`true` ou `false`) et modes de trajet (`modes`) |
| `GET /v1/health` | L'API répond-elle ? |
| `GET /legal` | Page des licences |

### Géographie : droit `geocode`

| Adresse | Paramètres |
| :--- | :--- |
| `GET /v1/countries`, `/v1/countries/{iso2}` | |
| `GET /v1/countries/{iso2}/areas` | `level` (1 à 4), `parent`, `q`, `limit` |
| `GET /v1/areas/{id ou slug}` | |
| `GET /v1/localities` | `country`, `q`, `kind`, `area`, `limit`, `geometry` |

### Adresses et recherche : droits `geocode` et `places`

| Adresse | Paramètres |
| :--- | :--- |
| `GET /v1/geocode` | `q`, `country`, `lang`, `at`, `worldwide`, `limit` |
| `GET /v1/geocode/autocomplete` | Les mêmes ; 3 lettres au minimum |
| `POST /v1/geocode/batch` | `items` : 100 au plus |
| `GET /v1/geocode/reverse` | `at`, `detail=address`, `language` |
| `POST /v1/geocode/reverse/batch` | `points` : 100 au plus |
| `GET /v1/search` (droit `places`) | `q`, `near`, `radius`, `country`, `worldwide`, `limit` |

Détails dans [Recherche et lieux](Recherche-et-lieux.md).

### Lieux : droit `places`

| Adresse | Paramètres |
| :--- | :--- |
| `GET /v1/places` | `country`, `area`, `locality`, `category`, `source`, `q`, `near`, `radius`, `bbox`, `openNow`, `limit`, `cursor` |
| `GET /v1/places/{id}` | |
| `GET /v1/places/categories` | |
| `POST /v1/places/along-route` | `route`, `bufferMeters`, `category`, `q`, `openNow`, `limit` |
| `POST /v1/places/aggregate` | `polygon`, ou `center` et `radiusMeters` ; `categories` |

### Trajets : droit `routing`

| Adresse | Paramètres |
| :--- | :--- |
| `GET /v1/directions` | `from`, `to`, `mode`, `alternatives`, `avoid`, `departure_time` |
| `POST /v1/directions` | `waypoints` : de 2 à 25 points |
| `GET /v1/navigation` | Comme `directions`, sans `alternatives` ; en plus `language`, `destination_name` |
| `GET /v1/eta` | `from`, `to`, `mode`, `avoid`, `depart_at` |
| `GET /v1/matrix` | `origins`, `destinations`, `mode` : 25 points par côté, 300 cases au plus |
| `GET` ou `POST /v1/optimize` | `waypoints` (50 au plus), `mode`, `roundtrip`, `source`, `destination` |
| `GET` ou `POST /v1/map-matching` | `path` : de 2 à 100 points |
| `GET /v1/nearest` | `at`, `mode`, `number` (1 à 10) |
| `GET /v1/isochrone` | `center`, `contours` (1 à 5 durées, de 1 à 60 minutes), `mode` |

Détails dans [Itinéraires](Itineraires.md).

### Cartes : droits `styles`, `tiles` et `offline`

| Adresse | Droit | Paramètres |
| :--- | :--- | :--- |
| `GET /v1/maps/styles`, `/v1/maps/styles/{id}` | `styles` | `lang` |
| `GET /v1/maps/metadata` | `styles` | |
| `GET /v1/maps/static` | `styles` | `center`, `zoom`, `size`, `theme`, `format`, `scale`, `quality`, `markers`, `path` |
| `GET /v1/tiles/basemap/{z}/{x}/{y}.pbf` | `tiles` | |
| `GET /v1/tiles/admin/{z}/{x}/{y}.pbf` | `tiles` | |
| `GET /v1/tiles/basemap.pmtiles` | `tiles` | |
| `GET /v1/offline/packs` | `offline` | |
| `GET /v1/offline/packs/{id}/download`, `/search` | `offline` | |

Détails dans [Cartes et hors ligne](Cartes-et-hors-ligne.md). L'administration (`/v1/admin/*`) est décrite dans [Exploitation](Exploitation.md#ladministration).

## Les clés

Une clé s'envoie dans l'en-tête `Authorization: Bearer <clé>`. La forme `?key=<clé>` n'est acceptée que pour les cartes (`tiles`, `styles`, `offline`), car un navigateur ne peut pas toujours ajouter un en-tête. Ailleurs, elle est refusée : une adresse finit souvent dans des journaux.

| Type | Où l'utiliser | Droits par défaut |
| :--- | :--- | :--- |
| **Secrète** | Sur vos serveurs, jamais dans une application | Tous |
| **Publique** | Dans une page web ou une application | `tiles`, `styles`, `geocode`, `places` ; sites autorisés à préciser |

Une clé publique ne peut donc pas calculer de trajets, sauf si vous lui donnez le droit `routing`. La liste des sites protège dans un navigateur ; ailleurs, l'en-tête `Origin` peut être imité.

Deux façons de créer une clé :

1. **`OAM_API_KEYS`**, dans `.env` : clés secrètes avec tous les droits, séparées par des virgules. Simple, pour vos propres serveurs. L'API les lit au démarrage.
2. **L'administration** : pour toute clé publique ou limitée. On choisit ses droits, ses sites, sa limite par minute, son quota par jour et sa date de fin, sans redémarrer. C'est aussi la seule façon de suivre l'usage. Voir [Exploitation](Exploitation.md#les-clés-daccès).

Sans aucune clé, l'API est ouverte en développement et fermée en production (`503`), sauf avec `OAM_AUTH_MODE=open`.

## Les limites

600 unités par minute et par clé, ou par adresse IP si l'API est ouverte. Une requête coûte :

| Coût | Requêtes |
| ---: | :--- |
| 1 | Toutes les autres |
| 5 | `matrix`, `optimize`, `isochrone`, `places/aggregate`, `maps/static` |
| 25 | `geocode/batch`, `geocode/reverse/batch` |

Les en-têtes `X-RateLimit-Limit`, `X-RateLimit-Remaining` et `X-RateLimit-Reset` disent où vous en êtes. Au-delà : `429`, avec `Retry-After` en secondes. Si Redis est en panne, le compte continue en mémoire.

## Les erreurs

```json
{
  "error": {
    "code": "INVALID_COORDINATES",
    "message": "…",
    "field": "at",
    "docs": "https://…#invalid_coordinates",
    "requestId": "req_9f12c0a1"
  }
}
```

Testez toujours le `code`, qui ne change pas de sens. Le `message` peut être reformulé.

| HTTP | Code | Signification | Que faire |
| ---: | :--- | :--- | :--- |
| 400 | <a id="missing_parameter"></a>`MISSING_PARAMETER` | Un paramètre obligatoire manque | Ajouter `field` |
| 400 | <a id="invalid_parameter"></a>`INVALID_PARAMETER` | Valeur interdite ou mal écrite | Corriger `field` |
| 400 | <a id="invalid_coordinates"></a>`INVALID_COORDINATES` | Position mal écrite ou impossible | Vérifier l'ordre `latitude,longitude` |
| 400 | <a id="invalid_cursor"></a>`INVALID_CURSOR` | Page suivante illisible | Reprendre à la première page |
| 401 | <a id="missing_api_key"></a>`MISSING_API_KEY` | Aucune clé envoyée | Ajouter `Authorization: Bearer` |
| 401 | <a id="invalid_api_key"></a>`INVALID_API_KEY` | Clé inconnue, retirée ou expirée | Vérifier la clé |
| 403 | <a id="forbidden"></a>`FORBIDDEN` | Droit manquant, site non autorisé, ou `?key=` hors des cartes | Changer les droits de la clé |
| 403 | <a id="country_not_enabled"></a>`COUNTRY_NOT_ENABLED` | Pays connu mais pas servi | L'importer ou l'activer |
| 403 | <a id="feature_disabled"></a>`FEATURE_DISABLED` | Fonction éteinte par l'administrateur du service | La cacher, d'après `GET /v1/capabilities` |
| 404 | <a id="resource_not_found"></a>`RESOURCE_NOT_FOUND` | Lieu, style, pays ou pack introuvable | Vérifier l'identifiant |
| 422 | <a id="no_route_found"></a>`NO_ROUTE_FOUND` | Aucun chemin entre ces points | Rapprocher les points d'une route avec `/v1/nearest` |
| 422 | <a id="location_not_covered"></a>`LOCATION_NOT_COVERED` | Point hors des pays importés | Importer le pays |
| 429 | <a id="rate_limit_exceeded"></a>`RATE_LIMIT_EXCEEDED` | Limite dépassée | Attendre `Retry-After` |
| 500 | <a id="internal_error"></a>`INTERNAL_ERROR` | Erreur du serveur. En `503` : aucune clé configurée en production | Lire les journaux avec `requestId` |
| 503 | <a id="routing_engine_unavailable"></a>`ROUTING_ENGINE_UNAVAILABLE` | Moteur de trajets absent ou arrêté | Réessayer, ou `oam routing` |
| 503 | <a id="geocoding_engine_unavailable"></a>`GEOCODING_ENGINE_UNAVAILABLE` | Recherche d'adresses en panne | Réessayer |
| 503 | <a id="tiles_not_ready"></a>`TILES_NOT_READY` | Carte pas encore fabriquée | `oam tiles` |

Les erreurs de l'administration ont une autre forme : `{ statusCode, message, error, path, timestamp }`.
