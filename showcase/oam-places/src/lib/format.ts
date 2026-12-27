const integer = new Intl.NumberFormat('fr-FR');

export const formatNumber = (value: number) => integer.format(value);

/** 84 → « 84 m », 1 240 → « 1,2 km ». */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

/** 329 → « 5 min », 4 200 → « 1 h 10 ». */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}

/** Une durée en heures, pour l'administration. */
export function formatHours(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} jours`;
}

export function formatDate(date: Date | string, timeZone = 'Africa/Bamako'): string {
  return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone });
}

export function formatMoment(date: Date | string, timeZone = 'Africa/Bamako'): string {
  return new Date(date).toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

/** Un pluriel français : zéro et un sont au singulier. */
export const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n >= 2 ? many : one}`;
