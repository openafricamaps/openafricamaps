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

/**
 * Un signalement dynamique (`Incident`, voir schema.prisma section
 * « SIGNALEMENTS ») confirmé sur ou près de ce tracé — accident, travaux,
 * obstacle, inondation, route bloquée.
 *
 * VOLONTAIREMENT UN AVERTISSEMENT, PAS UNE CONTRAINTE DE CALCUL — voir §18
 * de l'audit d'architecture d'origine : `RoutingService`
 * les ajoute APRÈS l'appel au moteur de routage, sans jamais modifier la
 * requête ni le tracé retourné. Un recalcul automatique évitant les routes
 * signalées est une étape ultérieure, pas celle-ci.
 */
export interface RouteWarning {
  incidentId: string;
  /** Slug d'`IncidentType` côté Prisma — chaîne libre ici pour ne pas faire fuir un id interne dans ce contrat déjà public. */
  kind: string;
  severity: string;
  location: RoutePoint;
  description: string | null;
}

/**
 * Une règle de circulation (fermeture, restriction de véhicule, virage
 * interdit) qui touche ce tracé, en vigueur maintenant ou qui le sera dans les
 * 24 h — « Route fermée à partir de 18 h ». Le tracé évite déjà ce qui est en
 * vigueur pour le véhicule demandé ; ceci prévient de ce qui va changer, ou de
 * ce qu'il n'a pas pu éviter (départ ou arrivée sur la route concernée).
 */
export interface RouteRestrictionWarning {
  ruleId: string;
  /** `IN_EFFECT` : en vigueur maintenant ; `STARTS_SOON` : commence dans les 24 h. */
  status: 'IN_EFFECT' | 'STARTS_SOON';
  /** Phrase prête à afficher ou à dire, heure de Bamako. */
  message: string;
  name: string;
  reason: string | null;
  /** `null` : tous les véhicules. */
  vehicles: string[] | null;
  /** Début de la prochaine période (`STARTS_SOON`), ISO 8601. */
  startsAt: string | null;
  /** Fin de la période en cours (`IN_EFFECT`), ISO 8601 ; `null` si aucune dans les 24 h. */
  endsAt: string | null;
  location: RoutePoint;
}

export interface Route {
  distanceMeters: number;
  durationSeconds: number;
  /** GeoJSON LineString — coordonnées en [longitude, latitude], norme oblige. */
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  legs: RouteLeg[];
  /**
   * Incidents confirmés le long de ce tracé — posé par `RoutingService`
   * APRÈS l'appel au moteur, sur chaque requête (jamais mis en cache avec le
   * reste de l'itinéraire : les incidents changent plus vite qu'un tracé).
   * `[]` quand la recherche a eu lieu et n'a rien trouvé ; `undefined`
   * seulement pour un `Route` construit ailleurs que par `RoutingService`
   * (tests, autres appelants directs d'un `RoutingProvider`).
   */
  warnings?: RouteWarning[];
  /** Règles de circulation touchant ce tracé — voir [RouteRestrictionWarning]. */
  restrictions?: RouteRestrictionWarning[];
}

export interface RouteResult {
  routes: Route[];
  /** Moteur ayant produit le résultat. Informatif, jamais contractuel. */
  engine: string;
  /** Absent quand le moteur du mode demandé a répondu. */
  modeFallback?: ModeFallback;
}
