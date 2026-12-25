import {
  BriefcaseBusiness, Factory, Flag, Heart, House, MapPin, Motorbike, Package, School, Star, Store, Tractor, Truck, Users, Utensils,
  Warehouse, Wrench, type LucideIcon,
} from 'lucide-react';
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

/** Each one carries a white icon with a contrast of at least 4.5. */
export const MARK_COLORS = {
  terre: { label: 'Terre', value: '#B8451F' },
  or: { label: 'Or', value: '#8F6200' },
  vert: { label: 'Vert', value: '#1D6B43' },
  bleu: { label: 'Bleu', value: '#1F5FA8' },
  violet: { label: 'Violet', value: '#7446AE' },
  rose: { label: 'Rose', value: '#B02A63' },
  encre: { label: 'Encre', value: '#3A2F2B' },
} as const;
export type MarkColor = keyof typeof MARK_COLORS;

export const MARK_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  etoile: { label: 'Étoile', icon: Star },
  maison: { label: 'Maison', icon: House },
  travail: { label: 'Travail', icon: BriefcaseBusiness },
  depot: { label: 'Dépôt', icon: Warehouse },
  colis: { label: 'Colis', icon: Package },
  boutique: { label: 'Boutique', icon: Store },
  client: { label: 'Client', icon: Users },
  camion: { label: 'Camion', icon: Truck },
  moto: { label: 'Moto', icon: Motorbike },
  atelier: { label: 'Atelier', icon: Wrench },
  usine: { label: 'Usine', icon: Factory },
  champ: { label: 'Champ', icon: Tractor },
  ecole: { label: 'École', icon: School },
  repas: { label: 'Repas', icon: Utensils },
  coeur: { label: 'Cœur', icon: Heart },
  drapeau: { label: 'Drapeau', icon: Flag },
  point: { label: 'Point', icon: MapPin },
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

/** The look written in a CSV, in the words shown on screen; what is not recognised is left out. */
export function tagsFromWords({ color, icon, group }: { color?: string; icon?: string; group?: string }): Record<string, string> {
  const find = (list: Record<string, { label: string }>, word = '') => Object.keys(list).find((id) => plain(list[id].label) === plain(word));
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
    .sort((a, b) => Number(!a.group) - Number(!b.group) || a.group.localeCompare(b.group, 'fr'));
}
