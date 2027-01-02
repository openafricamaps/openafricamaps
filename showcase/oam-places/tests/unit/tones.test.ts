import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATEGORY_SLUGS } from '@/domain/categories';
import { TONES, toneOf } from '@/domain/tones';

// Sous Windows, Git peut écrire ce fichier avec des fins de ligne \r\n.
const css = readFileSync('src/app/globals.css', 'utf8').replaceAll('\r\n', '\n');

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const light = (hex: string) => {
  const [r, g, b] = channels(hex).map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y);
  return (bright! + 0.05) / (dark! + 0.05);
};
/** Comme `color-mix(in srgb, tone part, ground)` dans la feuille de style. */
const mix = (tone: string, ground: string, part: number) =>
  `#${channels(tone)
    .map((value, i) => Math.round(value * part + channels(ground)[i]! * (1 - part)).toString(16).padStart(2, '0'))
    .join('')}`;

describe('les couleurs des lieux', () => {
  it.each(Object.entries(TONES))('%s : la page et la carte ont la même, et elle se lit', (name, tone) => {
    expect(css).toContain(`\n[data-tone='${name}'] {\n  --tone: ${tone.light};`);
    expect(css).toContain(`\n:root[data-theme='dark'] [data-tone='${name}'] {\n  --tone: ${tone.dark};`);
    expect(contrast(tone.light, mix(tone.light, '#ffffff', 0.12))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone.light, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone.dark, mix(tone.dark, '#142038', 0.18))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone.dark, '#0d1528')).toBeGreaterThanOrEqual(4.5);
  });

  it('chaque catégorie en a une, et une catégorie inconnue aussi', () => {
    for (const slug of CATEGORY_SLUGS) expect(TONES).toHaveProperty(toneOf(slug));
    expect(TONES).toHaveProperty(toneOf('inconnue'));
    expect(TONES).toHaveProperty(toneOf(null));
  });
});
