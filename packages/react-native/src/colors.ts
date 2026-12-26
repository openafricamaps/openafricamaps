import type { OamMapTheme } from '@openafricamaps/sdk';

export const BRAND = '#C4502A';
export const POSITION = '#2563EB';

export interface Palette {
  ink: string;
  muted: string;
  surface: string;
  line: string;
  /** Around what is drawn on the map. */
  outline: string;
  credits: string;
}

const LIGHT: Palette = {
  ink: '#241C19',
  muted: '#6B6259',
  surface: '#FFFCF7',
  line: '#E6DED6',
  outline: '#FFFFFF',
  credits: 'rgba(255, 252, 247, 0.9)',
};

const DARK: Palette = {
  ink: '#EDE6E4',
  muted: '#C8BFB9',
  surface: '#241C19',
  line: '#40352F',
  outline: '#16110F',
  credits: 'rgba(22, 17, 15, 0.86)',
};

export const palette = (dark: boolean): Palette => (dark ? DARK : LIGHT);

export const isDark = (theme: OamMapTheme): boolean =>
  theme === 'dark' || theme === 'black';
