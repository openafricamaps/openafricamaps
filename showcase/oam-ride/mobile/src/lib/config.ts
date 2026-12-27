import type { Point } from '@contract';
import { placeFromAddress } from './demo-place';

/** Lues à la construction (`EXPO_PUBLIC_…`) : rien de secret ici. */
const text = (value: string | undefined, name: string): string => {
  if (!value) throw new Error(`${name} manque : copiez mobile/.env.example dans mobile/.env.`);
  return value.replace(/\/+$/, '');
};

function point(value: string | undefined): Point | null {
  const [latitude, longitude] = (value ?? '').split(',').map(Number);
  return latitude && longitude ? { latitude, longitude } : null;
}

function secure(url: string): string {
  // En développement, le serveur est l'ordinateur d'à côté, sans certificat.
  if (!__DEV__ && url.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
    throw new Error(`Une application publiée n'appelle pas une adresse en http : ${url}`);
  }
  return url;
}

export const config = {
  apiUrl: secure(text(process.env.EXPO_PUBLIC_API_URL, 'EXPO_PUBLIC_API_URL')),
  oamUrl: secure(text(process.env.EXPO_PUBLIC_OAM_URL, 'EXPO_PUBLIC_OAM_URL')),
  oamKey: process.env.EXPO_PUBLIC_OAM_KEY ?? '',
  /** 0 : pas de conduite simulée. Sinon, sa vitesse par rapport à la réalité. */
  simulate: Math.min(4, Math.max(0, Number(process.env.EXPO_PUBLIC_SIMULATE) || 0)),
  demoPosition: process.env.EXPO_PUBLIC_DEMO_POSITION
    ? point(placeFromAddress() ?? process.env.EXPO_PUBLIC_DEMO_POSITION)
    : null,
};

/** Place de l'Indépendance : où s'ouvre la carte quand on ne sait rien. */
export const BAMAKO: Point = { latitude: 12.6457, longitude: -7.9995 };
