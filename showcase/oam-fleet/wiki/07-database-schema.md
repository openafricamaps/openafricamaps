# Schéma de la base

PostgreSQL 17 et PostGIS 3.5. Les identifiants sont des UUID, les heures sont en UTC, les points en WGS 84. Toutes les tables d'une flotte portent `organization_id`.

```mermaid
erDiagram
  organizations ||--o{ users : ""
  organizations ||--o{ vehicles : ""
  organizations ||--o{ drivers : ""
  organizations ||--o{ zones : ""
  vehicles ||--o{ devices : "un actif"
  vehicles ||--o{ positions : ""
  vehicles ||--|| vehicle_states : "dernier état"
  vehicles ||--o{ trips : ""
  vehicles ||--o{ assignments : ""
  drivers ||--o{ assignments : ""
  vehicles ||--o{ alerts : ""
  vehicles ||--o{ incidents : ""
  incidents ||--o{ incident_notes : ""
  vehicles ||--o{ documents : ""
  zones ||--o{ zone_presences : ""
  zones }o--o{ vehicles : "vehicle_zone"
```

## Comptes

| Table | Contenu |
| :--- | :--- |
| `organizations` | Nom, fuseau, limite de vitesse, minutes de silence, jours de garde |
| `users` | Une adresse e-mail, une organisation, un rôle |
| `invitations` | Rôle promis, empreinte du jeton, expiration |
| `audit_logs` | Qui a changé quoi, quand et d'où |

## Suivi

| Table | À savoir |
| :--- | :--- |
| `positions` | Clé `(vehicle_id, recorded_at)`. Partitionnée par mois |
| `vehicle_states` | Une ligne par véhicule : le direct ne lit jamais `positions` |
| `trips` | `raw_distance_m` vient du GPS, `matched_distance_m` et `matched_lines` des routes |
| `zones` | `area` est toujours un polygone. Un cercle garde aussi son centre et son rayon, pour un calcul exact |
| `zone_presences` | Dedans ou dehors, par zone et par véhicule |
| `alerts` | `fingerprint` est unique : le même évènement relu ne fait pas deux alertes |

`trips.matching` vaut `pending`, `done`, `failed` (le service n'a pas répondu) ou `rejected` (la route trouvée ne ressemble pas au GPS).

## Flotte

| Table | À savoir |
| :--- | :--- |
| `vehicles`, `drivers` | Archivés, jamais effacés : leur historique reste lisible |
| `assignments` | Un chauffeur par véhicule et un véhicule par chauffeur, garantis par deux index uniques partiels |
| `devices` | L'empreinte SHA-256 du jeton, et ses quatre derniers caractères |
| `incidents` | Numérotés par organisation |
| `documents`, `attachments` | Les fichiers sont sur le disque, la base garde leur nom et leur type |

## L'organisation dans les clés

```sql
foreign key (vehicle_id, organization_id) references vehicles (id, organization_id)
```

Une ligne ne peut pas relier un véhicule d'une entreprise au chauffeur, à la zone ou au document d'une autre. C'est la base qui le refuse, même si le code se trompe. `IsolationTest` écrit une telle ligne et attend l'erreur.

## Les positions, mois par mois

`fleet:keep-positions` crée les partitions deux mois à l'avance. Une position en retard d'un mois sans partition va dans `positions_default`, et rejoint sa partition quand elle est créée. Le même passage efface ce qui dépasse la durée de garde : une partition entière quand toutes les organisations l'ont dépassée, des lignes sinon. Les trajets et leurs distances restent.

Compter 190 octets par position avec les index. Cent véhicules qui parlent toutes les 86 secondes jour et nuit font deux millions de positions et 380 Mo en vingt jours.
