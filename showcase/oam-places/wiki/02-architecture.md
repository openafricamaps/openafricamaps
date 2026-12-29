# 2. Architecture

Une seule application Next.js sert les pages, l'API et l'administration. Elle parle à OpenAfricaMaps par le SDK, et à sa base PostGIS.

```mermaid
flowchart TB
  subgraph Navigateur
    Pages[Pages et composants]
    Carte[OamMap]
  end
  subgraph Serveur["Serveur Next.js"]
    RSC[Pages rendues]
    API["/api"]
    Actions[Actions]
    Repertoire[directory]
    Local[localSource]
    Oam[oamSource]
  end
  Base[(PostgreSQL et PostGIS)]
  Service[OpenAfricaMaps]

  Pages --> API
  Pages --> Actions
  RSC --> Repertoire
  API --> Repertoire
  Actions --> Repertoire
  Repertoire --> Local --> Base
  Repertoire --> Oam -->|OamClient| Service
  Carte -->|tuiles et style| Service
```

Le navigateur n'appelle OpenAfricaMaps que pour dessiner la carte. Tout le reste passe par le serveur du guide, qui garde la clé privée.

## Les dossiers

| Dossier | Contenu |
| --- | --- |
| `src/app/(guide)` | Pages publiques et pages de contribution |
| `src/app/admin` | Administration |
| `src/app/api` | API en lecture, utilisée par les pages |
| `src/app/actions` | Actions du serveur : tout ce qui écrit |
| `src/domain` | Règles du métier, sans dépendance : lieux, horaires, catégories, rôles, contributions |
| `src/sources` | Les sources de lieux et leur réunion |
| `src/server` | Accès au SDK, à la base, aux sessions |
| `src/db` | Schéma Drizzle et connexion |
| `src/components` | Interface, rangée par usage. `keyframery/` vient de son registre |
| `scripts` | Migrations, démonstration, ajout de composants |

Les dépendances vont dans un seul sens : `app` et `components` vers `server` et `sources`, puis vers `domain`. Un module de `server` importé par le navigateur arrête la construction, grâce à `server-only`.

## Réunir les sources

Une source répond à l'interface `PlaceSource` : `list`, `get`, `count` et, si elle remplace des lieux d'une autre, `replaced`. `createDirectory` les réunit en une liste, du plus proche au plus loin.

La difficulté est la pagination. Chaque source rend ses pages à son rythme, et une rubrique comme « Commerces » réunit plusieurs catégories, donc plusieurs flux. Servir la première page de chacun donnerait des lieux dans le désordre à la page suivante.

```mermaid
sequenceDiagram
  participant P as Page
  participant D as directory
  participant L as localSource
  participant O as oamSource
  P->>D: list(zone, curseur)
  par
    D->>L: list
    D->>O: list, une fois par catégorie
  end
  L-->>D: lieux jusqu'à 900 m, fini
  O-->>D: lieux jusqu'à 400 m, à suivre
  Note over D: On sert jusqu'à 400 m.<br/>Au-delà, un lieu plus proche<br/>peut encore venir.
  D-->>P: lieux triés, curseur
```

Le curseur garde la distance déjà servie et l'avancement de chaque flux. Un lieu corrigé dans la base remplace l'original ; un lieu retiré disparaît.

Une source en panne n'arrête pas les autres : la réponse porte l'état de chacune (`sources: { local: 'ok', oam: 'unavailable' }`), et la page le dit.

## Le sommaire et l'index

L'accueil compte les lieux par rubrique et par quartier. Ces chiffres ne se demandent pas au service en une fois, alors l'index du guide (`guide_index`) les garde. Il est recalculé après une réponse, quand il a plus de 24 heures. En cas de panne, l'ancien index reste.

## La carte de l'accueil

L'accueil n'ouvre pas de carte animée : ce serait un mégaoctet de code pour une image. `src/server/city-map.ts` demande une fois le dessin de la ville à OpenAfricaMaps, retire les noms et en fait une image d'environ 100 Ko. Le cadrage vient des plus grands quartiers de l'index, puis la page pose leurs noms à leur place. Une autre ville donne donc une autre carte, sans rien régler.

## La mémoire

| Donnée | Durée | Pendant une panne |
| --- | --- | --- |
| Fiche d'un lieu | 5 min | Dernière réponse, jusqu'à 24 h |
| Adresse d'un point, modes de transport | 1 h | Dernière réponse, jusqu'à 24 h |
| Index du guide | 24 h, dans la base | Reste en place |
| Image de la ville | Tant que le serveur tourne | Reste en place ; sans elle, un fond uni |
| Lieux ouverts de l'accueil | 5 min | La liste disparaît de la page |

Après un échec, le serveur attend 4 secondes avant de rappeler le service : une panne ne ralentit pas chaque page.

## L'interface

La page de la carte est rendue par le serveur avec sa première liste, puis `Explorer` prend la suite. L'adresse de la page porte les filtres, le centre et le zoom : elle se partage et se retrouve.

Une fiche n'a pas d'écran d'attente. Le serveur doit savoir si le lieu existe avant d'écrire, pour répondre 404 quand il n'existe pas. Pendant ce temps, un trait en haut de l'écran dit que le clic est pris en compte.

Le thème est clair, sauf si la personne choisit le sombre : le choix est dans un témoin de connexion, pour que la page arrive déjà dans la bonne couleur.
