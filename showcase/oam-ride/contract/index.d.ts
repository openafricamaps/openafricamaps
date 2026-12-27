/**
 * Ce que l'API échange avec l'application et la console.
 *
 * Des types seulement : rien ici n'existe à l'exécution. L'API les remplit,
 * `mobile/` et `console/` les lisent. Les positions sont écrites
 * `{ latitude, longitude }`, comme dans le SDK d'OpenAfricaMaps.
 */

export interface Point {
  latitude: number;
  longitude: number;
}

/** GeoJSON : longitude d'abord, comme `route.geometry` du SDK. */
export interface Line {
  type: 'LineString';
  coordinates: [number, number][];
}

export type Role = 'client' | 'driver' | 'admin';
export type VehicleKind = 'moto' | 'car';

export type RideStatus =
  /** Des chauffeurs sont interrogés. */
  | 'searching'
  /** Un chauffeur a accepté et vient. */
  | 'assigned'
  /** Il attend le client au point de départ. */
  | 'arrived'
  /** Le client est à bord. */
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  /** Aucun chauffeur n'a répondu. */
  | 'unserved';

export type DriverReview = 'pending' | 'approved' | 'rejected' | 'suspended';

/** Un lieu dit à l'africaine : un nom, un repère, un Plus Code. */
export interface Place extends Point {
  /** « Bolibana », « Marché de Médine ». */
  label: string;
  /** « À 40 m au nord de Pharmacie X ». */
  landmark: string | null;
  plusCode: string | null;
}

export interface Session {
  accessToken: string;
  /** Moment où le jeton court expire, en millisecondes. */
  accessExpiresAt: number;
  refreshToken: string;
  user: Me;
}

export interface Me {
  id: string;
  role: Role;
  name: string;
  phone: string;
  demo: boolean;
}

export interface Vehicle {
  kind: VehicleKind;
  model: string;
  color: string;
  plate: string;
}

export interface FareRule {
  kind: VehicleKind;
  /** Francs CFA, sans décimales. */
  base: number;
  perKm: number;
  perMinute: number;
  minimum: number;
  /** Majoration de nuit, en pour cent. */
  nightPercent: number;
}

export interface FareLine {
  label: string;
  amount: number;
}

export interface Fare {
  amount: number;
  /** Ce que le client ne dépassera pas. */
  ceiling: number;
  night: boolean;
  lines: FareLine[];
}

export interface QuoteOption {
  /** À renvoyer pour commander. Le prix, lui, reste sur le serveur. */
  id: string;
  kind: VehicleKind;
  distanceMeters: number;
  durationSeconds: number;
  route: Line;
  fare: Fare;
  /** Temps d'approche du chauffeur le plus proche ; null si aucun n'est libre. */
  pickupSeconds: number | null;
  /** La moto a reçu un trajet de voiture, faute de moteur. */
  carRoute: boolean;
}

export interface Quote {
  pickup: Place;
  dropoff: Place;
  options: QuoteOption[];
  expiresAt: string;
}

export interface DriverCard {
  id: string;
  name: string;
  /** Pendant la course seulement. */
  phone: string | null;
  rating: number | null;
  ratingCount: number;
  vehicle: Vehicle;
  /** Piloté par `pnpm simulate` : l'interface l'écrit. */
  simulated: boolean;
}

export interface Position extends Point {
  heading: number | null;
  /** Mètres par seconde. */
  speed: number | null;
  /** ISO 8601. */
  at: string;
}

