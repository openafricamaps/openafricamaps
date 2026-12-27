# 7. Base de données

PostgreSQL 17 avec PostGIS 3.5 et l'extension `unaccent`. Le schéma est dans `src/db/schema.ts`, les migrations dans `drizzle/`.

```mermaid
erDiagram
  user ||--o{ session : ouvre
  user ||--o{ account : "se connecte par"
  user ||--o{ contribution : envoie
  user |o--o{ contribution : "répond à"
  user |o--o{ place : "est à l'origine de"
  user |o--o{ audit_log : agit
  place |o..o{ contribution : concerne

  user {
    text id PK
    text email UK
    user_role role
    timestamptz suspended_at
    boolean is_demo
  }
  place {
    text id PK
    text oam_id UK
    place_status status
    text name
    text category
    geometry location
    text landmark
    text opening_hours
    text locality_id
  }
  contribution {
    uuid id PK
    contribution_kind kind
    contribution_status status
    text place_id
    jsonb before
    jsonb after
    report_reason reason
    text review_note
  }
  audit_log {
    uuid id PK
    text actor_name
    text action
    text subject
    jsonb detail
  }
```

## `place`

Les lieux du guide lui-même. `oam_id` dit de quel cas il s'agit :

| `oam_id` | `status` | Sens |
| --- | --- | --- |
| nul | `published` | Lieu ajouté par une personne. Son identifiant commence par `oap-` |
| rempli | `published` | Correction : cette ligne remplace le lieu d'OpenAfricaMaps |
| rempli ou nul | `hidden` | Retiré du guide. L'original, s'il existe, est caché |

L'original n'est jamais modifié : supprimer la ligne le fait revenir.

## `contribution`

Une proposition et sa réponse. `before` et `after` gardent les champs du lieu au moment de l'envoi, pour comparer même si la fiche a changé depuis. `place_id` désigne un lieu d'OpenAfricaMaps ou du guide : ce n'est pas une clé étrangère.

La base refuse elle-même :

- un ajout sans `after`, une correction sans `before` ni `after`, un signalement sans motif ;
- un refus sans texte de réponse.

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> accepted : la modération accepte
  pending --> rejected : la modération refuse, avec un motif
  pending --> withdrawn : la personne retire
```

Une contribution qui a reçu une réponse ne change plus. La ligne est verrouillée pendant la décision : deux personnes ne peuvent pas répondre à la même.

## `audit_log`

Les décisions de l'équipe. Le nom de la personne y est recopié, et reste lisible si le compte disparaît. L'application n'a aucune fonction pour modifier ou supprimer une ligne.

## `guide_index`

Nombre de lieux et centre, par quartier et par catégorie. Recalculé en entier quand il a plus de 24 heures. On peut vider cette table sans rien perdre.

## `quota` et `rate_limit`

`quota` compte les envois de chaque compte, par heure. `rate_limit` appartient à Better Auth et compte les tentatives de connexion par adresse IP.

## `user`, `session`, `account`, `verification`

Tables de Better Auth. Le guide a ajouté à `user` les colonnes `role`, `suspended_at` et `is_demo`. Le mot de passe est dans `account.password`, haché avec scrypt. `verification` est demandée par Better Auth, et reste vide.

## Géographie

Les points sont en WGS 84 (`geometry(Point, 4326)`). L'index `place_location_idx` porte sur `location::geography` : les recherches par rayon se font en mètres et utilisent l'index.

## Changer le schéma

```bash
pnpm db:generate --name ma_modification
pnpm db:migrate
```

Relisez le fichier SQL créé avant de l'appliquer. Les deux premières lignes de `0000_init.sql`, qui activent les extensions, ont été ajoutées à la main.
