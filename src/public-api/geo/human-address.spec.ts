import { cardinalOf, humanAddress } from './human-address';

describe('cardinalOf', () => {
  it.each([
    [0, 'N'],
    [22, 'N'],
    [23, 'NE'],
    [90, 'E'],
    [225, 'SW'],
    [338, 'N'],
    [360, 'N'],
    [-90, 'W'],
  ])('%d° → %s', (bearing, expected) => {
    expect(cardinalOf(bearing)).toBe(expected);
  });
});

describe('humanAddress', () => {
  const landmark = {
    name: 'Pharmacie du Fleuve',
    distanceMeters: 42,
    direction: 'N' as const,
  };

  it('situe le point par rapport au repère, puis au quartier et à la ville', () => {
    expect(
      humanAddress({ landmark, areas: ['Bolibana', 'Bamako', 'BAMAKO'] }),
    ).toBe('À 40 m au nord de Pharmacie du Fleuve, Bolibana, Bamako');
    expect(humanAddress({ landmark, areas: ['Bolibana'] }, 'en')).toBe(
      '40 m north of Pharmacie du Fleuve, Bolibana',
    );
  });

  it('n’invente pas de direction dans la marge d’erreur du GPS', () => {
    expect(
      humanAddress({ landmark: { ...landmark, distanceMeters: 8 }, areas: [] }),
    ).toBe('À côté de Pharmacie du Fleuve');
  });

  it('reste utile sans repère', () => {
    expect(humanAddress({ landmark: null, areas: ['Sirakoro', 'Kati'] })).toBe(
      'Sirakoro, Kati',
    );
  });
});
