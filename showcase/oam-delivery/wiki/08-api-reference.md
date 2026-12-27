# API

Adresse de développement : `http://localhost:4300`. Les formes exactes des réponses sont dans [`contract/index.d.ts`](../contract/index.d.ts).

## Règles communes

- Tout est en JSON, sauf l'envoi d'une photo. Les positions s'écrivent `{ "latitude": 12.65, "longitude": -7.98 }`, les montants en francs entiers, les dates en ISO 8601.
- `Authorization: Bearer <accessToken>` partout, sauf les routes marquées « ouverte ».
- Un champ inconnu est ignoré. Un champ incorrect rend `400 INVALID_INPUT`, avec son nom dans `field`.
- Une liste se pagine avec `?limit=25&cursor=<next>`. Elle rend `{ rows, next, total }`.
- Refaire une étape déjà faite n'est pas une erreur : la réponse est la même.

Une erreur a toujours cette forme. `message` est écrit pour la personne.

```json
{ "code": "OUT_OF_ZONE", "message": "La Cuvette d'Oumou ne livre pas jusque-là.", "field": "dropoff" }
```

## Compte

| Route | Rôle | Ce qu'elle fait |
| :--- | :--- | :--- |
| `POST /auth/register` | ouverte | Compte client : `name`, `phone`, `password` |
| `POST /auth/register-merchant` | ouverte | Compte commerçant |
| `POST /auth/register-courier` | ouverte | Compte livreur, avec `vehicle`, `model`, `plate`, `licence` |
| `POST /auth/login` | ouverte | `phone`, `password` |
| `POST /auth/refresh` | ouverte | Échange `refreshToken` contre un neuf |
| `POST /auth/logout` | ouverte | Ferme la connexion |
| `GET /me`, `PATCH /me` | tous | Lire son compte, changer son nom |
| `POST /me/password` | tous | Change le mot de passe et ferme les autres appareils |

Le détail est dans [la connexion](10-authentication.md).

## Marché

| Route | Rôle | Ce qu'elle fait |
| :--- | :--- | :--- |
| `GET /shops` | ouverte | `q`, `kind`, `open=1`, `latitude` et `longitude` (distance et zone), `delivering=1`, `bounds=ouest,sud,est,nord` |
| `GET /shops/:id` | ouverte | Un commerce et ses produits |
| `GET /images/:id` | ouverte | Une photo, en WebP |
| `GET /geo/place` | connecté | Nom, repère et Plus Code d'un point |

## Client

| Route | Ce qu'elle fait |
| :--- | :--- |
| `POST /quotes` | Annonce un prix, valable dix minutes |
| `POST /orders` | Commande avec `quoteId`. Le même `quoteId` rend la même commande |
| `GET /orders`, `GET /orders/active`, `GET /orders/:id` | Historique, commandes en cours, une commande |
| `POST /orders/:id/cancel` | Tant que le commerce n'a pas accepté, ou que le colis n'est pas parti |
| `POST /orders/:id/search` | Relance la recherche d'un livreur |
| `GET /addresses`, `POST /addresses`, `DELETE /addresses/:id` | Carnet, vingt adresses au plus |

Un repas ou des courses :

```json
{
  "kind": "shop",
  "shopId": "…",
  "items": [{ "productId": "…", "quantity": 2 }],
  "dropoff": { "latitude": 12.6535, "longitude": -7.9835, "note": "Portail bleu" }
}
```

Un colis (`parcel`) ou une marchandise (`goods`) :

```json
{
  "kind": "parcel",
  "pickup": { "latitude": 12.6596, "longitude": -7.9851 },
  "dropoff": { "latitude": 12.6452, "longitude": -7.9922 },
  "size": "medium"
}
```

La réponse donne jusqu'à trois `options`, du véhicule le moins cher au plus cher, chacune avec son `id`, sa distance, son trajet et le détail des frais. `carRoute: true` veut dire que le trajet a été calculé pour une voiture.

## Livreur

Chaque étape rend la tournée à jour.

| Route | Ce qu'elle fait |
| :--- | :--- |
| `GET /courier` | Dossier, véhicule, charge, service |
| `PUT /courier/online` | `online`, et `position` pour commencer |
| `POST /courier/positions` | Positions gardées, quand le WebSocket est coupé. 200 au plus |
| `GET /courier/available` | Commandes à prendre, la plus proche d'abord |
| `GET /courier/tour`, `POST /courier/tour` | Lire la tournée, la recalculer d'ici |
| `POST /courier/navigation` | Itinéraire guidé vers `stopId`, depuis `from`. La réponse d'OpenAfricaMaps, telle quelle |
| `POST /courier/orders/:id/take`, `…/decline`, `…/leave` | Prendre, passer, rendre |
| `POST /courier/orders/:id/at-pickup`, `…/pick-up` | Arrivé au départ, pris en main |
| `POST /courier/orders/:id/at-door`, `…/deliver` | Arrivé à la porte, remis avec `code` |
| `POST /courier/orders/:id/return` | Personne à la porte, avec `reason` |
| `GET /courier/orders`, `GET /courier/orders/:id` | Historique |
| `GET /courier/earnings` | Gains et espèces à remettre |

