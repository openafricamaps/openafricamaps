# Itinéraires

Les trajets sont calculés par **OSRM**, un moteur libre et très rapide. Il prépare le réseau routier à l'avance, une fois pour chaque mode de transport.

## Les modes

| Mode dans l'API | Nom dans `OAM_PROFILES` | Particularités |
| :--- | :--- | :--- |
| `driving` | `car` | Voiture. Par défaut |
| `motorcycle` | `moto` | Passe par les voies étroites, pistes et sentiers. Par défaut |
| `tricycle` | `tricycle` | 50 km/h au plus ; pistes oui, sentiers non |
| `truck` | `truck` | 19 t, 4 m de haut, 70 km/h au plus ; ni pistes ni sentiers, évite les demi-tours |
| `walking` | `foot` | 5 km/h ; évite les voies rapides |
| `cycling` | `bicycle` | 15 km/h ; évite les autoroutes et les escaliers |

Les règles de chaque mode sont dans `docker/osrm/*.lua`.

### Quand un moteur manque

- **Moto, tricycle, camion** : le trajet est calculé pour une voiture, et la réponse le signale. Une application de camion ou de tricycle **doit** lire ce champ et prévenir le conducteur, car la route peut être interdite ou trop étroite.

  ```json
  "meta": { "modeFallback": { "requested": "truck", "used": "driving", "message": "…" } }
  ```

- **Piéton, vélo** : erreur `503`. Les envoyer sur une route de voitures serait dangereux.

### Ajouter un mode

Deux réglages : dire quels modes vous voulez, puis démarrer leurs moteurs.

```bash
# Dans .env
OAM_PROFILES=car,moto,tricycle,truck,foot,bicycle
```

```bash
docker compose --profile full up -d
docker compose exec worker oam routing --wait
```

La dernière commande calcule le réseau routier de chaque mode. Un moteur sans réseau attend, et le trouve tout seul en quinze secondes environ.

`--profile full` démarre les quatre moteurs en option. Pour n'en démarrer qu'un, le camion par exemple : `OAM_PROFILES=car,moto,truck`, puis `docker compose up -d` et `docker compose up -d osrm-truck`.

L'API n'appelle que les modes de `OAM_PROFILES`. N'y mettez pas un mode dont le moteur n'est pas démarré : chaque demande attendrait environ 5 secondes avant de passer à la voiture ou de répondre par une erreur. Les adresses des moteurs sont déjà remplies avec Docker ; sans Docker, elles se règlent dans `.env` (`OSRM_TRUCK_URL`…).

