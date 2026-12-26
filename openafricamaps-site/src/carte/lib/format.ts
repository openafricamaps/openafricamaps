import { LOCALES } from '@/langue';
import { LANG, tr } from './i18n';

const LOCALE = LOCALES[LANG];

const countryNames = new Intl.DisplayNames(LANG, { type: 'region' });
/** The name in the language of the application: the service keeps the English one. */
export const countryName = (code: string) => countryNames.of(code) ?? code;

export const number = (value: number) => value.toLocaleString(LOCALE);

export function distance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters < 100 ? meters : meters / 10) * (meters < 100 ? 1 : 10)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString(LOCALE, { maximumFractionDigits: km < 100 ? 1 : 0 })} km`;
}

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return tr('less than 1 min', 'moins d\'1 min');
  if (minutes < 60) return `${minutes} min`;
  const rest = String(minutes % 60).padStart(2, '0');
  return `${Math.floor(minutes / 60)} h ${rest}`;
}

export const time = (value: string | number | Date) =>
  new Date(value).toLocaleTimeString(LOCALE, { hour: LANG === 'fr' ? '2-digit' : 'numeric', minute: '2-digit' });

export const date = (value: string | number | Date) =>
  new Date(value).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

export const dateTime = (value: string | number | Date) => tr(`${date(value)} at ${time(value)}`, `${date(value)} à ${time(value)}`);

export function bytes(size: number): string {
  if (size < 1_000_000) return tr(`${Math.max(1, Math.round(size / 1000))} KB`, `${Math.max(1, Math.round(size / 1000))} Ko`);
  if (size < 1_000_000_000) return tr(`${(size / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`, `${(size / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} Mo`);
  return tr(`${(size / 1_000_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} GB`, `${(size / 1_000_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} Go`);
}

const DAYS: Record<string, string> = {
  Mo: tr('Mon', 'lun.'), Tu: tr('Tue', 'mar.'), We: tr('Wed', 'mer.'), Th: tr('Thu', 'jeu.'), Fr: tr('Fri', 'ven.'), Sa: tr('Sat', 'sam.'), Su: tr('Sun', 'dim.'),
  PH: tr('public holidays', 'jours fériés'), off: tr('closed', 'fermé'), closed: tr('closed', 'fermé'),
};

/** Raw OpenStreetMap opening hours, one readable line per rule. */
export function openingHours(raw: string): string[] {
  if (raw.trim() === '24/7') return [tr('24 hours a day, 7 days a week', '24 h/24, 7 j/7')];
  return raw
    .split(';')
    .map((rule) => rule.trim().replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, (word) => DAYS[word]))
    .filter(Boolean);
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${number(count)} ${(LANG === 'fr' ? count < 2 : count === 1) ? one : many}`;

export const percent = (value: number) => tr(`${number(value)}%`, `${number(value)} %`);
