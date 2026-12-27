import 'server-only';
import { cache } from 'react';
import { TRANSIT_STOP } from '@/domain/categories';
import type { Place } from '@/domain/place';
import { fromLandmark } from '@/domain/spoken-address';
import { directory } from '@/sources/directory';
import { SourceUnavailable } from '@/sources/place-source';
import { addressOf, travelModes } from './geo';

const NEARBY_METERS = 600;
const LANDMARK_METERS = 250;

/** Le lieu, `hidden` s'il a été retiré, `down` si le service ne répond pas. */
export const findPlace = cache(async (id: string): Promise<Place | 'hidden' | 'down' | null> => {
  try {
    return await directory.get(id);
  } catch (error) {
    if (error instanceof SourceUnavailable) return 'down';
    throw error;
  }
});

const orNull = <T>(promise: Promise<T>): Promise<T | null> =>
  promise.catch((error: unknown) => {
    if (error instanceof SourceUnavailable) return null;
    throw error;
  });

/** Tout ce que la fiche montre autour du lieu. Rien ici n'est indispensable. */
export async function surroundings(place: Place) {
  const [address, around, modes] = await Promise.all([
    orNull(addressOf(place.position)),
    orNull(directory.list({ near: place.position, radiusMeters: NEARBY_METERS, limit: 30 })),
    orNull(travelModes()),
  ]);
  const others = (around?.places ?? []).filter((p) => p.id !== place.id && p.name !== place.name);
  const stop = others.find((p) => p.category === TRANSIT_STOP);
  const nearby = others.filter((p) => p.category !== TRANSIT_STOP);
  const landmark = nearby.find((p) => (p.distanceMeters ?? Infinity) <= LANDMARK_METERS);
  return {
    // Un repère donné par une personne vaut mieux qu'un repère calculé.
    landmark: place.landmark ?? (landmark ? fromLandmark(landmark, place.position) : (address?.human ?? null)),
    street: place.street ?? address?.street ?? null,
    locality: place.locality ?? address?.locality ?? null,
    area: place.area ?? address?.area ?? null,
    plusCode: address?.plusCode ?? null,
    stop: stop ?? null,
    nearby: nearby.slice(0, 6),
    modes: modes ?? [],
  };
}
