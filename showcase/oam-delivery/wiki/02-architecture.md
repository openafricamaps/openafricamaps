# Architecture

## Vue d'ensemble

```mermaid
flowchart LR
  subgraph Téléphone
    app["mobile/<br>Flutter : client et livreur"]
  end
  subgraph Navigateur
    page["Pages de la console"]
  end
  subgraph Serveurs du projet
    console["console/<br>Next.js : commerçant et équipe"]
    api["api/<br>NestJS"]
    db[("PostgreSQL + PostGIS")]
  end
  oam["OpenAfricaMaps<br>/v1"]

  app -- "HTTP, WebSocket" --> api
  page --> console
  console -- "HTTP, jeton gardé côté serveur" --> api
  page -- "WebSocket" --> api
  api --> db
  api -- "SDK JavaScript, clé privée" --> oam
  app -- "SDK Flutter, clé publique" --> oam
  page -- "SDK JavaScript, clé publique" --> oam
```

Trois parties indépendantes, chacune avec son fichier de verrouillage. Elles ne partagent que [`contract/index.d.ts`](../contract/index.d.ts), des types sans code : la console et l'API les importent, et [`models.dart`](../mobile/lib/data/models/models.dart) en est la version Dart.

## Qui appelle OpenAfricaMaps

| Besoin | Qui appelle | Pourquoi là |
| :--- | :--- | :--- |
| Prix, trajet, tournée, zone d'un commerce, guidage | L'API | Le résultat décide d'un montant ou d'un ordre : il ne peut pas venir d'un téléphone |
| Recherche d'un lieu, nom d'un point, carte | L'application et la console | Rien à protéger, et un aller-retour de moins |

Aucun appel ne passe hors des SDK. La carte est isolée derrière un seul composant dans chaque interface : [`delivery_map.dart`](../mobile/lib/common/widgets/delivery_map.dart) et [`delivery-map.tsx`](../console/src/components/map/delivery-map.tsx).

## Une commande, deux questions

« Où en est le plat ? » et « y a-t-il un livreur ? » avancent en même temps. Une commande a donc deux états séparés.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> placed : repas, courses
  [*] --> ready : colis, marchandise
  placed --> preparing : le commerce accepte
  placed --> refused : refus, ou 10 min sans réponse
  preparing --> ready : c'est prêt
  preparing --> on_the_way : le livreur l'a prise
  ready --> on_the_way : le livreur l'a prise
  on_the_way --> delivered : bon code
  on_the_way --> returned : personne à la porte
  placed --> cancelled
  preparing --> cancelled
  ready --> cancelled
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> idle
  idle --> searching : acceptée, ou colis créé
  searching --> found : un livreur la prend
  searching --> none : 15 min sans personne
  found --> searching : il la rend
  none --> searching : on relance
```

Les règles sont dans [`order-state.ts`](../api/src/domain/order-state.ts), une table lisible d'une traite. Une étape déjà faite rend `null` : un téléphone qui renvoie sa demande après une coupure n'a pas d'erreur, et rien n'est écrit deux fois.

## Trouver un livreur

La commande apparaît sur le tableau de tous les livreurs du secteur, et elle est proposée en plus aux plus proches, par vagues.

```mermaid
sequenceDiagram
  participant A as API
  participant O as OpenAfricaMaps
  participant L as Trois livreurs
  loop toutes les 2 s, tant que personne ne l'a prise
    A->>A: 25 livreurs au plus : en service, proches, avec de la place
    A->>O: matrix : durée de chacun jusqu'au départ
    A->>L: proposition aux 3 plus rapides, 20 secondes
  end
  L->>A: je prends
  A->>A: la ligne est verrouillée : le premier l'a, les autres sont prévenus
  A->>O: optimize : nouvelle tournée
```

L'état de la recherche est dans la base, pas en mémoire. Un serveur redémarré la reprend, et deux serveurs ne se gênent pas (`for update skip locked`). Si OpenAfricaMaps est en panne, les livreurs sont classés à vol d'oiseau et aucune durée ne s'affiche.

## Ranger une tournée

1. L'API demande l'ordre à `optimize` du SDK.
2. `optimize` ne sait pas qu'on ne remet pas un plat avant de l'avoir pris. Si sa réponse passe chez un client avant le commerce, l'API cherche elle-même l'ordre, sur les durées de `matrix` : c'est [`bestOrder`](../api/src/domain/tour.ts), exact jusqu'à treize arrêts.
3. Si le service est en panne, l'ordre est calculé à vol d'oiseau, **sans aucune durée** : `method` vaut `distance` et l'application l'écrit.

Quand le livreur bouge, l'ordre reste. Seule l'heure d'arrivée se corrige, toutes les 45 secondes au plus.

## Temps réel

L'API range chaque appareil à la connexion, d'après son compte. Un appareil ne choisit jamais ce qu'il écoute.

| Message | Qui le reçoit |
| :--- | :--- |
| `order` | Le client, le commerce, le livreur et l'équipe, chacun avec sa vue |
| `position` | Les clients que ce livreur sert en ce moment |
| `offer`, `offer_closed`, `tour` | Le livreur |
| `fleet` | L'équipe |

Après une coupure, l'interface ne suppose rien : elle relit ce qu'elle affiche.

## Sans réseau

```mermaid
flowchart TB
  gps["Position, chaque seconde"] --> buffer["Mémoire : 1 200 points"]
  buffer -- "WebSocket, ou HTTP" --> api
  step["Étape : prise, remise, retour"] --> try{"Réseau ?"}
  try -- oui --> api["API"]
  try -- non --> outbox["File sur le téléphone"]
  outbox -- "dans l'ordre, au retour" --> api
  read["Lecture : commandes, tournée"] --> cache["Dernière réponse, avec sa date"]
```

- Les **étapes** survivent à la fermeture de l'application. Les **positions**, non : elles sont en mémoire.
- Une étape que le serveur refuse pour de bon est retirée et expliquée au livreur. Une panne se retente.
- Chaque position porte l'heure du téléphone. Le serveur corrige les horloges fausses avec l'heure d'envoi, et reconnaît un lot envoyé deux fois.

## Dans chaque dossier

| Dossier | Rangement |
| :--- | :--- |
| `api/src` | Un dossier par sujet (`orders`, `couriers`, `shops`, `admin`…). `domain/` contient les règles, sans base ni réseau |
| `mobile/lib` | `features/` un dossier par écran, `data/` les échanges, `common/` ce qui se partage, `utils/theme/` les couleurs |
| `console/src` | `app/commerce` et `app/admin`, `components/`, `lib/` |
| `e2e` | Les parcours dans de vrais navigateurs, en silence |
