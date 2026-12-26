const LOCALE = 'fr-FR';

const countryNames = new Intl.DisplayNames('fr', { type: 'region' });
/** The French name: the service keeps the English one. */
export const countryName = (code: string) => countryNames.of(code) ?? code;

export const number = (value: number) => value.toLocaleString(LOCALE);

export function distance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters < 100 ? meters : meters / 10) * (meters < 100 ? 1 : 10)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString(LOCALE, { maximumFractionDigits: km < 100 ? 1 : 0 })} km`;
}

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "moins d'1 min";
  if (minutes < 60) return `${minutes} min`;
  const rest = String(minutes % 60).padStart(2, '0');
  return `${Math.floor(minutes / 60)} h ${rest}`;
}

export const time = (value: string | number | Date) =>
  new Date(value).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

export const date = (value: string | number | Date) =>
  new Date(value).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

export const dateTime = (value: string | number | Date) => `${date(value)} à ${time(value)}`;

export function bytes(size: number): string {
  if (size < 1_000_000) return `${Math.max(1, Math.round(size / 1000))} Ko`;
  if (size < 1_000_000_000) return `${(size / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} Mo`;
  return `${(size / 1_000_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} Go`;
}

const DAYS: Record<string, string> = {
  Mo: 'lun.', Tu: 'mar.', We: 'mer.', Th: 'jeu.', Fr: 'ven.', Sa: 'sam.', Su: 'dim.',
  PH: 'jours fériés', off: 'fermé', closed: 'fermé',
};

/** Raw OpenStreetMap opening hours, one readable line per rule. */
export function openingHours(raw: string): string[] {
  if (raw.trim() === '24/7') return ['24 h/24, 7 j/7'];
  return raw
    .split(';')
    .map((rule) => rule.trim().replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, (word) => DAYS[word]))
    .filter(Boolean);
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${number(count)} ${count > 1 ? many : one}`;
