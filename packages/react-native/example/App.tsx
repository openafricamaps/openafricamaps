/**
 * Search, route, guidance without a GPS, and the same map without a network.
 * Copy this file into an app that has the native modules of the README.
 */
import {
  OamClient,
  OamMap,
  OamSearchField,
  RouteDrive,
  useNavigation,
  type OamMapController,
  type OamSuggestion,
} from '@openafricamaps/react-native';
import {
  OfflineMaps,
  type OfflineArea,
} from '@openafricamaps/react-native/offline';
import { useEffect, useRef, useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';

// 10.0.2.2 is the computer, seen from the Android emulator.
const oam = new OamClient({ baseUrl: 'http://10.0.2.2:3000' });
const offline = new OfflineMaps(oam);
const HOME = [12.6392, -8.0028] as const;

export function App() {
  const map = useRef<OamMapController>(null);
  const [message, setMessage] = useState('');
  const [area, setArea] = useState<OfflineArea | null>(null);
  const [withoutNetwork, setWithoutNetwork] = useState(false);
  const failed = (error: unknown) => setMessage(String(error));

  const { state, route, start, stop, updatePosition } = useNavigation(oam, {
    onAnnouncement: ({ text, distanceMeters }) =>
      setMessage(`${distanceMeters} m: ${text ?? ''}`),
    onArrival: () => setMessage('Arrived'),
  });

  useEffect(() => {
    offline.installed().then(([first]) => setArea(first ?? null), failed);
  }, []);

  // Drives along the route at 50 km/h, instead of a GPS.
  useEffect(() => {
    if (!route) return undefined;
    const drive = new RouteDrive(route.geometry);
    let meters = 0;
    const timer = setInterval(() => {
      meters += 14;
      const { point, heading } = drive.at(meters);
      updatePosition(point.latitude, point.longitude, heading, 14);
      if (meters > drive.lengthMeters) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [route, updatePosition]);

  const go = async ({ point }: OamSuggestion) => {
    await start({ from: HOME, destination: point, mode: 'motorcycle' });
    await map.current?.fit([HOME, point]);
  };
  const download = async () => {
    const [pack] = (await oam.offlinePacks()).data;
    if (!pack) return setMessage('This server has no offline pack.');
    const onProgress = (done: number) =>
      setMessage(`${Math.round(done * 100)} %`);
    setArea(await offline.download(pack, { onProgress }));
  };

  return (
    <View style={styles.screen}>
      <OamSearchField
        client={oam}
        near={HOME}
        fallback={area?.suggest}
        placeholder="Where to?"
        onSelect={(choice) => void go(choice).catch(failed)}
      />
      <OamMap
        ref={map}
        client={oam}
        center={HOME}
        mapStyle={withoutNetwork ? area?.style() : undefined}
        lines={route ? [{ id: 'route', points: route.geometry }] : []}
        position={state?.position ?? HOME}
      />
      <Text>{message}</Text>
      {state ? <Button title="Stop" onPress={stop} /> : null}
      <Button
        title={area ? 'Offline map' : 'Download the area'}
        onPress={() =>
          area
            ? setWithoutNetwork((before) => !before)
            : void download().catch(failed)
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingVertical: 48 },
});
