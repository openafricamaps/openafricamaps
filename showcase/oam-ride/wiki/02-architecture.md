# Architecture

```mermaid
flowchart LR
  subgraph Téléphone
    M[Application<br/>React Native]
  end
  subgraph Navigateur
    W[Démonstration web<br/>port 4202]
    C[Pages de la console]
  end
  subgraph Serveurs
    N[Console Next.js<br/>port 4201]
    A[API NestJS<br/>port 4200]
    D[(PostgreSQL<br/>PostGIS)]
  end
  O[OpenAfricaMaps]

  M -- HTTP, WebSocket --> A
  W -- HTTP, WebSocket --> A
  C --> N
  N -- HTTP --> A
  C -- WebSocket --> A
  A --> D
  A -- SDK, clé privée --> O
  M -. carte et recherche, clé publique .-> O
  W -.-> O
  C -. carte .-> O
```

## Qui fait quoi

**L'API décide.** Le prix, l'état d'une course, le choix du chauffeur et les droits d'accès n'existent que là. L'application et la console affichent ce qu'elle répond. Elle seule connaît la clé privée d'OpenAfricaMaps.

**L'application montre et envoie.** Elle parle directement à OpenAfricaMaps pour deux choses seulement : le fond de carte et la recherche de lieux, avec la clé publique.

**La console est un intermédiaire.** Le navigateur ne parle qu'au serveur Next.js, qui garde les jetons dans des cookies illisibles par JavaScript. Une seule exception : le temps réel, pour lequel la page reçoit un jeton court.

## Trois paquets, un contrat

`api/`, `mobile/` et `console/` ont chacun leur `package.json` et leur lock. Ils ne partagent que des types, dans `contract/index.d.ts` : rien n'y existe à l'exécution. Changer un champ casse la vérification de types des trois côtés, tout de suite.

Ils ne forment pas un espace de travail pnpm : React Native demande des dépendances rangées à plat, la console et l'API non. Séparés, ils s'installent et se déploient seuls.

## La carte sur deux plateformes

La carte de `@openafricamaps/react-native` est native : elle ne tourne pas dans un navigateur. Or un parcours à deux personnes se vérifie beaucoup mieux dans deux fenêtres. L'application a donc une cible web, qui sert à la démonstration et aux tests.

Un écran ne connaît que l'interface `RideMap` (`mobile/src/map/types.ts`) : un cadrage, un trajet, deux repères, un véhicule. Deux fichiers la réalisent, et Metro choisit d'après leur nom.

| Fichier | Carte |
| :--- | :--- |
| `RideMap.native.tsx` | `OamMap` de `@openafricamaps/react-native`, pour Android et iOS |
| `RideMap.web.tsx` | `OamMap` de `@openafricamaps/sdk/map`, pour le navigateur |

Tout le reste est commun, guidage compris : `useNavigation`, `useOamSuggestions` et `RouteDrive` sont du JavaScript et marchent partout. `metro.config.js` remplace les trois modules natifs par un module vide sur le web.

## Une course, d'un bout à l'autre

```mermaid
stateDiagram-v2
  [*] --> searching : le client commande
  searching --> assigned : un chauffeur accepte
  searching --> unserved : personne en 90 s
  searching --> cancelled : client, central
  assigned --> arrived : le chauffeur est au départ
  assigned --> searching : le chauffeur renonce
  assigned --> cancelled : client, central
  arrived --> in_progress : le client monte
  arrived --> cancelled : client, central,<br/>chauffeur si le client ne vient pas
  in_progress --> completed : arrivée
  in_progress --> cancelled : central
  completed --> [*]
  unserved --> [*]
  cancelled --> [*]
```

La machine à états est dans `api/src/domain/ride-state.ts` : pour chaque passage, elle dit qui en a le droit. Toute autre demande est refusée avec `RIDE_MOVED`. Chaque passage laisse une ligne dans `ride_events`.

## Choisir le chauffeur

1. PostGIS trouve les chauffeurs en ligne, libres, du bon véhicule, à moins de 8 km, vus depuis moins de 90 secondes.
2. `matrix` donne le temps de route de chacun jusqu'au client. Le fleuve rend souvent le plus proche à vol d'oiseau plus long à venir.
3. On garde ceux qui sont à moins de 20 minutes, rangés par temps. À une minute près, celui qui attend depuis le plus longtemps passe devant.
4. Trois sont appelés ensemble, vingt secondes chacun. Puis trois autres, jusqu'à 90 secondes.

Le premier qui accepte prend la course. La base tranche : la ligne est verrouillée (`FOR UPDATE`), et un index unique interdit deux courses actives au même chauffeur. Les autres lisent « Un autre chauffeur a pris cette course ».

## Le temps réel

```mermaid
sequenceDiagram
  participant T as Téléphone du chauffeur
  participant A as API
  participant B as Base
  participant C as Client
  participant K as Console
  T->>A: positions (lot, heure du téléphone)
  A->>B: enregistre, sans doublon
  A-->>T: reçu
  A->>C: position (s'il est son client)
  A->>K: fleet
  Note over T,A: Coupure du réseau
  T->>T: garde les positions
  T->>A: renvoie tout au retour
```

Les salles WebSocket sont fixées par le serveur, à la connexion, d'après le jeton : un appareil ne peut pas demander à en rejoindre une. Au retour du réseau, l'application relit l'état complet par HTTP au lieu de rejouer ce qu'elle a manqué.

Il n'y a pas de Redis : une seule instance de l'API suffit largement à une ville. Pour en lancer plusieurs, voir [Déploiement](13-deployment.md#plusieurs-instances).
