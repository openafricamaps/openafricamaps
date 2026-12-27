import type { Point } from '@contract';
import * as Location from 'expo-location';
import { useEffect } from 'react';
import { create } from 'zustand';
import { config } from './config';

export interface Fix extends Point {
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  at: number;
}

export type LocationState =
  /** On ne sait pas encore. */
  | 'asking'
  | 'on'
  /** Refusée : l'écran propose de poser le point à la main. */
  | 'denied'
  /** Permise, mais le téléphone ne trouve rien. */
  | 'unavailable';

interface Here {
  state: LocationState;
  fix: Fix | null;
  /** Position de démonstration, écrite dans la configuration. */
  demo: boolean;
  /** Conduite simulée en cours : le GPS est ignoré. */
  simulated: boolean;
}

export const useHere = create<Here>(() => ({
  state: 'asking',
  fix: null,
  demo: false,
  simulated: false,
}));

/** Une position, d'où qu'elle vienne. Le GPS se tait pendant une conduite simulée. */
const receive = (location: Location.LocationObject) => {
  if (!useHere.getState().simulated) useHere.setState({ state: 'on', fix: toFix(location) });
};

const toFix = ({ coords, timestamp }: Location.LocationObject): Fix => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  // Immobile, un téléphone donne un cap au hasard, ou -1.
  heading: coords.heading !== null && coords.heading >= 0 && (coords.speed ?? 0) > 1 ? coords.heading : null,
  speed: coords.speed !== null && coords.speed >= 0 ? coords.speed : null,
  accuracy: coords.accuracy,
  at: Math.round(timestamp),
});

let watch: Location.LocationSubscription | null = null;
let users = 0;

async function start(precise: boolean): Promise<void> {
  if (config.demoPosition) {
    // Une conduite simulée a pu l'avoir déplacée : on repart d'où elle est.
    useHere.setState({
      state: 'on',
      demo: true,
      fix: useHere.getState().fix ?? { ...config.demoPosition, heading: null, speed: 0, accuracy: 10, at: Date.now() },
    });
    return;
  }
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) {
      useHere.setState({ state: 'denied', fix: null });
      return;
    }
    const known = await Location.getLastKnownPositionAsync().catch(() => null);
    if (known && !useHere.getState().fix) receive(known);
    watch?.remove();
    watch = await Location.watchPositionAsync(
      {
        accuracy: precise ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced,
        distanceInterval: precise ? 3 : 15,
        timeInterval: precise ? 1_000 : 5_000,
      },
      receive,
      () => useHere.setState((before) => (before.fix ? before : { ...before, state: 'unavailable' })),
    );
    if (users === 0) stop();
  } catch {
    useHere.setState((before) => (before.fix ? before : { ...before, state: 'unavailable' }));
  }
}

function stop(): void {
  watch?.remove();
  watch = null;
}

export const retryLocation = () => start(false);

/** Suit la position tant qu'un écran s'en sert, au premier plan seulement. */
export function useLocation({ precise = false }: { precise?: boolean } = {}): Here {
  useEffect(() => {
    users += 1;
    void start(precise);
    return () => {
      users -= 1;
      if (users === 0) stop();
    };
  }, [precise]);
  return useHere();
}
