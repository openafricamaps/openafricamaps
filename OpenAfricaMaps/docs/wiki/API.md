# API

Toutes les adresses commencent par `/v1`, sauf `/health*`, `/metrics`, `/legal` et les polices et icônes de `/static/maps/`. Un changement qui casserait les applications donnera un `/v2`.

> Le site du projet a une documentation complète pour les développeurs, à `/docs` : chaque service avec ses paramètres, des exemples pour les six SDK et curl, et de vraies réponses. Cette page-ci sert à celui qui installe et fait évoluer le service.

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
| `GET /v1` | Les quatre familles, leurs services et leurs adresses |
| `GET /v1/capabilities` | Fonctions disponibles (`true` ou `false`), modes de trajet (`modes`) et taille permise d'une demande (`limits`) |
| `GET /v1/health` | L'API répond-elle ? |
| `GET /legal` | Page des licences |

Les autres adresses sont rangées en quatre familles, comme chez Google : **Maps** (montrer la carte), **Routes** (aller d'un endroit à un autre), **Places** (trouver un lieu ou une adresse), **Regions** (connaître le territoire). Le nom complet d'un service est par exemple « OpenAfricaMaps Places API ».

### Maps

| Service | Adresse | Droit | Paramètres |
| :--- | :--- | :--- | :--- |
| Map Tiles API | `GET /v1/maps/styles`, `/v1/maps/styles/{id}` | `styles` | `lang` |
| | `GET /v1/maps/metadata` | `styles` | |
| | `GET /v1/maps/tiles/basemap/{z}/{x}/{y}.pbf` | `tiles` | |
| | `GET /v1/maps/tiles/admin/{z}/{x}/{y}.pbf` | `tiles` | |
| | `GET /v1/maps/tiles/basemap.pmtiles` | `tiles` | |
| Static Maps API | `GET /v1/maps/static` | `styles` | `center`, `zoom`, `size`, `theme`, `format`, `scale`, `quality`, `markers`, `path` |
| Offline Maps API | `GET /v1/maps/offline/packs` | `offline` | |
| | `GET /v1/maps/offline/packs/{id}/download`, `/search` | `offline` | |

Détails dans [Cartes et hors ligne](Cartes-et-hors-ligne.md).

### Routes : droit `routing`

| Service | Adresse | Paramètres |
| :--- | :--- | :--- |
| Directions API | `GET /v1/routes/directions` | `from`, `to`, `mode`, `alternatives`, `avoid`, `departure_time` |
| | `POST /v1/routes/directions` | `waypoints` : de 2 à 25 points |
| | `GET /v1/routes/eta` | `from`, `to`, `mode`, `avoid`, `depart_at` |
| Navigation API | `GET /v1/routes/navigation` | Comme `directions`, sans `alternatives` ; en plus `language`, `destination_name` |
| Distance Matrix API | `GET /v1/routes/matrix` | `origins`, `destinations`, `mode`, `departure_time` : 25 points par côté, 300 cases au plus |
| Route Optimization API | `GET` ou `POST /v1/routes/optimize` | `waypoints` (50 au plus), `mode`, `roundtrip`, `source`, `destination`, `before` (arrêts à faire avant d'autres), `departure_time` |
| | `POST /v1/routes/optimize/fleet` | `vehicles` (20 au plus), `stops` (80 au plus), `mode`, `departureTime`, `balance`, `geometry` |
| Isochrone API | `GET /v1/routes/isochrone` | `center`, `contours` (1 à 5 durées, de 1 à 60 minutes), `mode`, `departure_time` |
| Roads API | `GET` ou `POST /v1/routes/map-matching` | `path` : de 2 à 100 points |
| | `GET /v1/routes/nearest` | `at`, `mode`, `number` (1 à 10) |

Détails dans [Itinéraires](Itineraires.md).

### Places

| Service | Adresse | Droit | Paramètres |
| :--- | :--- | :--- | :--- |
| Places API | `GET /v1/places` | `places` | `country`, `area`, `locality`, `category`, `source`, `q`, `near`, `radius`, `bbox`, `openNow`, `limit`, `cursor` |
| | `GET /v1/places/search` | `places` | `q`, `near`, `radius`, `country`, `worldwide`, `limit` |
| | `GET /v1/places/autocomplete` | `geocode` | `q` (3 lettres au minimum), `country`, `lang`, `at`, `worldwide`, `limit` |
| | `GET /v1/places/{id}`, `/v1/places/categories` | `places` | |
| | `POST /v1/places/along-route` | `places` | `route`, `bufferMeters`, `category`, `q`, `openNow`, `limit` |
| | `POST /v1/places/aggregate` | `places` | `polygon`, ou `center` et `radiusMeters` ; `categories` |
| Geocoding API | `GET /v1/places/geocode` | `geocode` | `q`, `country`, `lang`, `at`, `worldwide`, `limit` |
| | `GET /v1/places/geocode/reverse` | `geocode` | `at`, `detail=address`, `language` |
| | `POST /v1/places/geocode/batch` | `geocode` | `items` : 100 au plus |
| | `POST /v1/places/geocode/reverse/batch` | `geocode` | `points` : 100 au plus |
| | `GET /v1/places/plus-codes` | `geocode` | `at`, ou `code` ; `near`, `length` |
| Address Validation API | `GET /v1/places/address-validation` | `geocode` | `address`, `country`, `near` |

Détails dans [Recherche et lieux](Recherche-et-lieux.md).

### Regions : droit `geocode`

| Service | Adresse | Paramètres |
| :--- | :--- | :--- |
| Boundaries API | `GET /v1/regions/countries`, `/v1/regions/countries/{iso2}` | |
| | `GET /v1/regions/countries/{iso2}/areas` | `level` (1 à 4), `parent`, `q`, `limit` |
| | `GET /v1/regions/areas/{id ou slug}` | |
| | `GET /v1/regions/localities` | `country`, `q` (nom exact d'abord), `kind`, `area`, `limit`, `geometry` |
| | `GET /v1/regions/localities/{id}` | `geometry` ; `boundary` vaut `null` sans contour connu |
| Geofencing API | `POST /v1/regions/geofence` | `points` (100 au plus), `zones` (50 au plus) |
| Time Zone API | `GET /v1/regions/timezone` | `at`, `time`, `language` |

Détails dans [Données](Donnees.md#zones-et-heure-locale).

### Les anciennes adresses

Avant les familles, les adresses étaient à plat : `/v1/directions`, `/v1/geocode`, `/v1/countries`, `/v1/tiles`… Elles **répondent toujours**, de la même façon. Leur réponse contient l'en-tête `Link` avec `rel="successor-version"`, qui donne la nouvelle adresse. La liste est dans `src/public-api/api-catalog.ts`, seul endroit où les noms et les adresses sont écrits.

L'administration (`/admin` et `/v1/admin/*`) est décrite dans [Exploitation](Exploitation.md#ladministration).

## Les clés

Une clé s'envoie dans l'en-tête `Authorization: Bearer <clé>`. La forme `?key=<clé>` n'est acceptée que pour les cartes (`tiles`, `styles`, `offline`), car un navigateur ne peut pas toujours ajouter un en-tête. Ailleurs, elle est refusée : une adresse finit souvent dans des journaux.

Pour la même raison, un style de carte demandé avec une clé **secrète** dans l'en-tête ne contient pas cette clé : les tuiles se demandent alors avec le même en-tête (`transformRequest` dans MapLibre). Une clé publique, ou une clé envoyée avec `?key=`, est écrite dans les adresses des tuiles.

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
| 5 | `matrix`, `optimize`, `isochrone`, `places/aggregate`, `places/along-route`, `places/address-validation`, `regions/geofence`, `maps/static` |
| 25 | `optimize/fleet`, `geocode/batch`, `geocode/reverse/batch` |

Les en-têtes `X-RateLimit-Limit`, `X-RateLimit-Remaining` et `X-RateLimit-Reset` disent où vous en êtes. Au-delà : `429`, avec `Retry-After` en secondes. Si Redis est en panne, le compte continue en mémoire.

Une erreur n'est jamais gardée en cache (`Cache-Control: no-store`). Une tuile, une image de carte ou un pack hors ligne obtenu avec une clé n'est gardé que par le navigateur (`private`) ; sans clé, un CDN peut le garder aussi (`public`).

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
| 422 | <a id="no_route_found"></a>`NO_ROUTE_FOUND` | Aucun chemin entre ces points, ou un point à plus de 50 km de toute route connue | Rapprocher les points d'une route avec `/v1/routes/nearest` |
| 422 | <a id="location_not_covered"></a>`LOCATION_NOT_COVERED` | Point hors des pays importés | Importer le pays |
| 429 | <a id="rate_limit_exceeded"></a>`RATE_LIMIT_EXCEEDED` | Limite dépassée | Attendre `Retry-After` |
| 500 | <a id="internal_error"></a>`INTERNAL_ERROR` | Erreur du serveur. En `503` : aucune clé configurée en production | Lire les journaux avec `requestId` |
| 503 | <a id="routing_engine_unavailable"></a>`ROUTING_ENGINE_UNAVAILABLE` | Moteur de trajets absent ou arrêté | Réessayer, ou `oam routing` |
| 503 | <a id="geocoding_engine_unavailable"></a>`GEOCODING_ENGINE_UNAVAILABLE` | Recherche d'adresses en panne | Réessayer |
| 503 | <a id="tiles_not_ready"></a>`TILES_NOT_READY` | Carte pas encore fabriquée | `oam tiles` |

Les erreurs de l'administration ont une autre forme : `{ statusCode, message, error, path, timestamp }`.
