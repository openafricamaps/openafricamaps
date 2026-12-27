# Architecture

Une seule application Laravel. Les pages sont des composants Livewire, la carte vit dans Alpine, et les calculs de flotte sont dans `app/Fleet`, sans page ni requête HTTP.

```mermaid
flowchart LR
  d["Boîtier GPS"] -- "POST /api/v1/positions" --> i["PositionIntake"]
  i --> db[("PostgreSQL<br>PostGIS")]
  i -- "véhicule, alertes" --> r["Reverb"]
  i -- "dans 15 s" --> q["File"]
  q -- "découpe les trajets" --> db
  q -- "lieux, tracé" --> o["OpenAfricaMaps"]
  b["Navigateur"] -- pages --> l["Livewire"]
  l --> db
  l -- "recherche, zones" --> o
  r -- WebSocket --> b
  b -- "fond de carte" --> o
```

| Dossier | Contenu |
| :--- | :--- |
| `app/Fleet/Intake` | Réception des positions |
| `app/Fleet/Trips` | Découpage, distance, pose sur les routes |
| `app/Fleet/Zones`, `Alerts` | Dedans ou dehors, vitesse, alertes sans doublon |
| `app/Fleet/Map` | Tout ce qui parle à OpenAfricaMaps, et la forme d'un véhicule sur la carte |
| `app/Tenancy` | L'organisation courante |
| `app/Livewire` | Une classe par page |
| `app/Demo` | Les données inventées et les véhicules simulés |
| `resources/js/fleet` | Direct, historique, zones, choix d'un lieu |

## Une position, du boîtier à l'écran

1. `AuthenticateDevice` retrouve le boîtier par l'empreinte de son jeton, et fixe l'organisation.
2. `PositionIntake` trie le lot, écarte les valeurs impossibles et dit lesquelles, puis écrit tout d'un coup. Une position déjà reçue est ignorée : la clé est `(véhicule, heure)`.
3. Le verrou posé sur l'état du véhicule fait attendre un second lot du même boîtier.
4. **Seules les positions plus récentes que le dernier état** déplacent le véhicule et peuvent lever une alerte. Les autres complètent l'historique.
5. Le véhicule et ses alertes partent dans Reverb. Si Reverb est arrêté, le boîtier reçoit quand même `202` : son lot est écrit.

Un lot d'une position prend environ 110 ms, et un lot de cinq cents 390 ms, mesurés sur un poste Windows avec `php artisan serve` et le temps réel actif.

## Le découpage en trajets

Un GPS immobile bouge de quelques dizaines de mètres. `TripCutter` ne se fie donc ni à la vitesse seule, ni au moindre déplacement :

- un trajet **commence** quand le véhicule sort d'un rayon de 60 m ;
- il **finit** quand il reste cinq minutes dans un même rayon, ou quand quinze minutes de positions manquent ;
- un feu rouge ou un bouchon n'est qu'une pause ;
- sous 200 m, ce n'est pas un trajet ;
- un saut à plus de 200 km/h est écarté, sauf si trois positions de suite le confirment.

Un lot en retard peut couper un trajet en deux ou en joindre deux. `vehicle_states.trips_from` retient la plus ancienne position nouvelle, et `RebuildTrips` refait les trajets **à partir de là**, quinze secondes plus tard. Un boîtier qui parle toutes les cinq secondes ne provoque donc qu'un calcul pour trois envois. Un trajet fini passe ensuite dans `FinishTrip`, qui demande les noms des lieux et le tracé sur les routes.

## L'isolation des organisations

Deux barrières, indépendantes :

- **Dans le code**, `BelongsToOrganization` ajoute l'organisation à chaque lecture. Sans organisation connue, la requête ne trouve **rien** : un oubli se voit, il ne fuit pas.
- **Dans la base**, les clés étrangères portent aussi l'organisation. PostgreSQL refuse d'affecter à un véhicule le chauffeur d'une autre entreprise, même si le code se trompe.

Une commande planifiée qui parcourt tout le monde le dit en toutes lettres, avec `Tenancy::everywhere()`.

## Quand le direct est coupé

L'écran passe à « Direct coupé », redemande l'état toutes les quinze secondes, et le redemande une fois au retour, car Reverb ne renvoie pas ce qui est passé. Connecté, il le vérifie quand même chaque minute.

## Les tâches planifiées

| Commande | Quand | Rôle |
| :--- | :--- | :--- |
| `fleet:check-silence` | chaque minute | Véhicules qui roulaient et se taisent |
| `fleet:close-trips` | toutes les cinq minutes | Trajets dont les positions ont cessé |
| `fleet:finish-trips --retry` | chaque heure | Trajets restés sans réponse d'OpenAfricaMaps, sur deux jours |
| `fleet:remind-documents` | chaque heure | Documents qui expirent |
| `fleet:keep-positions` | 2 h 30 | Partitions des mois à venir, effacement des anciennes |
