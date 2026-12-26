import {
  BriefcaseBusiness, Factory, Flag, Heart, House, MapPin, Motorbike, Package, School, Star, Store, Tractor, Truck, Users, Utensils,
  Warehouse, Wrench, type LucideIcon,
} from 'lucide-react';
import { LANG, tr } from './i18n';
import { categoryIcon } from './labels';
import { plain } from './nearest';

/** How a favourite or a place of the operator looks on the map. */
export interface Mark {
  color: MarkColor;
  /** One of `MARK_ICONS`, or the slug of a category. */
  icon: string;
  /** Free name such as "Dépôts"; empty without a group. */
  group: string;
}

/** The name on screen, and the words a CSV may use for it, in both languages. */
const named = (en: string, fr: string) => ({ label: tr(en, fr), words: [en, fr] });

/** Each one carries a white icon with a contrast of at least 4.5. */
export const MARK_COLORS = {
  terre: { ...named('Terracotta', 'Terre'), value: '#B8451F' },
  or: { ...named('Gold', 'Or'), value: '#8F6200' },
  vert: { ...named('Green', 'Vert'), value: '#1D6B43' },
  bleu: { ...named('Blue', 'Bleu'), value: '#1F5FA8' },
  violet: { ...named('Purple', 'Violet'), value: '#7446AE' },
  rose: { ...named('Pink', 'Rose'), value: '#B02A63' },
  encre: { ...named('Ink', 'Encre'), value: '#3A2F2B' },
} as const;
export type MarkColor = keyof typeof MARK_COLORS;

export const MARK_ICONS: Record<string, { label: string; words: string[]; icon: LucideIcon }> = {
  etoile: { ...named('Star', 'Étoile'), icon: Star },
  maison: { ...named('House', 'Maison'), icon: House },
  travail: { ...named('Work', 'Travail'), icon: BriefcaseBusiness },
  depot: { ...named('Depot', 'Dépôt'), icon: Warehouse },
  colis: { ...named('Parcel', 'Colis'), icon: Package },
  boutique: { ...named('Shop', 'Boutique'), icon: Store },
  client: { ...named('Client', 'Client'), icon: Users },
  camion: { ...named('Truck', 'Camion'), icon: Truck },
  moto: { ...named('Motorcycle', 'Moto'), icon: Motorbike },
  atelier: { ...named('Workshop', 'Atelier'), icon: Wrench },
  usine: { ...named('Factory', 'Usine'), icon: Factory },
  champ: { ...named('Field', 'Champ'), icon: Tractor },
  ecole: { ...named('School', 'École'), icon: School },
  repas: { ...named('Meal', 'Repas'), icon: Utensils },
  coeur: { ...named('Heart', 'Cœur'), icon: Heart },
  drapeau: { ...named('Flag', 'Drapeau'), icon: Flag },
  point: { ...named('Point', 'Point'), icon: MapPin },
};

export const markIcon = (icon: string): LucideIcon => MARK_ICONS[icon]?.icon ?? categoryIcon(icon);

export const FAVORITE_MARK: Mark = { color: 'or', icon: 'etoile', group: '' };
export const placeMark = (category: string | null | undefined): Mark => ({ color: 'terre', icon: category ?? 'point', group: '' });

/** The service keeps the look of a place in its tags. */
const TAG = { color: 'marker:color', icon: 'marker:icon', group: 'marker:group' } as const;
export const isMarkTag = (key: string) => key.startsWith('marker:');

const isColor = (text: string | undefined): text is MarkColor => !!text && Object.hasOwn(MARK_COLORS, text);
const isIcon = (text: string | undefined): text is string => !!text && Object.hasOwn(MARK_ICONS, text);

export function markOf(tags: Record<string, string> | null | undefined, category: string | null | undefined): Mark {
  const usual = placeMark(category);
  const [color, icon] = [tags?.[TAG.color], tags?.[TAG.icon]];
  return { color: isColor(color) ? color : usual.color, icon: isIcon(icon) ? icon : usual.icon, group: tags?.[TAG.group]?.trim() ?? '' };
}

/** The tags to save, with those the place already had. */
export function tagsOf(mark: Mark, others: Record<string, string> = {}): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(others).filter(([key]) => !isMarkTag(key))),
    [TAG.color]: mark.color,
    ...(isIcon(mark.icon) ? { [TAG.icon]: mark.icon } : {}),
    ...(mark.group.trim() ? { [TAG.group]: mark.group.trim() } : {}),
  };
}

/** The look written in a CSV, in the words of either language; what is not recognised is left out. */
export function tagsFromWords({ color, icon, group }: { color?: string; icon?: string; group?: string }): Record<string, string> {
  const find = (list: Record<string, { words: string[] }>, word = '') =>
    Object.keys(list).find((id) => list[id].words.some((name) => plain(name) === plain(word)));
  const [foundColor, foundIcon] = [find(MARK_COLORS, color), find(MARK_ICONS, icon)];
  return {
    ...(foundColor ? { [TAG.color]: foundColor } : {}),
    ...(foundIcon ? { [TAG.icon]: foundIcon } : {}),
    ...(group?.trim() ? { [TAG.group]: group.trim() } : {}),
  };
}

/** Lists by group: named ones in alphabetical order, the rest last. */
export function byGroup<T>(items: T[], groupOf: (item: T) => string): Array<{ group: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(groupOf(item), [...(groups.get(groupOf(item)) ?? []), item]);
  return [...groups]
    .map(([group, members]) => ({ group, items: members }))
    .sort((a, b) => Number(!a.group) - Number(!b.group) || a.group.localeCompare(b.group, LANG));
}
