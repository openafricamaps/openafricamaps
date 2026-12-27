import type { Ride } from '@contract';
import { useNavigation, type Navigation, type NavigationRouteClient } from '@openafricamaps/react-native';
import { formatCoordinate } from '@openafricamaps/sdk';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api } from '@/state/session';
import { distance } from './format';
import { useHere } from './location';
import { orderOf } from './orders';

/**
 * Le client que `useNavigation` interroge. Il passe par notre serveur : la clé
 * publique de l'application n'a pas le droit de demander des trajets.
 */
const guide: NavigationRouteClient = {
  navigation: ({ from, to, mode, destinationName }) =>
    api.get('/driver/navigation', {
      from: formatCoordinate(from),
      to: formatCoordinate(to),
      mode,
      destinationName,
    }),
};

/** La voix du guidage. Coupée ou non, elle le reste d'une course à l'autre. */
export const useVoice = create<{ on: boolean; toggle: () => void }>((set) => ({
  on: true,
  toggle: () =>
    set(({ on }) => {
      if (on) void Speech.stop();
      return { on: !on };
    }),
}));

export function say(text: string): void {
  if (!useVoice.getState().on) return;
  Speech.speak(text, { language: 'fr-FR' });
}

export interface Guidance extends Navigation {
  /** Le trajet n'a pas pu être demandé. */
  failed: boolean;
  retry: () => void;
}

/** Guide le chauffeur vers le client, puis vers la destination. */
export function useGuidance(ride: Ride | null): Guidance {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const navigation = useNavigation(guide, {
    onAnnouncement: ({ stage, text, distanceMeters, maneuver }) => {
      // Sans texte, le SDK demande de se taire ; l'arrivée a sa propre phrase.
      if (!text || maneuver.type === 'arrive') return;
      const order = orderOf(maneuver, 'votre destination');
      say(stage === 'now' ? order : `Dans ${spoken(distanceMeters)}, ${lower(order)}`);
    },
    onOffRoute: () => say('Vous avez quitté le trajet. Je cherche un autre chemin.'),
    onArrival: () => say('Vous êtes arrivé.'),
  });
  const { start, stop, updatePosition } = navigation;

  const heading = ride?.status === 'assigned' ? 'pickup' : ride?.status === 'in_progress' ? 'dropoff' : null;
  const goal = ride && heading ? ride[heading] : null;
  const leg = goal ? `${ride!.id}:${heading}` : null;
  const target = useRef(goal);
  useEffect(() => {
    target.current = goal;
  });

  useEffect(() => {
    const to = target.current;
    if (!leg || !to || !ride) return undefined;
    let current = true;
    let began = false;
    setFailed(false);
    // La première position fait partir le guidage ; les suivantes le nourrissent.
    const begin = () => {
      const { fix } = useHere.getState();
      if (began || !fix) return;
      began = true;
      start({
        from: { latitude: fix.latitude, longitude: fix.longitude },
        destination: { latitude: to.latitude, longitude: to.longitude },
        mode: ride.kind === 'moto' ? 'motorcycle' : 'driving',
        lang: 'fr',
        // Un repère est souvent à l'intérieur d'une cour : 25 m seraient trop peu.
        arrivalRadiusMeters: 35,
      }).catch(() => {
        if (current) setFailed(true);
      });
    };
    begin();
    const unsubscribe = useHere.subscribe(({ fix }) => {
      begin();
      if (fix) updatePosition(fix.latitude, fix.longitude, fix.heading, fix.speed);
    });
    return () => {
      current = false;
      unsubscribe();
      stop();
    };
    // Une étape de la course fait un guidage ; le reste de `ride` n'y change rien.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leg, attempt, start, stop, updatePosition]);

  const retry = useCallback(() => setAttempt((before) => before + 1), []);
  return { ...navigation, failed, retry };
}

const lower = (text: string) => text.charAt(0).toLocaleLowerCase('fr') + text.slice(1);
const spoken = (meters: number) =>
  meters >= 1_000
    ? distance(meters).replace('km', 'kilomètres')
    : `${Math.max(10, Math.round(meters / 10) * 10)} mètres`;
