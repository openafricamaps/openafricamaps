import type { Position } from '@/domain/place';

export type LocateProblem = 'denied' | 'unavailable' | 'timeout';

export const LOCATE_TEXT: Record<LocateProblem, { title: string; help: string }> = {
  denied: {
    title: 'Position refusée',
    help: 'Autorisez la position dans les réglages du navigateur, ou cherchez un quartier.',
  },
  unavailable: {
    title: 'Position introuvable',
    help: 'Votre appareil ne donne pas de position. Cherchez un quartier.',
  },
  timeout: {
    title: 'Position trop longue à venir',
    help: 'Réessayez dehors, ou cherchez un quartier.',
  },
};

export class LocateFailure extends Error {
  constructor(readonly kind: LocateProblem) {
    super(kind);
    this.name = 'LocateFailure';
  }
}

/** Une position, une fois, à la demande de la personne. */
export function locate(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new LocateFailure('unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) =>
        reject(new LocateFailure(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
