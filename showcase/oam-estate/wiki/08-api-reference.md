# Référence de l'API

JSON, sous `/v1`, sauf `/health` et `/photos`. Le jeton va dans `Authorization: Bearer …`. Un champ vide est absent de la réponse. Les positions s'écrivent `{"latitude": 12.63, "longitude": -7.99}`, les dates en ISO 8601, les prix en francs CFA entiers.

## Un refus

```json
{ "code": "INVALID", "message": "Écrivez le prix.", "fields": { "price": "Écrivez le prix." } }
```

`message` est fait pour être montré. `fields` accompagne un formulaire.

| Statut | Codes |
| :--- | :--- |
| 400 | `BAD_REQUEST` |
| 401 | `SIGNED_OUT`, `WRONG_CODE` |
| 403 | `FORBIDDEN`, `SUSPENDED` |
| 404 | `NOT_FOUND`, aussi pour ce qui existe mais ne vous regarde pas |
| 409 | `STATUS`, `TOO_MANY`, `OWN_LISTING`, `BLOCKED`, `LAST_ADMIN`, `SELF`, `INCOMPLETE` |
| 410 | `ZONE_GONE` : la zone a expiré, il faut la refaire |
| 413 | `TOO_LARGE` |
| 422 | `INVALID`, `BAD_PHOTO`, `BAD_CURSOR`, `UNREACHABLE` |
| 429 | `WAIT` |
| 502 | `SMS_FAILED` |
| 503 | `MAPS_UNAVAILABLE` |

## Limites de débit

Par adresse : 600 demandes par minute, 20 demandes ou essais de code par dix minutes, 40 numéros de téléphone par heure.

## Sans compte

| Méthode | Adresse | Réponse |
| :--- | :--- | :--- |
| `GET` | `/health` | `ok`, si la base répond |
| `GET` | `/photos/{clé}.jpg`, `/photos/{clé}-s.jpg` | 1 600 et 480 points de côté au plus |
| `POST` | `/v1/sign-in/code` | `{phone}` → `{phone, newcomer, expiresInSeconds, screenCode?}` |
| `POST` | `/v1/sign-in` | `{phone, code, name?, kind?}` → `{token, me}` |
| `GET` | `/v1/listings` | `{listings, total, next?}` |
| `GET` | `/v1/listings/pins` | `{pins, total}`, 250 au plus |
| `GET` | `/v1/listings/{id}` | La fiche |
| `GET` | `/v1/listings/{id}/around` | `[{category, count, nearest?, meters?}]`, dans un kilomètre |
| `POST` | `/v1/listings/{id}/trip` | `{from, mode}` → `{minutes, meters, line}` |
| `GET` | `/v1/localities?q=&deal=` | Quartiers où il y a des annonces |
| `GET` | `/v1/localities/{id}` | Une zone : le quartier et son contour |
| `POST` | `/v1/zones/travel` | `{from, minutes, mode, name}` → une zone. De 5 à 60 minutes |
| `POST` | `/v1/zones/drawn` | `{points}` → une zone. De 3 à 500 points |
| `GET` | `/v1/zones/{id}` | Une zone gardée |

`mode` vaut `motorcycle` ou `driving`. Une zone est `{id, kind, label, polygons, approximate, center?}` ; `polygons` suit GeoJSON, en `[longitude, latitude]`.

### Chercher

Paramètres de `/v1/listings` et de `/v1/listings/pins`, tous facultatifs :

| Paramètre | Exemple |
| :--- | :--- |
| `deal` | `rent` ou `sale` |
| `kind` | `apartment,house` |
| `priceMin`, `priceMax` | `150000` |
| `surfaceMin`, `surfaceMax` | mètres carrés |
| `rooms` | au moins ce nombre |
| `furnished` | `true` |
| `features` | `water,parking` : tous à la fois |
| `titled` | `true` : titre foncier seulement |
| `owners` | `person` ou `agency` |
| `number` | `1042` |
| `locality`, `zone` | identifiant |
| `box` | `ouest,sud,est,nord` |

