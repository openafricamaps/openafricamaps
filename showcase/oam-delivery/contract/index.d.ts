/**
 * Ce que l'API échange avec la console et l'application.
 *
 * Des types seulement : rien ici n'existe à l'exécution. `console/` les lit tels
 * quels ; `mobile/lib/data/models/` en est la version Dart. Les positions sont
 * écrites `{ latitude, longitude }`, comme dans les SDK d'OpenAfricaMaps, et les
 * montants sont des francs CFA entiers.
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

export interface Polygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export type Role = 'client' | 'courier' | 'merchant' | 'admin';
export type Review = 'pending' | 'approved' | 'refused';
export type VehicleKind = 'moto' | 'tricycle' | 'car' | 'truck';

/** Un repas ou des courses, un colis d'un point à un autre, une marchandise. */
export type OrderKind = 'shop' | 'parcel' | 'goods';

/** Ce que ça pèse, dit avec des mots : personne n'a de balance. */
export type SizeClass = 'small' | 'medium' | 'large' | 'bulky' | 'freight';

export type OrderStatus =
  /** Le commerce n'a pas encore répondu. */
  | 'placed'
  | 'preparing'
  /** Prêt à partir. Un colis commence ici. */
  | 'ready'
  /** Entre les mains du livreur. */
  | 'on_the_way'
  | 'delivered'
  /** Le commerce a dit non, ou n'a pas répondu à temps. */
  | 'refused'
  | 'cancelled'
  /** Personne à l'arrivée : la commande est repartie. */
  | 'returned';

export type CourierSearch = 'idle' | 'searching' | 'found' | 'none';

export type ShopKind = 'restaurant' | 'bakery' | 'grocery' | 'market' | 'hardware';

/** Une illustration du projet, posée dans sa cuvette. Voir `design/`. */
export type Motif =
  | 'rice'
  | 'to'
  | 'grill'
  | 'fish'
  | 'attieke'
  | 'stew'
  | 'bread'
  | 'cake'
  | 'juice'
  | 'milk'
  | 'eggs'
  | 'tomato'
  | 'onion'
  | 'mango'
  | 'plantain'
  | 'greens'
  | 'sack'
  | 'oil'
  | 'soap'
  | 'cement'
  | 'tools'
  | 'parcel';

/** Un lieu dit à l'africaine : un nom, un repère, un Plus Code. */
export interface Place extends Point {
  /** Le nom choisi par la personne, ou à défaut le quartier. */
  label: string;
  /** Le quartier. */
  area: string;
  landmark: string | null;
  plusCode: string | null;
}

export interface Me {
  id: string;
  role: Role;
  name: string;
  phone: string;
  demo: boolean;
}

export interface Session {
  accessToken: string;
  /** Moment où le jeton court expire, en millisecondes. */
  accessExpiresAt: number;
  refreshToken: string;
  user: Me;
}

/** Heures « 08:00 ». Une fermeture plus petite que l'ouverture tombe le lendemain. */
export interface OpenSpan {
  from: string;
  to: string;
}
/** Sept jours, du lundi au dimanche. Un jour vide est fermé. */
export type Hours = OpenSpan[][];

export interface ShopCard {
  id: string;
  name: string;
  kind: ShopKind;
  motif: Motif;
  description: string | null;
  place: Place;
  open: boolean;
  /** Fermé pour un moment par le commerçant, quelle que soit l'heure. */
  paused: boolean;
  /** « 22:30 » s'il est ouvert, null s'il l'est toujours. */
  closesAt: string | null;
  /** « demain 08:00 » s'il est fermé. */
  opensAt: string | null;
  prepMinutes: number;
  /** À vol d'oiseau. Null si la recherche n'a pas de point. */
  distanceMeters: number | null;
  /** Le point demandé est dans la zone du commerce. Null sans point. */
  delivers: boolean | null;
  demo: boolean;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  /** « Plats », « Boissons »… */
  section: string;
  weightGrams: number;
  available: boolean;
  motif: Motif;
  /** Chemin de la photo sur l'API, ou null : l'illustration la remplace. */
  photo: string | null;
}

export interface Shop extends ShopCard {
  hours: Hours;
  products: Product[];
}

/** Ce que voit le commerçant de son propre établissement. */
export interface OwnShop extends Shop {
  review: Review;
  reviewNote: string | null;
  phone: string;
  /** Temps de moto que le commerce accepte. */
  zoneMinutes: number;
  /** Calculée par OpenAfricaMaps depuis le commerce. Null tant qu'elle ne l'est pas. */
  zone: Polygon | null;
}

export interface Address {
  id: string;
  label: string;
  place: Place;
  note: string | null;
}

export interface FeeLine {
  label: string;
  amount: number;
}

