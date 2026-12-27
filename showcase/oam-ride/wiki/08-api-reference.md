# Référence de l'API

Adresse : `http://localhost:4200`. Tout est en JSON. Les types exacts sont dans [`contract/index.d.ts`](../contract/index.d.ts).

## Conventions

- Le jeton va dans l'en-tête `Authorization: Bearer …`.
- Les montants sont des francs CFA entiers, les distances des mètres, les durées des secondes, les dates du texte ISO 8601.
- Une erreur a toujours la même forme. `message` est une phrase à montrer telle quelle, `field` désigne le champ fautif quand il y en a un.

```json
{ "code": "PHONE_TAKEN", "message": "Un compte existe déjà avec ce numéro.", "field": "phone" }
```

| Statut | Codes |
| :--- | :--- |
| 400 | `INVALID_INPUT`, `BAD_PASSWORD`, `POSITION_NEEDED` |
| 401 | `BAD_CREDENTIALS`, `TOKEN_EXPIRED`, `SIGNED_OUT` |
| 403 | `FORBIDDEN`, `SUSPENDED`, `NO_RIDE` |
| 404 | `NOT_FOUND` |
| 409 | `RIDE_MOVED`, `PHONE_TAKEN`, `PLATE_TAKEN`, et les conflits de course |
| 422 | `NO_ROUTE`, `PICKUP_OUTSIDE`, `DROPOFF_OUTSIDE`, `TOO_CLOSE`, `MAPS_REFUSED` |
| 429 | `TOO_MANY_REQUESTS` |
| 503 | `MAPS_UNAVAILABLE` : OpenAfricaMaps ne répond pas |

La course d'un autre répond `NOT_FOUND`, pas `FORBIDDEN` : on n'apprend pas qu'elle existe.

## Comptes

| Route | Accès | Rôle |
| :--- | :--- | :--- |
| `POST /auth/register` | public | Crée un client et ouvre sa session |
| `POST /auth/register-driver` | public | Crée un chauffeur, avec permis et véhicule, à valider |
| `POST /auth/login` | public | `phone`, `password` |
| `POST /auth/refresh` | public | Échange un jeton de renouvellement contre une session neuve |
| `POST /auth/logout` | public | Annule ce jeton et toute sa famille |
| `GET /me`, `PATCH /me` | connecté | Lire son compte, changer son nom |
| `POST /me/password` | connecté | Change le mot de passe et ferme les autres sessions |

## Client

| Route | Rôle |
| :--- | :--- |
| `GET /geo/describe?latitude=&longitude=&name=` | Dit un point à l'africaine : nom, quartier, repère, Plus Code. Ouvert à tout compte |
| `POST /quotes` | `from`, `to` : distance, durée, trajet et prix pour la moto et le taxi, valables dix minutes |
| `POST /rides` | `quoteId`, `note` : commande. Jamais de montant dans la demande |
| `GET /rides?before=` | Historique, vingt par vingt |
| `GET /rides/active` | La course en cours, ou `null` |
| `GET /rides/:id` | Une course |
| `GET /rides/:id/eta` | Secondes jusqu'à la prochaine étape, ou `null` |
| `POST /rides/:id/cancel` | `reason` facultatif |
| `POST /rides/:id/rating` | `stars` de 1 à 5, `comment` facultatif, une seule fois |

L'historique, la course active, une course, son temps et l'annulation servent aussi au chauffeur.

## Chauffeur

| Route | Rôle |
| :--- | :--- |
| `GET /driver` | Profil, véhicule, dossier, note |
| `PUT /driver/online` | `online`, `position` : allume ou éteint le lumignon |
| `PUT /driver/vehicle` | Change de véhicule. Le dossier repart en validation |
| `GET /driver/earnings?week=` | Revenus d'une semaine, jour par jour |
| `POST /driver/positions` | Un lot de positions, quand le temps réel est coupé |
| `GET /driver/offer` | La demande en attente, ou `null` |
| `POST /driver/offers/:id/accept` | Prend la course, ou répond qu'elle est partie |
| `POST /driver/offers/:id/decline` | La laisse |
| `POST /driver/rides/:id/arrive` | Au départ, à 400 m près |
| `POST /driver/rides/:id/start` | Le client est à bord |
| `POST /driver/rides/:id/complete` | Arrivée : mesure la distance et fixe le prix |
| `POST /driver/rides/:id/release` | Renonce : la course cherche un autre chauffeur |
| `GET /driver/navigation` | L'itinéraire guidé, pendant une course seulement |

## Administration

| Route | Rôle |
| :--- | :--- |
| `GET /admin/overview` | Chiffres du jour et ce qui attend une décision |
| `GET /admin/stats?days=` | Statistiques, de 1 à 366 jours |
| `GET /admin/fleet` | Chauffeurs en ligne et leur position |
| `GET /admin/rides?page=&q=&kind=&status=` | Courses |
| `GET /admin/rides/:id` | Une course, son trajet roulé, son prix détaillé, ses appels |
| `POST /admin/rides/:id/cancel` | `reason` obligatoire |
| `GET /admin/drivers?q=&review=`, `GET /admin/drivers/:id` | Chauffeurs et véhicules |
| `PUT /admin/drivers/:id/review` | `approved`, `rejected` ou `suspended`, avec une raison pour les deux derniers |
| `GET /admin/users?page=&q=&role=` | Comptes |
| `PUT /admin/users/:id/suspension` | Suspend ou rétablit |
| `GET /admin/fares`, `PUT /admin/fares` | Tarifs |
| `POST /admin/fares/preview` | Essaie un tarif sur un trajet, sans rien enregistrer |
| `GET /admin/audit?page=` | Journal des actions |

`GET /health`, public, dit si l'API et sa base répondent.

## Temps réel

Socket.IO, sur la même adresse. Le jeton se donne à la connexion : `io(url, { auth: { token } })`. Sans jeton valable, la connexion est refusée ; elle est coupée quand le jeton expire, et l'appareil revient avec un neuf.

| Du serveur | Pour qui | Contenu |
| :--- | :--- | :--- |
| `ride` | le client et le chauffeur de la course | La course entière, à chaque changement |
| `position` | le client de la course | Position du chauffeur |
| `offer` | le chauffeur appelé | Une demande |
| `offerClosed` | le chauffeur appelé | `taken`, `expired` ou `cancelled` |
| `account` | la personne | Son compte ou son dossier a changé |
| `fleet` | l'administration | Tous les chauffeurs en ligne |

| Vers le serveur | Qui | Contenu |
| :--- | :--- | :--- |
| `positions` | un chauffeur | Un lot de 200 positions au plus. La réponse dit combien sont nouvelles |

Un appareil envoie au plus 40 messages en dix secondes, de 64 ko chacun.
