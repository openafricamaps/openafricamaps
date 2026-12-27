import type { DriverReview, RideStatus, Role, VehicleKind } from '@contract';

/** L'heure de Bamako, où que soit la personne qui regarde. */
const ZONE = 'Africa/Bamako';

const number = new Intl.NumberFormat('fr-FR');
export const count = (value: number) => number.format(value);
/** « 1 250 F ». Le franc CFA n'a pas de décimales. */
export const francs = (amount: number) => `${number.format(amount)}\u00a0F`;
export const plural = (value: number, one: string, many = `${one}s`) =>
  `${number.format(value)} ${Math.abs(value) > 1 ? many : one}`;

export function distance(meters: number): string {
  if (meters < 1_000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: meters < 10_000 ? 1 : 0 })} km`;
}

export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('fr-FR', { timeZone: ZONE, ...options });
  return (iso: string) => format.format(new Date(iso));
};
export const time = formatter({ hour: '2-digit', minute: '2-digit' });
export const clock = formatter({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const shortDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
/** « samedi 26 décembre ». */
export const longDay = formatter({ weekday: 'long', day: 'numeric', month: 'long' });
/** « 26 déc. », pour l'axe d'un graphique. Le jour vient déjà à l'heure de Bamako. */
export const axisDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** « 76 12 34 56 ». */
export function phone(raw: string): string {
  const local = raw.replace(/^\+223/, '');
  return local === raw ? raw : local.replace(/(\d{2})(?=\d)/g, '$1 ');
}

export const KIND: Record<VehicleKind, string> = { moto: 'Moto', car: 'Taxi' };
export const STATUS: Record<RideStatus, string> = {
  searching: 'On cherche',
  assigned: 'En approche',
  arrived: 'Au départ',
  in_progress: 'En course',
  completed: 'Terminée',
  cancelled: 'Annulée',
  unserved: 'Sans chauffeur',
};
export const REVIEW: Record<DriverReview, string> = {
  pending: 'À valider',
  approved: 'Validé',
  rejected: 'Refusé',
  suspended: 'Suspendu',
};
export const ROLE: Record<Role, string> = { client: 'Client', driver: 'Chauffeur', admin: 'Central' };

export const isOpen = (status: RideStatus) =>
  status === 'searching' || status === 'assigned' || status === 'arrived' || status === 'in_progress';
