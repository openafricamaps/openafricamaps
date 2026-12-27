import type {
  CourierSearch, OrderEventType, OrderKind, OrderStatus, Review, Role, ShopKind, SizeClass, VehicleKind,
} from '@contract';

/** L'heure de Bamako, où que soit la personne qui regarde. */
const ZONE = 'Africa/Bamako';

const number = new Intl.NumberFormat('fr-FR');
export const count = (value: number) => number.format(value);
/** « 1 250 F ». Le franc CFA n'a pas de décimales. */
export const francs = (amount: number) => `${number.format(amount)}\u00a0F`;
export const plural = (value: number, one: string, many = `${one}s`) =>
  `${number.format(value)} ${Math.abs(value) > 1 ? many : one}`;

export function distance(meters: number): string {
  if (meters < 1_000) return `${Math.round(meters / 10) * 10}\u00a0m`;
  return `${(meters / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: meters < 10_000 ? 1 : 0 })}\u00a0km`;
}

export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes}\u00a0min`;
  return `${Math.floor(minutes / 60)}\u00a0h\u00a0${String(minutes % 60).padStart(2, '0')}`;
}

export const weight = (grams: number) =>
  grams < 1_000
    ? `${grams}\u00a0g`
    : `${(grams / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0kg`;

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('fr-FR', { timeZone: ZONE, ...options });
  return (iso: string) => format.format(new Date(iso));
};
export const time = formatter({ hour: '2-digit', minute: '2-digit' });
export const shortDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
export const dayAndTime = formatter({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** « samedi 26 décembre ». */
export const longDay = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
/** « 26 déc. », pour un axe. Le jour vient déjà à l'heure de Bamako. */
export const axisDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** « 76 12 34 56 ». */
export function phone(raw: string): string {
  const local = raw.replace(/^\+223/, '');
  return local === raw ? raw : local.replace(/(\d{2})(?=\d)/g, '$1\u00a0');
}

export const ROLE: Record<Role, string> = {
  client: 'Client',
  courier: 'Livreur',
  merchant: 'Commerçant',
  admin: 'Équipe',
};
export const SHOP_KIND: Record<ShopKind, string> = {
  restaurant: 'Restaurant',
  bakery: 'Boulangerie',
  grocery: 'Épicerie',
  market: 'Étal de marché',
  hardware: 'Quincaillerie',
};
export const ORDER_KIND: Record<OrderKind, string> = { shop: 'Commerce', parcel: 'Colis', goods: 'Marchandise' };
export const VEHICLE: Record<VehicleKind, string> = {
  moto: 'Moto',
  tricycle: 'Tricycle',
  car: 'Voiture',
  truck: 'Camion',
};
export const SIZE: Record<SizeClass, string> = {
  small: 'Tient dans la main',
  medium: 'Tient dans un sac',
  large: 'Un carton ou un bidon',
  bulky: 'Un meuble ou des sacs',
  freight: 'Un chargement',
};
export const STATUS: Record<OrderStatus, string> = {
  placed: 'À accepter',
  preparing: 'En préparation',
  ready: 'Prête',
  on_the_way: 'En route',
  delivered: 'Remise',
  refused: 'Refusée',
  cancelled: 'Annulée',
  returned: 'Revenue',
};
export const SEARCH: Record<CourierSearch, string> = {
  idle: 'Pas encore de livreur',
  searching: 'On cherche un livreur',
  found: 'Livreur trouvé',
  none: 'Aucun livreur n’a répondu',
};
export const REVIEW: Record<Review, string> = { pending: 'À valider', approved: 'Validé', refused: 'Refusé' };
export const EVENT: Record<OrderEventType, string> = {
  placed: 'Commande passée',
  accepted: 'Acceptée par le commerce',
  ready: 'Prête à partir',
  courier_found: 'Un livreur l’a prise',
  courier_left: 'Le livreur l’a rendue',
  at_pickup: 'Livreur au départ',
  picked_up: 'En route',
  at_door: 'Livreur devant la porte',
  delivered: 'Remise au client',
  refused: 'Refusée',
  cancelled: 'Annulée',
  returned: 'Personne à l’arrivée, repartie',
  no_courier: 'Aucun livreur trouvé',
  cash_settled: 'Argent reçu par le commerce',
};
export const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;

export const isOver = (status: OrderStatus) =>
  status === 'delivered' || status === 'refused' || status === 'cancelled' || status === 'returned';