Et pour la liste : `sort` (`recent`, `cheap`, `dear`), `size` (1 à 50), `cursor` (le `next` de la page d'avant).

```bash
curl 'http://localhost:4500/v1/listings?deal=rent&kind=apartment&priceMax=200000&sort=cheap'
```

### Une fiche

`card` reprend la ligne de la liste. S'y ajoutent `description`, `advanceMonths`, `depositMonths`, `feeMonths`, `moveIn` (le total à l'entrée), `features`, `papers`, `photos`, `owner`, `hasPhone`, et `market` : le prix médian du quartier, à partir de cinq annonces comparables. `landmark` et `plusCode` sont vides si la position est approximative.

`mine` n'est là que pour l'auteur : la vraie position, les vues, la note de la relecture, et `missing`, ce qui manque avant l'envoi.

## Avec un compte

| Méthode | Adresse | Rôle |
| :--- | :--- | :--- |
| `GET`, `PATCH`, `DELETE` | `/v1/me` | Lire, changer `name`, `kind`, `whatsapp`, effacer le compte |
| `POST` | `/v1/sign-out` | Fermer cette session |
| `GET` | `/v1/favorites` | Y compris les annonces parties |
| `PUT`, `DELETE` | `/v1/favorites/{id}` | |
| `GET`, `POST` | `/v1/my/listings` | Mes annonces, en créer une (`Draft`) |
| `PUT`, `DELETE` | `/v1/my/listings/{id}` | Remplacer tout le contenu, supprimer |
| `POST` | `/v1/my/listings/{id}/submit`, `/pause`, `/resume`, `/close`, `/renew` | |
| `POST` | `/v1/my/listings/{id}/photos` | `multipart/form-data`, une photo JPEG ou PNG, 12 Mo au plus |
| `PUT` | `/v1/my/listings/{id}/photos` | `{photos: [id…]}`, l'ordre |
| `DELETE` | `/v1/my/listings/{id}/photos/{photo}` | |
| `POST` | `/v1/listings/{id}/phone` | `{number, whatsapp}` |
| `POST` | `/v1/listings/{id}/messages` | `{text}` → la conversation |
| `POST` | `/v1/listings/{id}/reports` | `{reason, details}` : `scam`, `taken`, `wrong_price`, `wrong_place`, `stolen_photos`, `other` |
| `GET` | `/v1/conversations`, `/v1/conversations/unread` | |
| `GET` | `/v1/conversations/{id}?after=` | Lire vaut accusé de lecture |
| `POST` | `/v1/conversations/{id}/messages` | `{text?, visitAt?}` |
| `POST` | `/v1/conversations/{id}/block` | `{blocked}` |
| `POST` | `/v1/visits/{message}/answer` | `{accepted}`, par l'autre personne |

Un `Draft` est le formulaire entier : un champ absent est un champ vide. Ses champs sont dans [`Models.kt`](../server/src/main/kotlin/org/openafricamaps/estate/listings/Models.kt).

## L'équipe

Sous `/v1/moderation`, pour `moderator` et `admin`.

| Méthode | Adresse | Rôle |
| :--- | :--- | :--- |
| `GET` | `/summary` | Chiffres, trente derniers jours |
| `GET` | `/listings?status=&q=&page=` | File et recherche, trente par page |
| `GET` | `/listings/{id}` | Le dossier : vraie position, auteur, doublons à 50 m, signalements, historique |
| `POST` | `/listings/{id}/decision` | `{decision, note}` : `publish`, `reject`, `suspend` |
| `GET` | `/reports` | Signalements ouverts |
| `POST` | `/reports/{id}/close` | `{outcome, note}` : `kept`, `suspended` |
| `GET` | `/members?q=&page=` | |
| `POST` | `/members/{id}/suspend` | `{suspended, note}` |
| `POST` | `/members/{id}/role` | `{role}`, administration seulement |
| `GET` | `/journal?page=` | |
