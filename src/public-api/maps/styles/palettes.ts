import type { Palette } from './palette';
import { DARK_PALETTE, NAVIGATION_PALETTE } from './palettes-dark';
import { REALISTIC_PALETTE, STANDARD_PALETTE } from './palettes-light';

export const PALETTES: Record<
  'standard' | 'dark' | 'navigation' | 'realistic',
  Palette
> = {
  standard: STANDARD_PALETTE,
  dark: DARK_PALETTE,
  navigation: NAVIGATION_PALETTE,
  realistic: REALISTIC_PALETTE,
};
