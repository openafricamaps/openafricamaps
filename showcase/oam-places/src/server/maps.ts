import 'server-only';
import { env } from '@/lib/env';

/** Ce que le navigateur doit savoir pour dessiner la carte. */
export interface MapsConfig {
  url: string;
  /** Clé publique : lisible par tous dans la page. */
  apiKey?: string;
}

export function mapsConfig(): MapsConfig {
  const { OAM_PUBLIC_URL, OAM_URL, OAM_PUBLIC_KEY } = env();
  return { url: OAM_PUBLIC_URL ?? OAM_URL, apiKey: OAM_PUBLIC_KEY };
}
