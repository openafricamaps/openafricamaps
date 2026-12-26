# OpenAfricaMaps SDK for JavaScript

> Toute l’API, la carte, un champ d’adresse et le guidage, sans aucune dépendance.

## Installer

Navigateur ou Node.js 18 et plus. Le SDK n’est pas encore sur npm : construisez-le dans `sdks/sdk` avec `pnpm build:sdk`, puis installez le dossier.

```ts
import { OamClient } from '@openafricamaps/sdk';

const oam = new OamClient({
  baseUrl: 'https://cartes.exemple.org/v1',
  apiKey: 'votre-cle-publique',
  timeoutMs: 15_000, // valeur par défaut
  maxRetries: 2,     // pour les réponses 429 et 503
});
```

Une position s’écrit `[latitude, longitude]`, `{ latitude, longitude }` ou `'latitude,longitude'`. Chaque méthode répond `{ data, meta, attribution, requestId }`.

## Toutes les méthodes

| Famille | Méthodes |
| :--- | :--- |
| Maps | `mapStyles`, `mapMetadata`, `styleUrl`, `staticMapUrl`, `pmtilesUrl`, `offlinePacks`, `offlinePackDownloadUrl`, `offlinePackSearchUrl` |
| Routes | `directions`, `eta`, `navigation`, `matrix`, `optimize`, `optimizeFleet`, `isochrone`, `mapMatching`, `nearest` |
| Places | `places`, `place`, `categories`, `search`, `autocomplete`, `placesAlongRoute`, `aggregatePlaces`, `geocode`, `geocodeBatch`, `reverse`, `reverseBatch`, `encodePlusCode`, `decodePlusCode`, `validateAddress` |
| Regions | `countries`, `country`, `areas`, `area`, `localities`, `geofence`, `timeZone` |
| Service | `capabilities`, `health`, `legalUrl` |

Chaque méthode a son exemple dans la page de son API.

## Afficher la carte

Rien d’autre à installer : le moteur de la carte et ses styles sont dans le SDK. Le cadre doit avoir une hauteur.

```ts
import { OamMap } from '@openafricamaps/sdk/map';

// <div id="map" style="height: 400px"></div>
const map = new OamMap('#map', {
  client: oam,
  center: [12.6392, -8.0028], // latitude d’abord
  zoom: 13,
  theme: 'light',
  lang: 'fr',
});

map.setMarkers([{ id: 'boutique', point: [12.65, -8.0], label: 'Boutique' }]);
map.on('markerclick', (marker) => console.log(marker.id));
```

| Pour | Utilisez |
| :--- | :--- |
| Dessiner | `setMarkers`, `setLines`, `setZones`, `setPosition` : chaque appel remplace ce qu’il avait dessiné |
| Déplacer la vue | `moveTo`, `fit`, `zoomBy`, `visibleBounds` |
| Changer l’apparence | `setTheme`, `setLang` : vos dessins restent |
| Réagir, avec `map.on(…)` | `ready`, `click`, `longpress`, `markerclick`, `usermove`, `error` |
| Fermer | `destroy()` |

- La clé se lit dans la page : utilisez une clé publique. Elle ne part que vers votre serveur.
- Avec Next.js, créez la carte dans `useEffect` et appelez `destroy()` en sortant.
- Le clavier déplace la carte mais n’atteint pas les repères : montrez aussi les lieux dans une liste.

## Dessiner un trajet

```ts
const { data } = await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98], mode: 'motorcycle' });
const route = data.routes[0].geometry;

map.setLines([{ id: 'trajet', points: route }]);
await map.fit(route);
```

## Les crédits sur la carte

La carte affiche « © OpenStreetMap » pendant cinq secondes ou jusqu’au premier geste. Ensuite, seule l’icône OpenAfricaMaps reste : elle ouvre la page des mentions de votre serveur. Les licences des données l’exigent : ne la retirez pas.

## Utiliser votre propre MapLibre

Si votre page a déjà une carte MapLibre, gardez-la. Le SDK donne ses options et les crédits.

```ts
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createMapLibreOptions, createOamAttributionControl } from '@openafricamaps/sdk';

const map = new maplibregl.Map({
  container: 'map',
  center: [-8.0028, 12.6392], // longitude d’abord, pour MapLibre
  zoom: 12,
  ...createMapLibreOptions(oam, { style: 'light', lang: 'fr' }),
});
map.addControl(createOamAttributionControl(oam));
```

## Poser un champ d’adresse

Sans React ni autre bibliothèque. La fonction rend de quoi le retirer.

```ts
import { createAddressAutocomplete, renderPlacesList } from '@openafricamaps/sdk';

const input = document.querySelector<HTMLInputElement>('#adresse')!;
const remove = createAddressAutocomplete(input, oam, {
  at: [12.6392, -8.0028],
  limit: 5,
  onSelect: (found) => map.moveTo([found.latitude, found.longitude], { zoom: 16 }),
});

const { data } = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
renderPlacesList(document.querySelector<HTMLElement>('#lieux')!, data);
```

## Guider un conducteur

`NavigationSession` suit le véhicule. Vous lui donnez les positions du GPS, elle répond par des événements.

```ts
import { NavigationSession } from '@openafricamaps/sdk';

const session = new NavigationSession(oam, {
  destination: [12.65, -7.98],
  waypoints: [[12.6447, -7.9995]], // étapes, en option
  mode: 'motorcycle',
  lang: 'fr',
});

session.on('progress', (state) => console.log(state.remainingDistanceMeters));
session.on('announcement', ({ stage, distanceMeters, text }) => {
  if (!text) return;
  speechSynthesis.speak(new SpeechSynthesisUtterance(stage === 'now' ? text : `Dans ${distanceMeters} mètres, ${text}`));
});
session.on('arrival', () => navigator.geolocation.clearWatch(watch));

await session.start([12.6392, -8.0028]);
const watch = navigator.geolocation.watchPosition(({ coords }) =>
  session.updatePosition(coords.latitude, coords.longitude, coords.heading, coords.speed));
```

| Événement | Quand |
| :--- | :--- |
| `progress` | À chaque position acceptée |
| `announcement` | À 200 m, à 50 m et au moment de tourner |
| `maneuver` | La prochaine manœuvre a changé |
| `offroute` | Plus de 45 m à côté du trajet pendant 5 s |
| `rerouting`, `rerouted` | Un nouveau trajet est demandé, puis reçu |
| `waypoint`, `arrival` | Une étape ou l’arrivée est atteinte, à 25 m |
| `error` | Un problème ; le guidage continue |

Ces distances se règlent : `offRouteThresholdMeters`, `offRouteWindowMs`, `arrivalRadiusMeters`, `announcementDistances`, `autoReroute`.

Sans réseau, l’ancien trajet reste et la demande repart plus tard. Une position absurde est signalée et ignorée. `skipWaypoint()` saute une étape.

Prononcez `announcement.text`, jamais `instruction` : la distance de cette dernière se compte depuis la manœuvre d’avant.
