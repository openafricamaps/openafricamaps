import type { RideStatus, VehicleKind } from '@contract';

/** « 1 250 F ». Le franc CFA n'a pas de décimales. */
export const francs = (amount: number) => `${amount.toLocaleString('fr-FR')}\u00a0F`;

/** « 350 m », « 6,2 km ». */
export function distance(meters: number): string {
  if (meters < 1_000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: meters < 10_000 ? 1 : 0 })} km`;
}

/** « 4 min », « 1 h 05 ». Jamais zéro. */
export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function dayAndTime(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time(iso)}`;
}

/** « 76 12 34 56 » : le préfixe du pays n'aide pas à lire. */
export function phone(number: string): string {
  const local = number.replace(/^\+223/, '');
  return local === number ? number : local.replace(/(\d{2})(?=\d)/g, '$1 ');
}

export const KIND: Record<VehicleKind, string> = { moto: 'Moto', car: 'Taxi' };

export const STATUS: Record<RideStatus, string> = {
  searching: 'Recherche',
  assigned: 'Chauffeur en route',
  arrived: 'Chauffeur arrivé',
  in_progress: 'En course',
  completed: 'Terminée',
  cancelled: 'Annulée',
  unserved: 'Sans chauffeur',
};

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('fr-FR')} ${count > 1 ? many : one}`;
