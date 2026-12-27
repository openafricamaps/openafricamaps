# Base de données

PostgreSQL 17 et PostGIS 3.5. Le schéma est dans [`schema.ts`](../api/src/db/schema.ts), les migrations dans [`api/drizzle/`](../api/drizzle/).

```mermaid
erDiagram
  users ||--o| couriers : "est livreur"
  users ||--o| shops : "tient"
  users ||--o{ addresses : "garde"
  users ||--o{ refresh_tokens : "se connecte"
  users ||--o{ quotes : "demande"
  users ||--o{ orders : "commande"
  shops ||--o{ products : "vend"
  shops ||--o{ images : "photos"
  products }o--o| images : ""
  shops ||--o{ orders : "prépare"
  quotes |o--o| orders : "devient"
  couriers ||--o{ orders : "livre"
  orders ||--o{ order_events : "étapes"
  orders ||--o{ offers : "proposée"
  couriers ||--o{ offers : "répond"
  couriers ||--o| tours : "suit"
  couriers ||--o{ positions : "laisse"
  tariffs ||--o{ couriers : "par véhicule"
```

`tariffs` n'est pas liée par une clé étrangère : elle a une ligne par véhicule.

## Les tables

| Table | Ce qu'elle garde |
| :--- | :--- |
| `users` | Un compte, un rôle, un numéro unique, un mot de passe haché |
| `refresh_tokens` | L'empreinte de chaque jeton long, sa famille, ses dates |
| `addresses` | Le carnet d'un client |
| `shops` | Un commerce par commerçant : point, horaires, zone de livraison, dossier |
| `products` | Prix, poids, rayon, photo. Un produit vendu est retiré, jamais effacé |
| `images` | Photos réécrites en WebP |
| `couriers` | Véhicule, dossier, service, dernière position |
| `tariffs` | Prix et charge par véhicule |
| `quotes` | Un prix annoncé, valable dix minutes |
| `orders` | La commande, avec une copie du prix, du trajet et des articles |
| `order_events` | Chaque étape, avec sa date et son auteur |
| `offers` | À qui une commande a été proposée, et sa réponse |
| `tours` | La tournée du moment, une par livreur |
| `positions` | La trace d'un livreur, trente jours au plus |
| `audit_log` | Ce que l'équipe a fait |

## Choix à connaître

- **Une commande est une photographie.** Prix, articles, adresses et trajet y sont copiés. Changer un produit ou un tarif ne réécrit pas l'histoire.
- **`quote_id` est unique dans `orders`.** Renvoyer la même demande rend la même commande : une coupure ne fait pas commander deux fois.
- **Un numéro comme « K4 27 » est unique parmi les commandes en cours**, par un index partiel. Il est réutilisé ensuite : court, il se dit au téléphone.
- **Les montants sont des francs entiers.** Le franc CFA n'a pas de centime.
- **Les lieux sont en double** : `place` (JSON) pour l'affichage, `*_point` (géographie) pour chercher.
- **`zone` est vide** tant qu'OpenAfricaMaps ne l'a pas calculée. Le commerce ne livre alors nulle part.
- **`demo`** marque ce qui vient de `db:seed`. L'interface l'affiche.

## Recherche spatiale

| Question | Requête | Index |
| :--- | :--- | :--- |
| Ce commerce livre-t-il ici ? | `st_covers(zone, point)` | GiST sur `shops.zone` |
| Commerces, du plus proche au plus loin | `st_distance` | GiST sur `shops.position` |
| Livreurs autour d'un départ | `st_dwithin(position, point, 10000)` | GiST sur `couriers.position` |

## Migrations

```bash
pnpm -C api db:generate   # après un changement de schema.ts
pnpm -C api db:migrate    # applique, et ajoute les tarifs de départ s'ils manquent
```

L'API les applique aussi à son démarrage, sous un verrou : deux serveurs qui démarrent ensemble ne se gênent pas.

## Ménage

Chaque nuit à trois heures, l'API efface les positions de plus de trente jours, les prix périmés depuis un jour et les jetons expirés.
