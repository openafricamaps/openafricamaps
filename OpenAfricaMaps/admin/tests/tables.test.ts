import { describe, expect, it } from 'vitest';
import { markOf, tagsOf } from '@/lib/marks';
import { parseTable, PLACE_COLUMNS, placesOf, positionOf } from '@/lib/tables';

const CATEGORIES = [
  { slug: 'pharmacie', name: 'Pharmacy' },
  { slug: 'marche-commerce', name: 'Market' },
];

describe('parseTable', () => {
  it('finds the separator and reads quoted cells', () => {
    expect(parseTable('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n')).toEqual([['a', 'b'], ['x;1', 'say "hi"']]);
    expect(parseTable('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('positionOf', () => {
  it('reads what is copied from a map', () => {
    expect(positionOf('12.6392, -8.0029')).toEqual({ latitude: 12.6392, longitude: -8.0029 });
    expect(positionOf(' -1.29 36.82 ')).toEqual({ latitude: -1.29, longitude: 36.82 });
  });
  it('refuses what is not a position', () => {
    for (const text of ['', '12.6', '95, 10', '12, 190', 'here, there', '1;2;3']) expect(positionOf(text)).toBeNull();
  });
});

describe('placesOf', () => {
  it('reads the names of the columns in both languages, and the category by its name', () => {
    const table = 'Nom;Latitude;Longitude;Catégorie;Couleur;Icône;Groupe\nOfficine;12,64;-8,00;Pharmacies;Bleu;Maison;Nord';
    expect(placesOf(parseTable(table), CATEGORIES).places).toEqual([
      {
        name: 'Officine',
        latitude: 12.64,
        longitude: -8,
        categorySlug: 'pharmacie',
        externalId: 'officine-12.64000--8.00000',
        tags: { 'marker:color': 'bleu', 'marker:icon': 'maison', 'marker:group': 'Nord' },
      },
    ]);
  });
  it('leaves out an unknown category, so that the operator chooses one', () => {
    const { places } = placesOf(parseTable('name,lat,lng,category\nA,1,2,Spaceship'), CATEGORIES);
    expect(places[0]).not.toHaveProperty('categorySlug');
  });
  it('counts the lines without a name or a position', () => {
    const { places, skipped } = placesOf(parseTable('name,lat,lng\nA,1,2\n,1,2\nB,,2\nC,99,2'), CATEGORIES);
    expect([places.length, skipped]).toEqual([1, 3]);
  });
  it('understands its own template', () => {
    const [head] = parseTable(PLACE_COLUMNS);
    const row = head.map((_, i) => (i === 0 ? 'A' : '1'));
    expect(placesOf([head, row], CATEGORIES).places).toHaveLength(1);
  });
});

describe('marks', () => {
  it('keeps the other tags of the place, and only known colours and icons', () => {
    const tags = tagsOf({ color: 'vert', icon: '', group: ' Nord ' }, { cuisine: 'grill', 'marker:icon': 'camion' });
    expect(tags).toEqual({ cuisine: 'grill', 'marker:color': 'vert', 'marker:group': 'Nord' });
    expect(markOf({ 'marker:color': 'red', 'marker:icon': 'constructor' })).toEqual({ color: 'terre', icon: '', group: '' });
  });
});