## Commerçant

| Route | Ce qu'elle fait |
| :--- | :--- |
| `GET /merchant/shop`, `PUT /merchant/shop` | Son commerce. Déplacer le point recalcule la zone |
| `PUT /merchant/shop/paused` | Ferme pour un moment |
| `POST /merchant/products`, `PUT`, `DELETE /merchant/products/:id` | Ses produits |
| `PATCH /merchant/products/:id/available` | En vente ou épuisé |
| `PUT /merchant/products/:id/photo` | Le corps est la photo, type `image/…`, 6 Mo au plus |
| `GET /merchant/orders/live`, `GET /merchant/orders`, `GET /merchant/orders/:id` | En cours, passées (`owed=1` : argent à recevoir), une commande |
| `POST /merchant/orders/:id/accept` | Avec `prepMinutes` |
| `POST /merchant/orders/:id/refuse`, `…/ready`, `…/search`, `…/settle` | Refuser, prête, relancer la recherche, argent reçu |
| `GET /merchant/sales?days=7` | Ventes sur 7 ou 30 jours |

## Administration

| Route | Ce qu'elle fait |
| :--- | :--- |
| `GET /admin/stats?days=30` | Chiffres sur 7 ou 30 jours |
| `GET /admin/orders`, `…/live`, `…/:id` | Commandes : `status`, `kind`, `q` |
| `POST /admin/orders/:id/cancel`, `…/close` | Annuler, ou fermer une commande reçue dont le code est perdu |
| `GET /admin/shops`, `POST /admin/shops/:id/review` | Dossiers des commerces |
| `GET /admin/couriers`, `POST /admin/couriers/:id/review` | Dossiers des livreurs |
| `GET /admin/users`, `POST /admin/users/:id/suspended` | Comptes |
| `GET /admin/tariffs`, `PUT /admin/tariffs` | Tarifs |
| `GET /admin/audit` | Journal des actions |

## Temps réel

Socket.IO, à la même adresse, avec le jeton court :

```js
io('http://localhost:4300', { auth: { token: accessToken } });
```

| Reçu | Contenu |
| :--- | :--- |
| `order` | La commande entière, telle que ce compte a le droit de la voir |
| `position` | `{ orderId, position, eta }` |
| `offer`, `offer_closed` | Une course proposée, une course qui n'est plus à prendre |
| `tour` | La tournée, quand elle change |
| `fleet` | Un livreur a bougé (administration) |

Un livreur envoie `positions` : `{ sentAt, points: [{ latitude, longitude, heading, speed, accuracy, at }] }`. L'accusé rend `{ ok: true, saved }` ou `{ ok: false, code }`.

La connexion se ferme quand le jeton expire. Ouvrez-la à nouveau avec un neuf, puis relisez ce qui est affiché.

## Codes d'erreur

| Code | HTTP | Sens |
| :--- | :--- | :--- |
| `INVALID_INPUT` | 400 | Un champ manque ou ne va pas |
| `BAD_IMAGE` | 400 | Ce n'est pas une photo JPEG, PNG ou WebP |
| `BAD_CREDENTIALS`, `TOKEN_EXPIRED`, `SIGNED_OUT` | 401 | Se reconnecter |
| `SUSPENDED`, `NOT_APPROVED` | 403 | Compte suspendu, dossier pas encore validé |
| `NOT_FOUND` | 404 | Rien ici, ou rien que ce compte ait le droit de voir |
| `QUOTE_EXPIRED`, `PRICE_CHANGED` | 409 | Demander un nouveau prix |
| `PRODUCT_GONE`, `SHOP_CLOSED` | 409 | Le panier est à revoir |
| `PHONE_TAKEN`, `PLATE_TAKEN`, `TOO_MANY_ADDRESSES`, `TOO_MANY_PRODUCTS` | 409 | Déjà pris, ou trop d'éléments |
| `ORDER_MOVED`, `TOO_LATE` | 409 | La commande a déjà avancé |
| `TOO_MANY_ORDERS` | 409 | Huit commandes en cours au plus |
| `ORDER_TAKEN`, `OFFLINE`, `WRONG_VEHICLE`, `FULL`, `STILL_CARRYING`, `WAIT_MORE` | 409 | Refus propres au livreur |
| `OUT_OF_ZONE`, `OUT_OF_AREA`, `NO_ROUTE`, `NO_ZONE`, `SAME_PLACE`, `TOO_HEAVY` | 422 | Livraison impossible, avec la raison |
| `BAD_CODE` | 422 | Mauvais code de remise |
| `CODE_LOCKED` | 429 | Cinq erreurs : attendre cinq minutes |
| `TOO_MANY_REQUESTS` | 429 | Limite de débit |
| `MAPS_REFUSED` | 422 | OpenAfricaMaps a refusé la demande |
| `MAPS_UNAVAILABLE` | 503 | OpenAfricaMaps ne répond pas |

## Santé

`GET /health` rend `200` si la base répond, sinon `500`.