export interface Ride {
  id: string;
  /** Court, à dire au téléphone : « B4K7 ». */
  code: string;
  status: RideStatus;
  kind: VehicleKind;
  pickup: Place;
  dropoff: Place;
  note: string | null;
  distanceMeters: number;
  durationSeconds: number;
  route: Line;
  /** Prix annoncé à la commande. */
  estimate: number;
  ceiling: number;
  /** Prix à payer, connu à l'arrivée. */
  price: number | null;
  /** Distance roulée, recalée sur les routes. */
  drivenMeters: number | null;
  driver: DriverCard | null;
  /** Vu par le chauffeur et la console. */
  client: { id: string; name: string; phone: string | null } | null;
  /** Dernière position du chauffeur, pendant la course seulement. */
  driverPosition: Position | null;
  /** Temps d'approche estimé, en secondes. */
  pickupSeconds: number | null;
  /** Chauffeurs interrogés jusqu'ici. */
  asked: number;
  rating: { stars: number; comment: string | null } | null;
  cancelledBy: Role | null;
  cancelReason: string | null;
  demo: boolean;
  requestedAt: string;
  assignedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface RideSummary {
  id: string;
  code: string;
  status: RideStatus;
  kind: VehicleKind;
  from: string;
  to: string;
  amount: number;
  requestedAt: string;
  stars: number | null;
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

export interface Offer {
  id: string;
  rideId: string;
  kind: VehicleKind;
  pickup: Place;
  dropoff: Place;
  /** Trajet jusqu'au client. */
  approachMeters: number;
  approachSeconds: number;
  distanceMeters: number;
  durationSeconds: number;
  estimate: number;
  note: string | null;
  expiresAt: string;
}

export interface DriverProfile {
  review: DriverReview;
  reviewNote: string | null;
  licence: string;
  vehicle: Vehicle;
  online: boolean;
  rating: number | null;
  ratingCount: number;
  simulated: boolean;
}

export interface EarningsDay {
  /** Date de Bamako, « 2026-12-26 ». */
  day: string;
  amount: number;
  rides: number;
}

export interface Earnings {
  today: EarningsDay;
  week: { from: string; amount: number; rides: number; days: EarningsDay[] };
  rides: RideSummary[];
}

/** Messages du serveur vers un appareil. */
export interface ServerEvents {
  ride: (ride: Ride) => void;
  /** Position du chauffeur de la course en cours. */
  position: (event: { rideId: string; position: Position }) => void;
  offer: (offer: Offer) => void;
  offerClosed: (event: { id: string; reason: 'taken' | 'expired' | 'cancelled' }) => void;
  /** Le compte ou la validation a changé. */
  account: () => void;
  /** Console seulement. */
  fleet: (drivers: FleetDriver[]) => void;
}

export interface SentPosition extends Point {
  heading?: number | null;
  speed?: number | null;
  accuracy?: number | null;
  /** Heure de la mesure sur le téléphone, en millisecondes. */
  at: number;
}

export interface PositionBatch {
  /** Heure du téléphone à l'envoi : le serveur en déduit son décalage. */
  sentAt: number;
  points: SentPosition[];
}

/** Messages d'un appareil vers le serveur. */
export interface ClientEvents {
  /** Chauffeur seulement. La réponse dit combien de positions sont nouvelles. */
  positions: (
    batch: PositionBatch,
    done: (result: { ok: true; saved: number } | { ok: false; code: string }) => void,
  ) => void;
}

export interface FleetDriver {
  id: string;
  name: string;
  kind: VehicleKind;
  plate: string;
  simulated: boolean;
  position: Position;
  ride: { id: string; code: string; status: RideStatus } | null;
}

export interface AdminDriver {
  id: string;
  name: string;
  phone: string;
  review: DriverReview;
  reviewNote: string | null;
  licence: string;
  vehicle: Vehicle;
  online: boolean;
  rating: number | null;
  ratingCount: number;
  rides: number;
  earned: number;
  simulated: boolean;
  demo: boolean;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  role: Role;
  name: string;
  phone: string;
  suspended: boolean;
  demo: boolean;
  rides: number;
  createdAt: string;
}

export interface AdminRideRow extends RideSummary {
  client: string;
  driver: string | null;
  demo: boolean;
}

export interface AdminRide extends Ride {
  /** Positions relevées pendant la course. */
  track: Line | null;
  /** Les mêmes, recalées sur les routes par `mapMatching`. */
  matched: Line | null;
  fare: Fare;
  events: { status: RideStatus; at: string; by: string | null; note: string | null }[];
  offers: {
    driver: string;
    status: 'pending' | 'accepted' | 'declined' | 'expired' | 'withdrawn';
    approachSeconds: number;
    at: string;
  }[];
}

export interface Overview {
  /** Les données de démonstration sont comptées. */
  demo: boolean;
  now: {
    online: number;
    busy: number;
    searching: number;
    running: number;
    pendingDrivers: number;
  };
  today: { rides: number; completed: number; revenue: number };
}

export interface Stats {
  demo: boolean;
  from: string;
  to: string;
  totals: {
    requested: number;
    completed: number;
    cancelled: number;
    unserved: number;
    revenue: number;
    averagePrice: number | null;
    averageMeters: number | null;
    /** Entre la commande et l'arrivée au point de départ. */
    averageWaitSeconds: number | null;
    averageStars: number | null;
  };
  days: { day: string; completed: number; lost: number; revenue: number }[];
  /** Commandes par jour de la semaine (0 = lundi) et par heure. */
  hours: { weekday: number; hour: number; rides: number }[];
  kinds: { kind: VehicleKind; rides: number; revenue: number }[];
  areas: { name: string; rides: number }[];
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string | null;
  detail: Record<string, unknown> | null;
}

export interface ApiFailure {
  code: string;
  message: string;
  /** Champ refusé, quand il y en a un. */
  field?: string;
}
