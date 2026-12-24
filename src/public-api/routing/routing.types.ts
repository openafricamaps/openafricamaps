import { RouteManeuver } from './route-maneuver.types';
import type { RoutePoint } from './route-point.types';

export type { RoutePoint } from './route-point.types';

/**
 * Contrat de routage de OpenAfricaMaps.
 *
 * RÈGLE À GRAVER — aucun type propre à un moteur (OsrmStep, ValhallaLeg,
 * GraphHopperPath) ne franchit jamais cette frontière. Le contrat public est
 * `RouteResult`, et lui seul.
 *
 * C'est ce qui permet de remplacer OSRM par Valhalla demain sans qu'une seule
 * ligne du code d'un développeur externe ne change : il dépend de OpenAfricaMaps, pas de
 * la technologie derrière OpenAfricaMaps.
 */

/**
 * Modes served by OpenAfricaMaps routing providers.
 */
export type TransportMode =
  'driving' | 'motorcycle' | 'tricycle' | 'truck' | 'walking' | 'cycling';

/**
 * Le moteur du mode demandé n'a pas servi (non installé, ou en panne) : le
 * résultat vient du réseau voiture. Un camion ou un tricycle peut donc y être
 * envoyé sur une route interdite ou trop étroite pour lui.
 */
export interface ModeFallback {
  requested: TransportMode;
  used: TransportMode;
  message: string;
}

export type AvoidFeature = 'tolls' | 'ferries' | 'highways' | 'unpaved';

export interface RouteRequest {
  waypoints: RoutePoint[];
  mode: TransportMode;
  alternatives?: boolean;
  language?: string;
  avoid?: AvoidFeature[];
  departureTime?: Date;
  /**
   * Fuseau IANA du point de départ, posé par `RoutingService` : les heures de
   * pointe se lisent à l'heure LOCALE. Absent, le calcul se fait en UTC.
   */
  timezone?: string;
}

export interface RouteLeg {
  distanceMeters: number;
  durationSeconds: number;
  maneuvers: RouteManeuver[];
}

export interface Route {
  distanceMeters: number;
  durationSeconds: number;
  /** GeoJSON LineString — coordonnées en [longitude, latitude], norme oblige. */
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  legs: RouteLeg[];
}

export interface RouteResult {
  routes: Route[];
  /** Moteur ayant produit le résultat. Informatif, jamais contractuel. */
  engine: string;
  /** Absent quand le moteur du mode demandé a répondu. */
  modeFallback?: ModeFallback;
}
