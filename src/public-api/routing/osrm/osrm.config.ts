import type { TransportMode } from '../routing.types';

export const PROFILE_BY_MODE: Record<TransportMode, string> = {
  driving: 'driving',
  motorcycle: 'driving',
  tricycle: 'driving',
  truck: 'driving',
};

/**
 * Vitesses urbaines réalistes (km/h) pour l'Afrique de l'Ouest.
 *
 * Les durées renvoyées par OSRM sont calibrées sur des réseaux européens et
 * surestiment nettement la vitesse à Bamako. Cette correction reprend celle
 * déjà appliquée côté client, et la centralise ici pour que TOUS les
 * consommateurs de l'API en bénéficient, pas seulement l'application OpenAfricaMaps.
 */
export const SPEED_KMH: Record<TransportMode, number> = {
  driving: 28,
  motorcycle: 35,
  /** Tricycle à moteur, souvent chargé : plus lent que la voiture en ville. */
  tricycle: 22,
  /** Poids lourd : le plus lent en ville (gabarit, démarrages, carrefours). */
  truck: 20,
};

/** En deçà, une manœuvre de simple continuité est absorbée. */
export const MICRO_MANEUVER_MAX_METERS = 25;
/** En deçà, deux virages opposés deviennent une instruction combinée. */
export const COMBINED_MANEUVER_MAX_METERS = 45;

export const REQUEST_TIMEOUT_MS = 8000;

/** Instance OSRM locale de docker-compose.yml, construite depuis NOTRE graphe. */
export const DEFAULT_OSRM_URL = 'http://localhost:5001';

/**
 * Instances OSRM, dans l'ordre de bascule. `{profile}` est remplacé par le
 * profil quand une URL le porte.
 *
 * JAMAIS de repli vers les serveurs publics de démonstration : ils routent
 * sur la carte OSM, pas sur la nôtre — une correction OpenAfricaMaps validée n'y
 * existerait pas. Variable absente = instance locale.
 */
export function osrmBaseUrls(): string[] {
  return splitUrls(process.env.OSRM_BASE_URL) ?? [DEFAULT_OSRM_URL];
}

/** Instance OSRM du profil moto de docker-compose.yml (`osrm-moto`). */
export const DEFAULT_OSRM_MOTO_URL = 'http://localhost:5003';

/**
 * Instances OSRM du profil moto (`OSRM_MOTO_URL`) : ses fermetures et
 * restrictions « motos » ne sont pas celles des voitures. Variable absente :
 * aucune — les motos routent alors sur le profil voiture.
 */
export function osrmMotoUrls(): string[] {
  return splitUrls(process.env.OSRM_MOTO_URL) ?? [];
}

/** Instance OSRM du profil tricycle de docker-compose.yml (`osrm-tricycle`). */
export const DEFAULT_OSRM_TRICYCLE_URL = 'http://localhost:5004';

/**
 * Instances OSRM du profil tricycle (`OSRM_TRICYCLE_URL`) : ses vitesses, ses
 * pistes et ses restrictions « tricycles ». Variable absente : aucune — les
 * tricycles routent alors sur le profil voiture.
 */
export function osrmTricycleUrls(): string[] {
  return splitUrls(process.env.OSRM_TRICYCLE_URL) ?? [];
}

/** Instance OSRM du profil camion de docker-compose.yml (`osrm-truck`). */
export const DEFAULT_OSRM_TRUCK_URL = 'http://localhost:5005';

/**
 * Instances OSRM du profil camion (`OSRM_TRUCK_URL`) : ses vitesses, ses
 * virages et ses restrictions « camions ». Variable absente : aucune — les
 * camions routent alors sur le profil voiture.
 */
export function osrmTruckUrls(): string[] {
  return splitUrls(process.env.OSRM_TRUCK_URL) ?? [];
}

/**
 * Instances d'un mode, dans l'ordre de bascule : son profil d'abord (moto,
 * tricycle, camion), puis voiture en secours (un itinéraire sans ses règles plutôt
 * qu'aucun).
 */
export function osrmBaseUrlsFor(mode: TransportMode): string[] {
  if (mode === 'motorcycle') return [...osrmMotoUrls(), ...osrmBaseUrls()];
  if (mode === 'tricycle') return [...osrmTricycleUrls(), ...osrmBaseUrls()];
  if (mode === 'truck') return [...osrmTruckUrls(), ...osrmBaseUrls()];
  return osrmBaseUrls();
}

function splitUrls(raw: string | undefined): string[] | null {
  const urls = (raw ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  return urls.length > 0 ? urls : null;
}

/**
 * Durée corrigée pour l'Afrique de l'Ouest.
 *
 * Une seule formule pour les itinéraires ET les matrices : deux calculs
 * différents feraient dire à l'API deux durées incompatibles entre les mêmes
 * points.
 */
export function correctedSeconds(
  distanceMeters: number,
  mode: TransportMode,
): number {
  return Math.max(
    30,
    Math.round((distanceMeters / 1000 / SPEED_KMH[mode]) * 3600),
  );
}
