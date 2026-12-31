import { plain } from './format';
import { tr } from './i18n';

/**
 * How a place of the operator looks on the map. The service keeps it in the
 * tags of the place, and the site reads the same names.
 */
export interface Mark {
  /** One of `MARK_COLORS`. */
  color: string;
  /** One of `MARK_ICONS`; empty for the icon of the category. */
  icon: string;
  /** Free name such as "Depots"; empty without a group. */
  group: string;
}

/** The name on screen, and the words a CSV may use for it, in both languages. */
const named = (en: string, fr: string) => ({ label: tr(en, fr), words: [en, fr] });

export const MARK_COLORS: Record<string, { label: string; words: string[]; swatch: string }> = {
  terre: { ...named('Terracotta', 'Terre'), swatch: 'bg-[#B8451F]' },
  or: { ...named('Gold', 'Or'), swatch: 'bg-[#8F6200]' },
  vert: { ...named('Green', 'Vert'), swatch: 'bg-[#1D6B43]' },
  bleu: { ...named('Blue', 'Bleu'), swatch: 'bg-[#1F5FA8]' },
  violet: { ...named('Purple', 'Violet'), swatch: 'bg-[#7446AE]' },
  rose: { ...named('Pink', 'Rose'), swatch: 'bg-[#B02A63]' },
  encre: { ...named('Ink', 'Encre'), swatch: 'bg-[#3A2F2B]' },
};
const USUAL_COLOR = 'terre';

export const MARK_ICONS: Record<string, { label: string; words: string[] }> = {
  etoile: named('Star', 'Étoile'),
  maison: named('House', 'Maison'),
  travail: named('Work', 'Travail'),
  depot: named('Depot', 'Dépôt'),
  colis: named('Parcel', 'Colis'),
  boutique: named('Shop', 'Boutique'),
  client: named('Client', 'Client'),
  camion: named('Truck', 'Camion'),
  moto: named('Motorcycle', 'Moto'),
  atelier: named('Workshop', 'Atelier'),
  usine: named('Factory', 'Usine'),
  champ: named('Field', 'Champ'),
  ecole: named('School', 'École'),
  repas: named('Meal', 'Repas'),
  coeur: named('Heart', 'Cœur'),
  drapeau: named('Flag', 'Drapeau'),
  point: named('Point', 'Point'),
};

const TAG = { color: 'marker:color', icon: 'marker:icon', group: 'marker:group' } as const;

export function markOf(tags: Record<string, string> | null | undefined): Mark {
  const [color, icon] = [tags?.[TAG.color] ?? '', tags?.[TAG.icon] ?? ''];
  return {
    color: Object.hasOwn(MARK_COLORS, color) ? color : USUAL_COLOR,
    icon: Object.hasOwn(MARK_ICONS, icon) ? icon : '',
    group: tags?.[TAG.group]?.trim() ?? '',
  };
}

/** The tags to save, with the others the place already had. */
export function tagsOf(mark: Mark, others: Record<string, string> | null = {}): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(others ?? {}).filter(([key]) => !key.startsWith('marker:'))),
    [TAG.color]: mark.color,
    ...(mark.icon ? { [TAG.icon]: mark.icon } : {}),
    ...(mark.group.trim() ? { [TAG.group]: mark.group.trim() } : {}),
  };
}

/** The look written in a CSV, in either language; what is not recognised is left out. */
export function tagsFromWords(words: Partial<Mark>): Record<string, string> {
  const find = (list: Record<string, { words: string[] }>, word = '') =>
    Object.keys(list).find((id) => list[id].words.some((name) => plain(name) === plain(word)));
  const [color, icon, group] = [find(MARK_COLORS, words.color), find(MARK_ICONS, words.icon), words.group?.trim()];
  return {
    ...(color ? { [TAG.color]: color } : {}),
    ...(icon ? { [TAG.icon]: icon } : {}),
    ...(group ? { [TAG.group]: group } : {}),
  };
}
