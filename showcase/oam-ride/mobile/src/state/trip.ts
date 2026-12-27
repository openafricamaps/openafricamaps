import type { Place, Point, VehicleKind } from '@contract';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/** Un bout du trajet : un point, et le nom que le client a choisi, s'il y en a un. */
export type End = Point & Partial<Pick<Place, 'landmark' | 'plusCode'>> & { name?: string | null };
export type EndName = 'pickup' | 'dropoff';

interface Trip {
  pickup: End | null;
  dropoff: End | null;
  /** Le client a choisi son départ ; sa position ne le déplace plus. */
  pickupChosen: boolean;
  /** Point que l'on est en train de poser sur la carte. */
  placing: EndName | null;
  kind: VehicleKind;
  note: string;
  set: (end: EndName, value: End) => void;
  /** Le départ suit le téléphone tant que le client n'en a pas choisi. */
  follow: (here: End) => void;
  place: (end: EndName | null) => void;
  choose: (kind: VehicleKind) => void;
  write: (note: string) => void;
  clear: () => void;
}

const EMPTY = { dropoff: null, pickup: null, pickupChosen: false, placing: null, note: '' };

export const useTrip = create<Trip>((set) => ({
  ...EMPTY,
  kind: 'moto',
  set: (end, value) =>
    set(end === 'pickup' ? { pickup: value, pickupChosen: true, placing: null } : { dropoff: value, placing: null }),
  follow: (here) => set((trip) => (trip.pickupChosen ? trip : { pickup: here })),
  place: (placing) => set({ placing }),
  choose: (kind) => set({ kind }),
  write: (note) => set({ note }),
  clear: () => set(EMPTY),
}));

/**
 * La course à l'écran. Elle y reste après l'arrivée, pour le reçu et la note,
 * même si l'application a été fermée entre-temps.
 */
interface Shown {
  id: string | null;
  owner: string | null;
  restore: (owner: string) => Promise<void>;
  show: (id: string) => void;
  hide: () => void;
}

export const useShown = create<Shown>((set, get) => ({
  id: null,
  owner: null,
  restore: async (owner) => {
    set({ owner, id: null });
    const id = await AsyncStorage.getItem(`shown:${owner}`).catch(() => null);
    if (id && get().owner === owner && !get().id) set({ id });
  },
  show: (id) => {
    if (get().id === id) return;
    set({ id });
    void AsyncStorage.setItem(`shown:${get().owner}`, id).catch(() => undefined);
  },
  hide: () => {
    set({ id: null });
    void AsyncStorage.removeItem(`shown:${get().owner}`).catch(() => undefined);
  },
}));
