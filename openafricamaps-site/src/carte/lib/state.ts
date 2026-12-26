import type { AvoidFeature, TransportMode } from '@openafricamaps/sdk';
import type { LatLng } from './geo';
import { FAVORITE_MARK, type Mark } from './marks';
import { createStore } from './store';
import type { NamedPoint } from './tables';
import { LANG, tr } from './i18n';

export interface Stop {
  id: string;
  name: string;
  point: LatLng | null;
}

export const newStop = (name = '', point: LatLng | null = null): Stop => ({ id: crypto.randomUUID?.() ?? `${Math.random()}`, name, point });

export const travelMode = createStore<{ mode: TransportMode }>({ mode: 'motorcycle' }, 'oam.mode');
/** Departure, steps, destination. Always at least two lines. */
export const trip = createStore<Stop[]>([newStop(), newStop()]);
export const tour = createStore<NamedPoint[]>([], 'oam.tour');
export type Favorite = NamedPoint & Mark & { placeId?: string };
export const favorites = createStore<Favorite[]>([], 'oam.favorites');
// Those kept before the colours existed have none.
if (favorites.get().some((item) => !item.color)) favorites.set((list) => list.map((item) => ({ ...FAVORITE_MARK, ...item })));

export const sameSpot = (a: NamedPoint, b: NamedPoint) =>
  a.location.latitude === b.location.latitude && a.location.longitude === b.location.longitude;
export const groupsOf = (marks: Mark[]) => [...new Set(marks.map((mark) => mark.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, LANG));

/** Groups taken off the map, by `markKey`. */
export const hiddenMarks = createStore<string[]>([], 'oam.hidden');
export const markKey = (kind: 'favorite' | 'place', group: string) => `${kind}:${group}`;
/** Last position given by the device; never sent anywhere but in requests. */
export const position = createStore<{ point: LatLng; accuracy: number } | null>(null);

export const MAX_TOUR = 50;
export const MAX_STOPS = 25;

export function goTo(target: NamedPoint): void {
  trip.set((stops) => [stops[0], ...stops.slice(1, -1), newStop(target.name, target.location)]);
}
export function leaveFrom(origin: NamedPoint): void {
  trip.set((stops) => [newStop(origin.name, origin.location), ...stops.slice(1)]);
}
export function addToTour(point: NamedPoint): boolean {
  if (tour.get().length >= MAX_TOUR) return false;
  tour.set((points) => [...points, point]);
  return true;
}

export function locate(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error(tr('This device does not give its position.', 'Cet appareil ne donne pas sa position.')));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { latitude: coords.latitude, longitude: coords.longitude };
        position.set({ point, accuracy: coords.accuracy });
        resolve(point);
      },
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? tr('Access to your position is refused. Allow it in the browser, or tap the map.', 'L\'accès à la position est refusé. Autorisez-le dans le navigateur, ou touchez la carte.')
              : tr('Your position cannot be found for now. Tap the map to choose a point.', 'Position introuvable pour l\'instant. Touchez la carte pour choisir un point.'),
          ),
        ),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
    );
  });
}

export interface TripOptions {
  avoid: AvoidFeature[];
  /** Local date and time, as a date field writes it; empty for now. */
  departure: string;
}
export const tripOptions = createStore<TripOptions>({ avoid: [], departure: '' });
