/**
 * Le taxi, de nuit comme de jour : encre et jaune. Les seules valeurs de design
 * de l'application sont dans ce fichier ; les écrans ne lisent que des rôles.
 *
 * Contrastes vérifiés par `test/contrast.test.ts` (WCAG AA).
 */
const INK = '#15171C';
const TAXI = '#FFC21A';

export interface Palette {
  /** Fond des écrans sans carte. */
  canvas: string;
  /** Feuilles, champs, lignes. */
  surface: string;
  /** Une marche au-dessus de la surface : champs, choix. */
  raised: string;
  line: string;
  /** Contour d'un contrôle, 3:1 sur la surface. */
  outline: string;
  text: string;
  muted: string;
  /** Jaune taxi : l'action, et le lumignon allumé. */
  taxi: string;
  onTaxi: string;
  taxiPressed: string;
  /** La planche de bord, en encre dans les deux thèmes. */
  board: string;
  boardRaised: string;
  onBoard: string;
  boardMuted: string;
  boardLine: string;
  good: string;
  danger: string;
  dangerSurface: string;
  onDanger: string;
  /** Tracé du trajet et son bord, posés sur la carte. */
  route: string;
  routeEdge: string;
  me: string;
}

export const day: Palette = {
  canvas: '#EFEFEB',
  surface: '#FFFFFF',
  raised: '#F4F4F0',
  line: '#DEDED7',
  outline: '#85867F',
  text: INK,
  muted: '#5A5C60',
  taxi: TAXI,
  onTaxi: INK,
  taxiPressed: '#EBAE00',
  board: INK,
  boardRaised: '#262931',
  onBoard: '#F7F6F1',
  boardMuted: '#A9ACB4',
  boardLine: '#363A44',
  good: '#1B7346',
  danger: '#B3261E',
  dangerSurface: '#FBE9E7',
  onDanger: '#FFFFFF',
  route: TAXI,
  routeEdge: INK,
  me: '#1F5FD6',
};

export const night: Palette = {
  canvas: '#0D0E12',
  surface: '#191B21',
  raised: '#23262E',
  line: '#30343E',
  outline: '#7C808B',
  text: '#F5F4EF',
  muted: '#ABAEB6',
  taxi: TAXI,
  onTaxi: INK,
  taxiPressed: '#EBAE00',
  board: '#08090C',
  boardRaised: '#1E2027',
  onBoard: '#F7F6F1',
  boardMuted: '#A9ACB4',
  boardLine: '#30343E',
  good: '#5CCB90',
  danger: '#FF9A8D',
  dangerSurface: '#3A1D1B',
  onDanger: '#2A0B08',
  route: TAXI,
  routeEdge: '#08090C',
  me: '#7FA8FF',
};

/** Espacements : multiples de 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Formes : contrôles presque carrés, feuille arrondie. Une plaque, pas une bulle. */
export const radius = { control: 8, card: 12, sheet: 20 } as const;

/** Cible tactile minimale, et hauteur de l'action principale. */
export const touch = { min: 48, action: 60 } as const;

export const motion = { quick: 140, normal: 240, slow: 420 } as const;

export const fonts = {
  text: 'Barlow_500Medium',
  strong: 'Barlow_600SemiBold',
  bold: 'Barlow_700Bold',
  display: 'BarlowCondensed_700Bold',
  digits: 'BarlowCondensed_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: fonts.display, fontSize: 52, lineHeight: 52 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 35 },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 19 },
  /** Le lumignon et les plaques. */
  sign: { fontFamily: fonts.display, fontSize: 17, lineHeight: 21, letterSpacing: 0.6 },
  /** Le compteur. */
  meter: { fontFamily: fonts.digits, fontSize: 44, lineHeight: 46 },
  digits: { fontFamily: fonts.digits, fontSize: 24, lineHeight: 28 },
} as const;

export type TypeName = keyof typeof type;
