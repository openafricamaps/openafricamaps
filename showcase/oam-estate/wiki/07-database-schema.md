# Schéma de la base

PostgreSQL 17, PostGIS 3.5, extensions `postgis` et `unaccent`. Tout est créé par [`V1__schema.sql`](../server/src/main/resources/db/migration/V1__schema.sql).

```mermaid
erDiagram
  members ||--o{ sessions : ouvre
  members ||--o{ listings : publie
  members ||--o{ favorites : garde
  localities ||--o{ listings : situe
  listings ||--o{ photos : montre
  listings ||--o{ favorites : ""
  listings ||--o{ conversations : ""
  members ||--o{ conversations : demande
  conversations ||--o{ messages : contient
  listings ||--o{ reports : ""
  members ||--o{ reports : signale
  members ||--o{ journal : decide

  listings {
    uuid id
    int number "affiché, à partir de 1001"
    text status
    text deal "rent, sale"
    text kind "apartment, house, land, office, shop"
    bigint price "francs CFA"
    geography spot "la vraie position"
    geography shown "la seule qui sort"
    boolean exact
  }
  members {
    text phone "format international, unique"
    text kind "person, agency"
    text role "member, moderator, admin"
  }
```

## Les tables

| Table | Contenu | À savoir |
| :--- | :--- | :--- |
| `members` | Comptes | Un compte effacé garde sa ligne, vidée, pour que le journal reste lisible |
| `login_codes` | Le code en cours d'un numéro | Haché avec `APP_SECRET`. Un seul par numéro |
| `sessions` | Jetons | Seule l'empreinte SHA-256 est gardée |
| `localities` | Quartiers où il y a une annonce | `asked_at` vide : le contour n'a pas encore été demandé |
| `listings` | Annonces | Voir plus bas |
| `photos` | Noms des fichiers, taille, ordre | Les images sont sur le disque |
| `zones` | Temps de trajet et contours dessinés | Effacées après 30 jours |
| `surroundings` | Ce qu'il y a autour d'un carré de cent mètres | Redemandé après 30 jours |
| `favorites`, `conversations`, `messages` | | Une conversation par personne et par annonce |
| `reports` | Signalements | Un par personne et par annonce, modifiable |
| `journal` | Décisions de l'équipe | Jamais modifié par l'application |

## `spot` et `shown`

`spot` est la porte. `shown` est ce que le monde voit : la même position si `exact`, sinon un point déplacé de 120 à 300 mètres. Le décalage est tiré d'un HMAC de l'identifiant de l'annonce : il ne change jamais, donc regarder cent fois n'apprend rien.

**La recherche ne regarde que `shown`.** Si elle regardait `spot`, dessiner des zones de plus en plus petites finirait par trouver la porte.

## Ce que la base refuse elle-même

- un statut, un type ou un rôle hors de la liste ;
- une annonce `published` sans prix, sans position ou sans date de fin ;
- un prix nul ou de plus de cent milliards ;
- deux comptes avec le même numéro ;
- un message vide ou de plus de 2 000 lettres.

## Index

Les recherches ne touchent que les annonces en ligne. Leurs index sont donc partiels, `where status = 'published'` : par date, par prix, par position montrée (GiST) et par quartier. La file de relecture a le sien, sur `status = 'pending'`.

La pagination suit un curseur, `(prix ou date, id)`, et non un décalage : une annonce publiée pendant la lecture ne fait ni trou ni doublon.

## Le ménage

Toutes les dix minutes, un seul serveur à la fois (verrou consultatif 4500) : annonces expirées, anciens prix de plus de 30 jours, codes, sessions et zones périmés.

## Changer le schéma

Ajoutez `V2__quelque_chose.sql` à côté du premier. Ne modifiez jamais une migration déjà lancée : Flyway refuserait de démarrer.
