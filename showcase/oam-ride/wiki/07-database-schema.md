# Schéma de la base

Le schéma est dans `api/src/db/schema.ts`, les migrations dans `api/drizzle/`. L'API met sa base à jour en démarrant ; un verrou évite que deux instances le fassent ensemble. Elle ajoute aussi les tarifs de départ s'ils manquent, sans toucher à ceux déjà réglés : sans tarif, aucun prix.

```mermaid
erDiagram
  users ||--o| drivers : "est"
  users ||--o{ refresh_tokens : "ouvre"
  drivers ||--|| vehicles : "conduit"
  users ||--o{ quotes : "demande"
  users ||--o{ rides : "commande"
  drivers ||--o{ rides : "conduit"
  rides ||--o{ ride_events : "raconte"
  rides ||--o{ offers : "appelle"
  drivers ||--o{ offers : "reçoit"
  drivers ||--o{ positions : "envoie"
  users ||--o{ audit_log : "signe"

  users {
    uuid id PK
    role role
    text phone UK
    text password_hash
    boolean suspended
    boolean demo
  }
  drivers {
    uuid user_id PK
    driver_review review
    boolean online
    geography position
    timestamptz position_at
    boolean simulated
  }
  vehicles {
    uuid driver_id PK
    vehicle_kind kind
    text plate UK
  }
  fares {
    vehicle_kind kind PK
    int base
    int per_km
    int per_minute
    int minimum
    int night_percent
  }
  quotes {
    uuid id PK
    uuid client_id FK
    jsonb rule
    jsonb fare
    timestamptz expires_at
  }
  rides {
    uuid id PK
    text code
    ride_status status
    uuid quote_id UK
    jsonb fare
    int price
    int driven_meters
    geography route
    geography matched
  }
  offers {
    uuid id PK
    offer_status status
    int approach_seconds
    timestamptz expires_at
  }
  positions {
    bigint id PK
    geography position
    bigint device_at
    timestamptz at
  }
```

## Ce que la base garantit

Même si le code se trompe, elle refuse :

| Contrainte | Ce qu'elle empêche |
| :--- | :--- |
| `one_ride_per_driver` | Deux courses actives pour un chauffeur |
| `one_ride_per_client` | Deux courses actives pour un client |
| `one_pending_offer` | Deux demandes à la fois sur un téléphone |
| `one_offer_per_ride` | Rappeler un chauffeur qui a déjà répondu |
| `rides.quote_id` unique | Commander deux fois avec le même devis, après une coupure |
| `online_needs_approval` | Un chauffeur en ligne sans dossier validé |
| `driver_when_engaged` | Une course prise sans chauffeur |
| `price_when_completed` | Une course finie sans prix |
| `positions_once` | Une position comptée deux fois |

Les quatre premières sont des index uniques **partiels** : la règle ne vaut que pour certains états, et l'historique reste libre.

## Des choix à connaître

**Le tarif est copié dans la course.** `rule` et `fare` gardent les réglages du jour de la commande. Changer un tarif ne réécrit pas les courses passées.

**Le lieu est copié aussi.** `pickup` et `dropoff` gardent les mots montrés au client. Si OpenStreetMap change un nom, son reçu ne change pas.

**Deux heures par position.** `device_at` est celle du téléphone, telle quelle : elle reconnaît une position renvoyée après une coupure. `at` est la même, corrigée du décalage de l'horloge.

**`demo`** marque ce que crée `pnpm db:seed`. Le relancer efface et recrée seulement ces lignes.

## Ménage

Chaque nuit, à 3 h, l'API efface les positions de plus de trente jours, les devis périmés et les jetons expirés. Les courses gardent leur trajet.

## Changer le schéma

```bash
# après avoir modifié api/src/db/schema.ts
pnpm -C api db:generate
pnpm -C api db:migrate
```

Relisez le SQL produit : `drizzle-kit` met parfois `geography(...)` entre guillemets, ce que PostgreSQL refuse. Retirez-les.
