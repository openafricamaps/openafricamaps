/**
 * Format de réponse d'OSRM, tel que le moteur le renvoie.
 *
 * Aucun de ces types ne sort de `routing/osrm/` : le reste de l'API ne voit
 * que le contrat de `routing.types.ts`.
 */

export interface OsrmManeuver {
  type?: string;
  modifier?: string;
  exit?: number;
  location?: [number, number];
  bearing_before?: number;
  bearing_after?: number;
}

export interface OsrmLane {
  indications?: string[];
  valid?: boolean;
}

export interface OsrmIntersection {
  location?: [number, number];
  bearings?: number[];
  lanes?: OsrmLane[];
}

export interface OsrmStep {
  distance?: number;
  duration?: number;
  name?: string;
  maneuver?: OsrmManeuver;
  /**
   * Un par carrefour traversé le long de l'étape, le premier étant celui de la
   * manœuvre elle-même. Toujours présent quand `steps=true` est demandé — déjà
   * le cas ici — donc rien à changer côté requête pour l'obtenir.
   */
  intersections?: OsrmIntersection[];
}

export interface OsrmLeg {
  distance?: number;
  duration?: number;
  steps?: OsrmStep[];
}

export interface OsrmRoute {
  distance?: number;
  duration?: number;
  geometry?: { coordinates?: [number, number][] };
  legs?: OsrmLeg[];
}
