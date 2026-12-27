# Architecture

```mermaid
flowchart LR
  A["Application Android<br>Kotlin, Compose"] -- "HTTPS, JSON" --> S
  I["Application iOS<br>Swift, SwiftUI"] -- "HTTPS, JSON" --> S
  N["Navigateur"] --> C["Console<br>Next.js"]
  C -- "jeton de session" --> S["Serveur<br>Ktor"]
  S --> P[("PostgreSQL<br>PostGIS")]
  S --> F[("Photos<br>sur disque")]
  S -- "SDK Kotlin, clé secrète" --> O["OpenAfricaMaps"]
  A -- "SDK Android, clé publique" --> O
  I -- "SDK Swift, clé publique" --> O
  N -- "SDK JavaScript, clé publique" --> O
```

## Les parties

| Dossier | Rôle | Ne fait pas |
| :--- | :--- | :--- |
| `server/` | Toutes les règles : qui voit quoi, ce qui est complet, ce qui est en ligne | Aucune page |
| `android/`, `ios/` | L'application publique | Aucune règle de droit : le serveur refuse, l'application montre la phrase |
| `console/` | Le travail de relecture | Aucun accès direct à la base |
| `design/` | L'identité, la police et les icônes communes aux deux applications | |
| `sdk/` | Les SDK officiels, non modifiés | |

Les deux applications sont natives et séparées, comme demandé par le projet : elles n'ont en commun que le serveur, la police et les icônes. Leurs modèles et leurs phrases se correspondent fichier par fichier : voir [Contribuer](14-contributing.md#deux-applications-un-seul-comportement).

## Le serveur

```text
server/src/main/kotlin/org/openafricamaps/estate/
  Main.kt          commandes : serveur, demo, admin
  App.kt           services, limites de débit, erreurs, en-têtes
  Routes.kt        les adresses, une par ligne
  core/            réglages, base, refus, ménage
  accounts/        numéro, code SMS, session
  listings/        annonces, photos, recherche, quartiers et zones
  talks/           messages et demandes de visite
  moderation/      relecture, signalements, comptes, journal
  maps/            Maps (l'interface) et OamMaps (OpenAfricaMaps)
  demo/            annonces et images inventées
```

Il n'y a ni ORM ni conteneur d'injection : `Services` crée les objets et les relie. Les tests remplacent la carte, l'envoi de SMS et l'heure au même endroit.

Un refus est une exception `Refusal`, avec un code stable et une phrase en français. L'application montre la phrase telle quelle.

## Une annonce

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> pending : envoyer
  pending --> published : publier (relecture)
  pending --> rejected : refuser, avec une raison
  rejected --> pending : corriger et renvoyer
  published --> pending : le bien change
  published --> paused : mettre en pause
  paused --> published : remettre en ligne
  published --> expired : 60 jours
  expired --> published : prolonger
  published --> closed : loué ou vendu
  published --> suspended : retirer (relecture)
  suspended --> pending : corriger et renvoyer
```

Changer le prix ne repasse pas en relecture. Changer le titre, le texte, le bien, le lieu ou les photos, si : sinon, une annonce relue pourrait devenir une autre.

## Une recherche

```mermaid
sequenceDiagram
  participant T as Téléphone
  participant S as Serveur
  participant O as OpenAfricaMaps
  participant P as PostGIS
  T->>S: POST /zones/travel, 20 min à moto du travail
  S->>P: cette zone existe déjà ?
  S->>O: isochrone
  O-->>S: polygone
  S->>P: garder la zone
  S-->>T: identifiant et contour
  par la liste
    T->>S: GET /listings?zone=…
    S->>P: ST_Intersects(point montré, zone)
  and la carte
    T->>S: GET /listings/pins?zone=…
  end
```

La zone ne se calcule qu'une fois. Changer un filtre, la page ou le tri ne rappelle pas OpenAfricaMaps.

## Quand la carte ne répond pas

Le serveur attend, puis répond `503 MAPS_UNAVAILABLE`. Seul ce qui dépend d'elle s'arrête : on peut toujours chercher, lire, écrire et publier. Une annonce écrite pendant une panne reçoit son quartier à l'envoi, ou reste sans quartier et visible sur la carte.

## Ce que garde le téléphone

La dernière recherche, les favoris, les lieux personnels et la session. Rien d'autre. Les lieux personnels (travail, école) ne sont **jamais enregistrés par le serveur** : il calcule le trajet et oublie le départ.
