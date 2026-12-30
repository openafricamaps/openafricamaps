import type { Metadata } from 'next';
import { inLang, type Lang } from '@/langue';

const named = (en: string, fr: string): Record<Lang, string> => ({ en, fr });

/** Every screen of the map: its address after `/carte/`, and its name. Each one has its page in `src/app`. */
export const SCREENS = {
  explorer: named('Explore', 'Explorer'),
  trajet: named('Route', 'Trajet'),
  navigation: named('Guidance', 'Guidage'),
  tournee: named('Round', 'Tournée'),
  zones: named('Zones', 'Zones'),
  territoire: named('Territory', 'Territoire'),
  outils: named('Tools', 'Outils'),
  'outils/adresses': named('Addresses in bulk', 'Adresses en lot'),
  'outils/trace': named('GPS trace', 'Trace GPS'),
  'outils/image': named('Map image', 'Image de carte'),
  'outils/developpeurs': named('For developers', 'Pour développeurs'),
  'outils/etat': named('Status of the service', 'État du service'),
  'hors-ligne': named('Offline', 'Hors ligne'),
  admin: named('Administration', 'Administration'),
  'admin/resume': named('Summary', 'Résumé'),
  'admin/pays': named('Countries', 'Pays'),
  'admin/travaux': named('Jobs', 'Travaux'),
  'admin/lieux': named('My places', 'Mes lieux'),
  'admin/cles': named('Keys', 'Clés'),
  'admin/vitesses': named('Speeds', 'Vitesses'),
  'admin/fonctions': named('Features', 'Fonctions'),
  'admin/reglages': named('Settings', 'Réglages'),
  reglages: named('Settings', 'Réglages'),
  plus: named('More', 'Plus'),
};
export type ScreenPath = keyof typeof SCREENS;

/** The parts of a screen that have their own address: "outils" gives "adresses", "trace"… */
export const partsOf = (screen: 'outils' | 'admin'): string[] =>
  Object.keys(SCREENS).filter((path) => path.startsWith(`${screen}/`)).map((path) => path.slice(screen.length + 1));

/** The screen of an address, or null when there is none. "/carte" alone opens the first one. */
export function screenOf([first = 'explorer', ...rest]: string[]): ScreenPath | null {
  // A place or a point is shown by the first screen.
  const inExplorer = first === 'explorer' && ((rest.length === 2 && rest[0] === 'lieu') || (rest.length === 1 && rest[0] === 'point'));
  const path = inExplorer ? first : [first, ...rest].join('/');
  return Object.hasOwn(SCREENS, path) ? (path as ScreenPath) : null;
}

/** What the tab of the browser says. */
export const titleOf = (screen: ScreenPath, lang: Lang): string =>
  `${(screen === 'explorer' ? named('The map', 'La carte') : SCREENS[screen])[lang]} | OpenAfricaMaps`;

export function screenMetadata(lang: Lang, screen: ScreenPath): Metadata {
  const path = screen === 'explorer' ? '/carte' : `/carte/${screen}`;
  return {
    title: titleOf(screen, lang),
    alternates: { canonical: inLang(lang, path), languages: { en: path, fr: inLang('fr', path), 'x-default': path } },
  };
}
