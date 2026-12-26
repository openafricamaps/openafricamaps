import { RoutePoint } from './route-point.types';

export type ManeuverImportance = 'critical' | 'important' | 'normal' | 'low';

export interface ManeuverLandmark {
  id: string;
  name: string;
  category: string | null;
  /** Distance entre le repère et le carrefour. */
  distanceMeters: number;
  /** On tourne après l'avoir dépassé, juste avant lui, ou à sa hauteur. */
  position: 'after' | 'before' | 'at';
}

export interface RouteManeuver {
  /** Type normalisé OpenAfricaMaps, jamais le type brut du moteur. */
  type:
    | 'depart'
    | 'turn'
    | 'roundabout'
    | 'fork'
    | 'merge'
    | 'ramp'
    | 'continue'
    | 'arrive';
  modifier?:
    | 'left'
    | 'right'
    | 'slight left'
    | 'slight right'
    | 'sharp left'
    | 'sharp right'
    | 'straight'
    | 'uturn';
  /** Numéro de sortie du rond-point, 1-indexé. */
  exit?: number;
  streetName: string | null;
  /** Distance à parcourir AVANT d'exécuter cette manœuvre. */
  distanceMeters: number;
  durationSeconds: number;
  location: RoutePoint;
  importance: ManeuverImportance;
  /**
   * Repère visible au carrefour, posé par `/navigation` sur les virages sans
   * nom de rue : « après Pharmacie X » se comprend là où « à droite » hésite.
   */
  landmark?: ManeuverLandmark;
  /** Seconde action, quand deux virages sont trop rapprochés pour être séparés. */
  secondary?: Pick<RouteManeuver, 'type' | 'modifier' | 'streetName'>;

  /**
   * Cap juste AVANT la manœuvre, en degrés (0-359, 0 = nord). `undefined` quand
   * le moteur ne le fournit pas — jamais 0 par défaut, qui désignerait le nord
   * et mentirait sur une direction inconnue.
   */
  bearingBefore?: number;
  /** Cap juste APRÈS la manœuvre — la direction dans laquelle repartir. */
  bearingAfter?: number;

  /**
   * Carrefours traversés en exécutant CETTE manœuvre, jusqu'à la suivante —
   * pas seulement celui de la manœuvre elle-même. `undefined` quand le moteur
   * n'en signale aucun, plutôt qu'un tableau vide qui laisserait croire à une
   * ligne droite sans le moindre croisement.
   */
  intersections?: RouteIntersection[];
}

export interface RouteLane {
  /**
   * Directions signalées sur cette voie, ex. `["left", "through"]`. Vocabulaire
   * OSRM déjà fermé et documenté (voir la spec `driving_side`/lane guidance) :
   * conservé tel quel plutôt que retraduit, un développeur qui en a déjà lu la
   * doc ailleurs n'a rien de nouveau à apprendre.
   */
  indications: string[];
  /** Vrai si suivre cette voie mène bien à la direction empruntée à ce carrefour. */
  valid: boolean;
}

export interface RouteIntersection {
  location: RoutePoint;
  /**
   * Directions rencontrées à ce carrefour, en degrés — chaque route qui s'y
   * croise, la sienne comprise.
   */
  bearings: number[];
  /** Voies de circulation, quand la voirie les signale (marquage `turn:lanes` OSM). */
  lanes?: RouteLane[];
}
