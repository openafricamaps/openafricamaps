# Référence de l'API

L'API sert aux boîtiers GPS, et à eux seuls. Un jeton écrit les positions d'un véhicule et ne lit aucune donnée de la flotte.

Adresse : `https://votre-site/api/v1`. En-têtes de chaque demande :

```http
Authorization: Bearer oamf_…
Accept: application/json
Content-Type: application/json
```

## `POST /positions`

De une à cinq cents positions, dans n'importe quel ordre.

```bash
curl -X POST http://localhost:4400/api/v1/positions \
  -H "Authorization: Bearer $JETON" \
  -H "Content-Type: application/json" -H "Accept: application/json" \
  -d '{"positions":[{"recorded_at":"2026-12-27T08:15:00Z","latitude":12.6392,"longitude":-8.0028,"speed":32,"heading":90,"ignition":true,"accuracy":8}]}'
```

| Champ | Type | Obligatoire | Sens |
| :--- | :--- | :--- | :--- |
| `recorded_at` | date ISO 8601 | oui | Heure du boîtier, avec son fuseau. Arrondie à la seconde |
| `latitude`, `longitude` | nombre | oui | WGS 84 |
| `speed` | 0 à 300 | non | km/h |
| `heading` | 0 à 360 | non | Degrés, 0 au nord. Sinon déduit du déplacement |
| `ignition` | booléen | non | Contact mis. Distingue « au ralenti » de « arrêté » |
| `accuracy` | mètres | non | Élargit la marge au bord d'une zone |

Réponse `202` :

```json
{ "stored": 118, "duplicates": 2, "rejected": [{ "index": 4, "reason": "in_future" }] }
```

Une position refusée n'empêche pas les autres :

| `reason` | Cause |
| :--- | :--- |
| `in_future` | Plus de cinq minutes dans le futur : l'horloge du boîtier est fausse |
| `too_old` | Plus ancienne que la durée de garde de l'organisation |
| `inaccurate` | Précision au-delà de 500 m |
| `no_position` | Zéro, zéro : le boîtier n'avait pas de satellite |

**Renvoyer un lot est sans danger.** Une position déjà reçue compte dans `duplicates`. Un boîtier peut donc garder un lot jusqu'au `202`, et le renvoyer autant qu'il faut.

## `GET /device`

Pour essayer un jeton au moment de l'installation.

```json
{ "device": "Teltonika FMB920", "vehicle": { "name": "Camion 1", "plate": "BA 4821 MD" }, "last_seen_at": "2026-12-27T08:15:02Z" }
```

## Erreurs

| Code | Corps | Que faire |
| :--- | :--- | :--- |
| `401` | `UNKNOWN_DEVICE` | Jeton absent, inconnu ou révoqué. Ne pas insister |
| `422` | `errors`, champ par champ | Le lot est mal formé : rien n'est écrit |
| `429` | `Retry-After` | Plus de 120 demandes par minute et par boîtier. Grouper les positions |
| `5xx` | | Garder le lot, et réessayer plus tard |

## Conseils pour un boîtier

- Une position toutes les dix secondes en mouvement, toutes les cinq minutes à l'arrêt.
- Un envoi toutes les trente secondes environ, avec toutes les positions depuis le dernier.
- Sans réseau, garder et renvoyer dans l'ordre qu'on veut.

## Le direct

Le navigateur écoute le canal privé `organizations.{id}` dans Reverb. Deux évènements y passent : `vehicle.moved` et `alert.raised`. Ce canal est fait pour l'écran d'OAM-Fleet : sa forme peut changer sans préavis.

## Export

`GET /statistiques.csv?jours=30`, avec une session ouverte, rend les totaux par véhicule en CSV.