`OAM_PROFILES` se change aussi [par l'administration](Exploitation.md#fonctions-et-réglages), sans redémarrer l'API ; les moteurs, eux, se démarrent toujours sur le serveur.

Chaque mode en plus prend de la mémoire : environ 0,8 à 1 Go pour le Mali.

## Un trajet

```bash
curl -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3000/v1/routes/directions?from=12.6392,-8.0028&to=12.65,-7.98&mode=motorcycle&avoid=tolls,unpaved"
```

- `avoid` : `tolls` (péages), `ferries` (bacs), `highways` (autoroutes), `unpaved` (routes non goudronnées).
- `alternatives` : autres trajets possibles, sauf ceux qui repassent trop au même endroit.
- `POST /v1/routes/directions` accepte de 2 à 25 points de passage.

`/v1/routes/eta` donne seulement l'heure d'arrivée.

## La navigation

`/v1/routes/navigation` ajoute les consignes à chaque manœuvre, en `fr`, `en`, `ar`, `pt` ou `sw` :

- `instruction` : phrase complète à **afficher** ;
- `voiceInstruction` : phrase courte à **prononcer** ;
- `landmark` : repère, quand la rue n'a pas de nom : « tu tournes à droite après Pharmacie X ».

Les petites manœuvres de moins de 25 m sont supprimées, et deux virages très proches sont réunis en une seule consigne.

Pour suivre le véhicule en temps réel, utilisez `NavigationSession` dans le [SDK](SDK.md#la-navigation-gps).

## Les autres calculs

| Adresse | Question | Exemple |
| :--- | :--- | :--- |
| `/v1/routes/matrix` | Combien de temps entre chaque départ et chaque arrivée ? | Choisir le livreur le plus proche |
| `/v1/routes/optimize` | Dans quel ordre faire mes arrêts ? | Tournée d'un livreur |
| `/v1/routes/optimize/fleet` | Qui sert quel client, et dans quel ordre ? | Matinée d'une équipe |
| `/v1/routes/isochrone` | Jusqu'où peut-on aller en 10 minutes ? | Zone de livraison |
| `/v1/routes/nearest` | Quelle est la route la plus proche ? | Corriger un point au milieu d'une cour |
| `/v1/routes/map-matching` | Quelles routes cette trace GPS a-t-elle suivies ? | Distance réellement parcourue. De 2 à 100 points, heures en secondes ; un seul point par seconde est recalé, et `meta.matched` comparé à `meta.submitted` dit combien ont été écartés |

- **Tournée** : `roundtrip=true` revient au départ. `source=first` et `destination=last` imposent le premier et le dernier arrêt. `before` impose un ordre entre deux arrêts (voir plus bas).
- **Isochrone** : OSRM ne sait pas la calculer. Le projet mesure 96 points autour du centre (16 directions, 6 distances) puis dessine le contour. Le résultat est une bonne approximation, mais un lac au milieu n'est pas découpé.
- **Trace GPS** : si le signal a été coupé, `segments` donne chaque morceau continu.

### Retirer avant de livrer

Sans consigne, une tournée suit l'ordre le plus rapide, et peut passer chez le client avant le magasin. `before` l'interdit : chaque paire dit quel arrêt passe avant quel autre, par sa position dans `waypoints`, à partir de 0.

```bash
curl -X POST -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \
  "http://localhost:3000/v1/routes/optimize" -d '{
    "mode": "motorcycle",
    "roundtrip": false,
    "source": "first",
    "waypoints": [
      { "latitude": 12.6640, "longitude": -7.9840 },
      { "latitude": 12.6231, "longitude": -7.9966 },
      { "latitude": 12.6642, "longitude": -7.9841 }
    ],
    "before": [[1, 2]]
  }'
```

- Dans une adresse (`GET`), les paires s'écrivent `before=1,2;3,4`.
- Un ordre impossible est refusé avec une erreur 400 qui dit pourquoi : une boucle entre arrêts, un arrêt placé avant le départ ou après l'arrivée imposée. Avec `roundtrip=true`, le départ est le premier point.
- Jusqu'à 13 points, l'ordre rendu est le plus rapide possible. Au-delà, il en est très proche.

### Partager une tournée entre plusieurs livreurs

```bash
curl -X POST -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" \
  "http://localhost:3000/v1/routes/optimize/fleet" -d '{
    "mode": "motorcycle",
    "vehicles": [
      { "id": "moussa", "start": { "latitude": 12.6392, "longitude": -8.0028 }, "capacity": 10 },
      { "id": "awa", "start": { "latitude": 12.6585, "longitude": -7.9905 }, "capacity": 10 }
    ],
    "stops": [
      { "id": "client-1", "latitude": 12.65, "longitude": -7.98, "demand": 4 },
      { "id": "client-2", "latitude": 12.6335, "longitude": -7.9925, "demand": 3, "serviceSeconds": 300 }
    ]
  }'
```

- **Véhicule** : `capacity`, `maxStops`, `availableFrom` et `availableUntil`. Il revient à son départ, sauf avec `end` (autre arrivée) ou `openEnd` (il s'arrête chez le dernier client).
- **Arrêt** : `demand`, dans la même unité que `capacity` (colis, kilos…), `serviceSeconds`, `notBefore` et `notAfter`. Le véhicule attend si l'heure n'est pas encore venue.
- **`balance: true`** donne des tournées de durée proche ; sinon, le total le plus court est cherché.
- **Un arrêt impossible n'est jamais oublié en silence** : il est dans `unassigned`, avec sa raison. `UNREACHABLE` : aucune route. `CAPACITY` : trop lourd pour tous les véhicules. `TIME` : impossible à l'heure voulue. `NO_ROOM` : véhicules déjà pleins.

`before` n'existe pas ici : un retrait et sa livraison peuvent aller à deux livreurs différents.

Limites : 20 véhicules, 80 arrêts, 100 positions différentes. Le calcul est écrit dans le projet, à partir de la matrice d'OSRM. Il donne une très bonne solution, pas toujours la meilleure possible.

Les trajets, matrices et tournées d'un livreur restent 5 minutes en cache, les isochrones 1 heure.

## Le trafic

Il n'y a **pas de trafic en temps réel** : aucune source libre n'existe. Trois outils permettent de s'en approcher.

**1. Heures de pointe.** `OAM_TRAFFIC_PROFILE=urban` allonge les durées en semaine, de 7 h 30 à 9 h 30 et de 17 h à 19 h 30, à l'heure du pays de départ : de 35 % pour les voitures et camions, de 15 % pour les motos et tricycles. C'est une moyenne, pas une mesure.

**2. Correction générale.** `OAM_ETA_FACTOR=1.2` allonge toutes les durées de 20 %.

**3. Vitesses de votre flotte.** Si vos véhicules mesurent leur vitesse, envoyez-la par morceau de route (100 000 au plus, de 1 à 150 km/h) :

```bash
curl -X POST http://localhost:3000/v1/admin/geo/routing/traffic-speeds \
  -H "Authorization: Bearer $OAM_ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"segments":[{"fromOsmNodeId":123456789,"toOsmNodeId":987654321,"speedKmh":18}],"refresh":true}'
```

`refresh` applique les vitesses sans tout recalculer : environ 40 s par mode pour le Mali. Une liste vide les retire. Ce qui manque encore : transformer les positions GPS brutes d'une application en vitesses par morceau de route.

L'API garde ces vitesses dans `data/traffic/traffic-overrides.csv` (une ligne `nœud départ,nœud arrivée,km/h` par morceau). Vous pouvez aussi déposer ce fichier vous-même, puis lancer `oam traffic`.

## La mise à jour des routes

`oam routing` prépare le réseau de tous les pays importés, réunis en un seul. Chaque moteur vérifie toutes les 15 secondes s'il y a une nouvelle version, l'essaie à part, puis bascule en quelques secondes. Si elle ne démarre pas, l'ancienne reste en service.
