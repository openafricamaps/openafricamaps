import type { SettingView } from './api';
import { number } from './format';
import { tr } from './i18n';

export const WEEK_DAYS: Record<string, string> = {
  mon: tr('Mon', 'Lun'),
  tue: tr('Tue', 'Mar'),
  wed: tr('Wed', 'Mer'),
  thu: tr('Thu', 'Jeu'),
  fri: tr('Fri', 'Ven'),
  sat: tr('Sat', 'Sam'),
  sun: tr('Sun', 'Dim'),
};
export const LANGUAGES: Record<string, string> = {
  fr: 'Français',
  en: 'English',
  ar: 'العربية',
  pt: 'Português',
  sw: 'Kiswahili',
};

/** `07:30-09:30,17:00-19:30` as pairs of times; the service writes and checks the same text. */
export const rangesOf = (text: string): Array<[string, string]> =>
  text.split(',').map((range) => {
    const [from = '', to = ''] = range.split('-').map((time) => time.trim());
    return [from && from.padStart(5, '0'), to && to.padStart(5, '0')];
  });
export const textOfRanges = (ranges: Array<[string, string]>) => ranges.map((range) => range.join('-')).join(',');
export const listOf = (text: string) => text.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);

/** Why the service would refuse this value, or `null`. */
export function problemOf(name: string, { rule }: SettingView, value: string): string | null {
  if (rule.type === 'number') {
    const written = rule.decimals ? /^\d+([.]\d+)?$/ : /^\d+$/;
    const valid = written.test(value) && Number(value) >= rule.min && Number(value) <= rule.max;
    const [min, max] = [number(rule.min), number(rule.max)];
    if (valid) return null;
    return rule.decimals
      ? tr(`Use a number from ${min} to ${max}.`, `Il faut un nombre de ${min} à ${max}.`)
      : tr(`Use a whole number from ${min} to ${max}.`, `Il faut un nombre entier de ${min} à ${max}.`);
  }
  if (name === 'OAM_RUSH_DAYS' && listOf(value).length === 0) return tr('Choose at least one day.', 'Choisissez au moins un jour.');
  if (name === 'OAM_RUSH_HOURS' && rangesOf(value).some(([from, to]) => !from || !to || from >= to)) {
    return tr('Each period must end after it starts.', 'Chaque période doit finir après son début.');
  }
  if (name === 'OAM_UPDATE_WINDOW' && rangesOf(value).some(([from, to]) => !from || !to || from === to)) {
    return tr('Two different times are needed.', 'Il faut deux heures différentes.');
  }
  if (name === 'OAM_OPERATOR_CONTACT' && value && !/^(https?:\/\/\S+|[^\s@]+@[^\s@]+\.[^\s@]+)$/i.test(value.trim())) {
    return tr('Use an email address, or a link starting with https://.', 'Il faut une adresse e-mail, ou un lien qui commence par https://.');
  }
  return null;
}
