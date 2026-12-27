import type { Line, Point, VehicleKind } from '@contract';
import type { Ref } from 'react';

/** Ce que la carte cadre. Il ne s'applique qu'à son changement : le doigt garde la main. */
export type MapView =
  /** Montre tout. */
  | { fit: readonly Point[] | Line }
  /** Suit un point, cap en haut si `heading` est donné. */
  | { follow: Point; heading?: number | null; zoom?: number };

export interface MapVehicle {
  point: Point;
  heading: number | null;
  kind: VehicleKind;
}

export interface RideMapController {
  moveTo: (point: Point, zoom?: number) => void;
  /** Milieu de la carte, pour poser un point ; null si elle n'est pas prête. */
  center: () => Promise<Point | null>;
}

/**
 * La carte de l'application, la même sur un téléphone et sur le web. Deux
 * fichiers la dessinent : `RideMap.native.tsx` et `RideMap.web.tsx`.
 */
export interface RideMapProps {
  /** Où elle s'ouvre. */
  center: Point;
  zoom?: number;
  view?: MapView | null;
  /** Trajet de la course. */
  route?: Line | null;
  /** Chemin du chauffeur jusqu'au client. */
  approach?: Line | null;
  pickup?: Point | null;
  dropoff?: Point | null;
  vehicle?: MapVehicle | null;
  /** Position de la personne. */
  me?: Point | null;
  onPress?: (point: Point) => void;
  /** Elle a déplacé la carte : on arrête de la suivre. */
  onUserMove?: () => void;
  /** Style enregistré, pour une carte sans réseau. */
  offlineStyle?: string | null;
  ref?: Ref<RideMapController>;
}
