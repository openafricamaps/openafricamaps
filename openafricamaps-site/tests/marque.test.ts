import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { linkIn } from '../src/accueil/links';
import { inLang, LANGS } from '../src/langue';
import { brandTexts, COLORS, FOLDERS, FONTS, LOGOS, MORE_COLORS } from '../src/marque/texts';

it.each(LANGS)('names every logo, colour, font and folder of the brand page in %s', (lang) => {
  const t = brandTexts(lang);
  expect(t.logos.list).toHaveLength(LOGOS.length);
  expect(t.colors.list).toHaveLength(COLORS.length);
  expect(t.colors.more).toHaveLength(MORE_COLORS.length);
  expect(t.fonts.list).toHaveLength(FONTS.length);
  expect(t.kit.list).toHaveLength(FOLDERS.length);
});

it('has each logo to download, in its colours', () => {
  for (const { file } of LOGOS) for (const type of ['svg', 'png']) expect(existsSync(`public/marque/${file}.${type}`), `${file}.${type}`).toBe(true);
  expect(readFileSync('public/marque/horizontal-clair.svg', 'utf8')).toMatch(/#C4502A/i);
});

it('leads back to the home page from another page', () => {
  expect(linkIn('fr', '#power')).toBe('#power');
  expect(linkIn('en', '#power', inLang('en', '/'))).toBe('/#power');
  expect(linkIn('fr', '#power', inLang('fr', '/'))).toBe('/fr#power');
  expect(linkIn('fr', '/brand')).toBe('/fr/brand');
  expect(linkIn('fr', '/fr/carte#/zones', '/fr')).toBe('/fr/carte#/zones');
});