export interface QuoteOption {
  /** À renvoyer pour commander. Le prix, lui, reste sur le serveur. */
  id: string;
  vehicle: VehicleKind;
  distanceMeters: number;
  durationSeconds: number;
  route: Line;
  fee: number;
  feeLines: FeeLine[];
  total: number;
  /** Trajet calculé pour une voiture, faute de moteur pour ce véhicule. */
  carRoute: boolean;
}

export interface Quote {
  kind: OrderKind;
  shop: { id: string; name: string; motif: Motif } | null;
  pickup: Place;
  dropoff: Place;
  items: OrderItem[];
  itemsTotal: number;
  weightGrams: number;
  /** Du véhicule le moins cher au plus cher. Un seul pour un commerce. */
  options: QuoteOption[];
  expiresAt: string;
}

export interface OrderItem {
  productId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface Position extends Point {
  heading: number | null;
  /** Mètres par seconde. */
  speed: number | null;
  /** ISO 8601. */
  at: string;
}

export interface CourierCard {
  id: string;
  name: string;
  /** Pendant la livraison seulement. */
  phone: string | null;
  vehicle: VehicleKind;
  model: string;
  plate: string;
  deliveries: number;
  /** Piloté par `pnpm simulate` : l'interface l'écrit. */
  simulated: boolean;
}

export type OrderEventType =
  | 'placed'
  | 'accepted'
  | 'ready'
  | 'courier_found'
  | 'courier_left'
  | 'at_pickup'
  | 'picked_up'
  | 'at_door'
  | 'delivered'
  | 'refused'
  | 'cancelled'
  | 'returned'
  | 'no_courier'
  | 'cash_settled';

export interface OrderEvent {
  type: OrderEventType;
  at: string;
}

export interface Order {
  id: string;
  /** Court, à dire au téléphone et à lire de loin : « K4 27 ». */
  code: string;
  kind: OrderKind;
  status: OrderStatus;
  search: CourierSearch;
  shop: { id: string; name: string; phone: string | null; motif: Motif } | null;
  client: { id: string; name: string; phone: string | null };
  /** La personne qui reçoit un colis, si ce n'est pas le client. */
  recipient: { name: string; phone: string } | null;
  pickup: Place;
  pickupNote: string | null;
  dropoff: Place;
  dropoffNote: string | null;
  /** Ce que contient le colis ou la marchandise, dit par la personne. */
  contents: string | null;
  size: SizeClass;
  weightGrams: number;
  vehicle: VehicleKind;
  items: OrderItem[];
  itemsTotal: number;
  fee: number;
  /** En espèces. Rien d'autre n'est accepté. */
  total: number;
  /** Qui paie un colis : au départ, ou à l'arrivée. */
  payer: 'sender' | 'recipient';
  distanceMeters: number;
  durationSeconds: number;
  route: Line;
  carRoute: boolean;
  courier: CourierCard | null;
  courierPosition: Position | null;
  /** Le livreur est au départ, ou devant la porte. */
  courierArrived: boolean;
  /** Prévision du livreur. Null sans livreur, ou si aucune route n'a été trouvée. */
  eta: { arriveAt: string; stopsBefore: number } | null;
  /** Quatre chiffres. Le client seul les voit, et les dit au livreur. */
  handoverCode: string | null;
  prepMinutes: number | null;
  readyAt: string | null;
  /** Raison d'un refus, d'une annulation ou d'un retour. */
  reason: string | null;
  /** Le commerce a reçu l'argent de ses produits. */
  cashSettled: boolean;
  events: OrderEvent[];
  createdAt: string;
  endedAt: string | null;
  demo: boolean;
}

/** Une ligne d'historique : pas de trajet, pas d'articles. */
export interface OrderRow {
  id: string;
  code: string;
  kind: OrderKind;
  status: OrderStatus;
  title: string;
  motif: Motif;
  dropoffLabel: string;
  itemsTotal: number;
  fee: number;
  total: number;
  createdAt: string;
  endedAt: string | null;
  demo: boolean;
}

/** Ce qu'un livreur voit avant d'accepter : le quartier d'arrivée, pas l'adresse. */
export interface AvailableOrder {
  orderId: string;
  code: string;
  kind: OrderKind;
  title: string;
  motif: Motif;
  pickup: Place;
  dropoffArea: string;
  size: SizeClass;
  weightGrams: number;
  distanceMeters: number;
  fee: number;
  approachMeters: number | null;
  /** Null si aucune route n'a été trouvée, ou si le service de cartes est en panne. */
  approachSeconds: number | null;
  readyAt: string | null;
  /** Proposée à ce livreur en particulier, jusqu'à ce moment. */
  offeredUntil: string | null;
  demo: boolean;
}

export type TourMethod =
  /** Ordre rendu par `optimize` du SDK. */
  | 'optimize'
  /** Ordre cherché ici sur les durées de `matrix` : un départ doit passer avant son arrivée. */
  | 'matrix'
  /** Service de cartes en panne : à vol d'oiseau. */
  | 'distance';

export interface TourStop {
  /** `pickup:<id>` ou `dropoff:<id>`. */
  id: string;
  kind: 'pickup' | 'dropoff';
  place: Place;
  note: string | null;
  contact: { name: string; phone: string };
  /** Un arrêt peut servir plusieurs commandes du même commerce. */
  orders: {
    id: string;
    code: string;
    title: string;
    contents: string;
    ready: boolean;
    readyAt: string | null;
  }[];
  /** Espèces à recevoir ici. */
  collect: number;
  legMeters: number | null;
  legSeconds: number | null;
  /** Depuis le calcul de la tournée. */
  arriveAt: string | null;
  arrived: boolean;
}

export interface Tour {
  stops: TourStop[];
  route: Line | null;
  distanceMeters: number | null;
  durationSeconds: number | null;
  method: TourMethod;
  carRoute: boolean;
  computedAt: string;
}

export interface CourierState {
  review: Review;
  reviewNote: string | null;
  vehicle: { kind: VehicleKind; model: string; plate: string };
  online: boolean;
  /** Nombre de commandes et charge que ce véhicule porte à la fois. */
  maxOrders: number;
  maxWeightGrams: number;
  carriedOrders: number;
  carriedWeightGrams: number;
}

export interface Earnings {
  today: { amount: number; count: number };
  week: { amount: number; count: number };
  /** Quatorze jours, du plus ancien au plus récent. */
  days: { day: string; amount: number; count: number }[];
  /** Espèces reçues pour des commerces, et pas encore remises. */
  owed: { shopId: string; shopName: string; amount: number; count: number }[];
}

export interface Sales {
  days: { day: string; amount: number; count: number }[];
  products: { name: string; quantity: number; amount: number }[];
  /** Commandes livrées par heure de la journée, de 0 à 23. */
  hours: number[];
  amount: number;
  count: number;
  average: number;
  refused: number;
  /** Entre l'acceptation et « c'est prêt ». */
  prepSeconds: number | null;
  /** Chez des livreurs, pas encore reçu. */
  owed: number;
}

export interface Tariff {
  vehicle: VehicleKind;
  /** Prix de départ, avec les premiers mètres compris. */
  base: number;
  includedMeters: number;
  perKm: number;
  maxOrders: number;
  maxWeightGrams: number;
}

export interface AdminStats {
  days: { day: string; delivered: number; other: number; fees: number }[];
  byKind: { kind: OrderKind; count: number }[];
  byArea: { area: string; count: number }[];
  byVehicle: { vehicle: VehicleKind; count: number }[];
  delivered: number;
  ended: number;
  fees: number;
  sales: number;
  /** De la commande à la remise. */
  medianSeconds: number | null;
  now: { active: number; waiting: number; couriersOnline: number };
  toReview: { shops: number; couriers: number };
}

export interface AdminUser {
  id: string;
  role: Role;
  name: string;
  phone: string;
  suspended: boolean;
  orders: number;
  createdAt: string;
  demo: boolean;
}

export interface AdminShop {
  id: string;
  name: string;
  kind: ShopKind;
  motif: Motif;
  owner: { id: string; name: string; phone: string };
  place: Place;
  zoneMinutes: number;
  products: number;
  review: Review;
  reviewNote: string | null;
  createdAt: string;
  demo: boolean;
}

export interface AdminCourier {
  id: string;
  name: string;
  phone: string;
  vehicle: { kind: VehicleKind; model: string; plate: string };
  licence: string;
  review: Review;
  reviewNote: string | null;
  online: boolean;
  position: Position | null;
  deliveries: number;
  createdAt: string;
  demo: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string | null;
  action: string;
  target: string | null;
  details: string | null;
}

export interface Page<T> {
  rows: T[];
  /** À renvoyer dans `cursor` pour la suite. Null à la fin. */
  next: string | null;
  total: number;
}

export interface PositionBatch {
  /** Heure du téléphone à l'envoi : le serveur corrige les horloges fausses. */
  sentAt: number;
  points: (Point & {
    heading?: number | null;
    speed?: number | null;
    accuracy?: number | null;
    at: number;
  })[];
}

export type Ack = { ok: true; saved: number } | { ok: false; code: string };

export interface ServerEvents {
  /** Une commande a changé, telle que ce compte a le droit de la voir. */
  order: (order: Order) => void;
  position: (message: { orderId: string; position: Position; eta: Order['eta'] }) => void;
  /** Une commande proposée à ce livreur, ou qui vient d'apparaître près de lui. */
  offer: (offer: AvailableOrder) => void;
  /** Elle n'est plus à prendre. */
  offer_closed: (message: { orderId: string }) => void;
  tour: (tour: Tour) => void;
  /** Pour l'administration. */
  fleet: (courier: { id: string; online: boolean; position: Position | null }) => void;
}

export interface ClientEvents {
  positions: (batch: PositionBatch, ack: (answer: Ack) => void) => void;
}

export interface ApiFailure {
  code: string;
  message: string;
  field?: string;
}
