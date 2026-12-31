import { LANG, tr } from './i18n';

const LOCALE = tr('en-GB', 'fr-FR');

const countryNames = new Intl.DisplayNames(LANG, { type: 'region' });
/** The name in the language of the page: the service keeps the English one. */
export const countryName = (code: string) => countryNames.of(code) ?? code;

export const number = (value: number) => value.toLocaleString(LOCALE);
export const percent = (value: number) => tr(`${number(value)}%`, `${number(value)} %`);

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${number(count)} ${(LANG === 'fr' ? count < 2 : count === 1) ? one : many}`;

type Moment = string | number | Date;
export const time = (value: Moment) => new Date(value).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
export const date = (value: Moment) =>
  new Date(value).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
/** A calendar day such as `2026-12-31`, which has no time zone. */
export const day = (value: string) =>
  new Date(`${value}T12:00:00Z`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const dateTime = (value: Moment) => tr(`${date(value)} at ${time(value)}`, `${date(value)} à ${time(value)}`);

export function duration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** Without accents or capitals, to compare what people type. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
