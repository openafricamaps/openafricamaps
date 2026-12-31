# OpenAfricaMaps SDK for React Native

> Toute l’API, une carte, un champ de recherche, le guidage et les cartes hors ligne, pour Android et iOS.

## Installer

```bash
npm install @openafricamaps/react-native @maplibre/maplibre-react-native

# Only for offline maps
npm install react-native-blob-util @op-engineering/op-sqlite
```

| | React Native | Modules natifs |
| :--- | :--- | :--- |
| API, carte, champ de recherche, guidage | 0.80 ou plus | `@maplibre/maplibre-react-native` 11.5 ou plus |
| Cartes hors ligne | 0.84 ou plus | `react-native-blob-util` 1.2, `@op-engineering/op-sqlite` 19 ou plus |

Avec Expo, utilisez un « development build » : Expo Go n’a pas ces modules natifs. Ajoutez les plugins dans `app.json` :

```json
"plugins": ["@maplibre/maplibre-react-native", "react-native-blob-util"]
```

Pour les cartes hors ligne, ajoutez ceci au `package.json` de votre application, puis reconstruisez-la :

```json
"op-sqlite": { "fts5": true, "rtree": true }
```

Une application publiée refuse les adresses en `http://` : utilisez `https`.

## Appeler l’API

```ts
import { OamApiError, OamClient } from '@openafricamaps/react-native';

const oam = new OamClient({ baseUrl: 'https://cartes.exemple.org', apiKey: 'votre-cle-publique' });

try {
  const places = await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028] });
  const trip = await oam.directions({
    from: [12.6392, -8.0028],
    to: places.data[0].location,
    mode: 'motorcycle',
  });
  console.log(trip.data.routes[0].durationSeconds);
} catch (error) {
  if (error instanceof OamApiError) console.log(error.code, error.requestId);
}
```

Ce paquet contient tout le [SDK for JavaScript](/docs/javascript) : un seul import suffit. Voir [les méthodes](/docs/sdks#les-methodes). Sans réseau, `fetch` lance une `TypeError`.

## Afficher la carte

```tsx
import { OamMap, type OamMapController } from '@openafricamaps/react-native';

const map = useRef<OamMapController>(null);

<OamMap
  ref={map}
  client={oam}
  center={[12.6392, -8.0028]}
  theme="dark"
  lang="fr"
  markers={places.map((place) => ({ id: place.id, point: place.location, label: place.name }))}
  lines={[{ id: 'trajet', points: route.geometry }]}
  position={position}
  onReady={(controller) => void controller.fit(route.geometry)}
  onMarkerPress={(marker) => console.log(marker.id)}
/>
```

- La carte prend la place laissée par son parent, qui doit avoir une hauteur.
- Changez les props pour changer ce qu’elle montre. Pour la déplacer, utilisez le contrôleur : `moveTo`, `fit`, `zoomBy`, `visibleBounds`.
- `zones` dessine des surfaces : elle accepte telle quelle la `geometry` d’une isochrone ou d’une limite.
- La carte ne lit pas le GPS : donnez-lui la `position` obtenue par votre application.
- Les crédits doivent rester visibles. Déplacez-les avec `creditsStyle`, ou mettez `showCredits={false}` et placez `OamCredits` vous-même.

### Mettre une icône sur un repère

```tsx
<OamMap
  client={oam}
  center={[12.6392, -8.0028]}
  markers={[
    { id: 'moto', point: [12.65, -8.0], label: 'Awa', color: '#0f766e', icon: 'motorcycle' },
    { id: 'shop', point: [12.64, -8.01], icon: { source: require('./logo.png'), size: 48 } },
  ]}
/>
```

Les noms sont `motorcycle`, `bicycle`, `car`, `bus`, `truck`, `shop`, `market`, `restaurant`, `hotel`, `home`, `pharmacy`, `hospital`, `school`, `bank`, `fuel`, `garage`, `package`, `person`, `flag`, `star`. L’icône se dessine dans le rond, qui garde la couleur choisie avec `color`.

Votre propre image prend la place du rond. `size` est son plus grand côté, 40 par défaut. Le rond reste affiché pendant le chargement, ou si l’image est illisible.

## Poser un champ de recherche

```tsx
<OamSearchField
  client={oam}
  near={position}
  country="ml"
  onSelect={(choice) => void map.current?.moveTo(choice.point)}
/>

<OamPlacesList places={places} openLabel="Ouvert" closedLabel="Fermé" onPress={(place) => console.log(place.name)} />
```

Pour un champ à vous, `useOamSuggestions(oam, text, { near })` donne les mêmes propositions.

## Guider un conducteur

```tsx
const { state, route, start, stop, updatePosition } = useNavigation(oam, {
  onAnnouncement: ({ text }) => text && speak(text), // à faire dire par le téléphone
  onArrival: () => console.log('OK'),
});

await start({ from: [12.6392, -8.0028], destination: [12.65, -7.98], mode: 'motorcycle', lang: 'fr' });

// Pour chaque position du GPS : cap en degrés, vitesse en mètres par seconde.
updatePosition(latitude, longitude, heading, speed);
```

`state` contient les distances, la prochaine manœuvre et l’heure d’arrivée. Le guidage s’arrête à la fermeture de l’écran : pour le garder d’un écran à l’autre, utilisez `NavigationSession`, avec les règles du [SDK for JavaScript](/docs/javascript#guider-un-conducteur). `RouteDrive` avance le long d’un trajet sans GPS, pour tout essayer à votre bureau.

## Travailler sans réseau

Une zone contient la carte et la recherche ; un nouveau trajet demande toujours le réseau. Celui qui gère le service [prépare les zones](/docs/hors-ligne#preparer-une-zone).

```tsx
import { OfflineMaps } from '@openafricamaps/react-native/offline';

const maps = new OfflineMaps(oam);

// Une fois, avec du réseau.
const [pack] = (await oam.offlinePacks()).data;
await maps.download(pack, { lang: 'fr', onProgress: (done) => console.log(done) });

// Ensuite, sans réseau.
const [area] = await maps.installed();
const streets = await area.search('hopital gab', { near: position });
const pharmacies = await area.nearby(position, { category: 'pharmacie' });

<OamMap client={oam} center={area.center} mapStyle={area.style()} />;
<OamSearchField client={oam} onSelect={(choice) => console.log(choice.point)} fallback={area.suggest} />;
```

- Un téléchargement coupé reprend où il s’était arrêté quand vous rappelez `download()`, même après la fermeture de l’application. Chaque fichier est comparé à son empreinte.
- `area.isOlderThan(pack)` dit s’il faut télécharger à nouveau.
- Appelez `area.close()` avant `maps.delete(id)`.

## Ce qui est testé

Les composants, les téléchargements, le guidage et la recherche hors ligne ont des tests automatiques, et l’exemple est assemblé pour Android et iOS. La carte et un trajet ont été vus sur un téléphone Android, dans l’application d’exemple OAM-Ride, faite avec Expo. Le guidage sur la route et les cartes hors ligne n’ont pas encore été essayés sur un téléphone, et rien n’a tourné sur un iPhone.
