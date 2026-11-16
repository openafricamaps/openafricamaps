import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/**
 * Les styles réclament des polices et des icônes ; l'API les sert (`assets/maps`).
 * Si un style en réclame une que le dépôt n'a pas, la carte perd ses noms de
 * rues ou ses icônes en silence — c'est ce que ce garde-fou attrape.
 */
const ROOT = join(process.cwd(), 'assets');

function collect(value: unknown, key: string, into: Set<string>): void {
  if (Array.isArray(value)) value.forEach((v) => collect(v, key, into));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === key) {
        const flat: string[] = JSON.stringify(v).match(/"([^"]+)"/g) ?? [];
        flat.forEach((m) => into.add(m.slice(1, -1)));
      } else collect(v, key, into);
    }
  }
}

describe('polices et icônes hébergées', () => {
  const styles = readdirSync(join(ROOT, 'styles'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({
      file: f,
      json: JSON.parse(
        readFileSync(join(ROOT, 'styles', f), 'utf8'),
      ) as unknown,
    }));

  it('chaque police d’un style a sa plage de base (Latin-1)', () => {
    const fonts = new Set<string>();
    styles.forEach((s) => collect(s.json, 'text-font', fonts));
    expect(fonts.size).toBeGreaterThan(0);
    for (const font of fonts) {
      expect(existsSync(join(ROOT, 'maps', 'fonts', font, '0-255.pbf'))).toBe(
        true,
      );
    }
  });

  it('chaque police a les plages du bambara (ɛ, ɔ, ɲ, ŋ)', () => {
    for (const font of readdirSync(join(ROOT, 'maps', 'fonts'))) {
      for (const range of ['256-511', '512-767']) {
        expect(
          existsSync(join(ROOT, 'maps', 'fonts', font, `${range}.pbf`)),
        ).toBe(true);
      }
    }
  });

  it('chaque icône d’un style est dans le sprite, aux deux résolutions', () => {
    const icons = new Set<string>();
    styles.forEach((s) => collect(s.json, 'icon-image', icons));
    for (const file of ['sprite.json', 'sprite@2x.json']) {
      const sprite = JSON.parse(
        readFileSync(join(ROOT, 'maps', 'sprites', 'oam', file), 'utf8'),
      ) as Record<string, unknown>;
      for (const icon of icons) expect(sprite).toHaveProperty(icon);
    }
    for (const file of ['sprite.png', 'sprite@2x.png']) {
      expect(existsSync(join(ROOT, 'maps', 'sprites', 'oam', file))).toBe(true);
    }
  });
});
