import {
  categoriesFor,
  matchKind,
  normalizeQuery,
  queryTokens,
  score,
  tokenCoverage,
  typeQuery,
} from './local-query';

describe('normalizeQuery', () => {
  it('enlève accents, casse et ponctuation comme la base le fait', () => {
    expect(normalizeQuery('  Place de l’Indépendance ')).toBe(
      "place de l'independance",
    );
    expect(normalizeQuery('Hôpital du Point-G')).toBe('hopital du point-g');
  });

  it('garde les lettres du bambara que NFD ne décompose pas', () => {
    expect(normalizeQuery('Ɲɛrɛla')).toContain('ɲɛrɛla'.slice(0, 1));
  });
});

describe('queryTokens', () => {
  it('ignore les articles d’une lettre', () => {
    expect(queryTokens("place de l'independance")).toEqual([
      'place',
      'de',
      'independance',
    ]);
  });
});

describe('categoriesFor', () => {
  it('reconnaît un type de lieu, au pluriel aussi', () => {
    expect(categoriesFor('pharmacie')).toEqual(['pharmacy']);
    expect(categoriesFor('pharmacies')).toEqual(['pharmacy']);
    expect(categoriesFor('hotels')).toEqual(['hotel', 'guest_house', 'hostel']);
  });

  it('ne prend pas un nom propre pour un type', () => {
    expect(categoriesFor('pharmacie du marche')).toEqual([]);
    expect(categoriesFor('sotuba')).toEqual([]);
  });
});

describe('typeQuery', () => {
  it('un type seul : toute la catégorie', () => {
    expect(typeQuery('pharmacie')).toEqual({
      categories: ['pharmacy'],
      rest: [],
    });
  });

  it('un type et un nom : la catégorie, et le nom à retrouver', () => {
    expect(typeQuery('hopital du point g')).toEqual({
      categories: ['hospital'],
      rest: ['point'],
    });
  });

  it('pas de type reconnu : une rue, un quartier', () => {
    expect(typeQuery("avenue de l'oua")).toBeNull();
    expect(typeQuery('sotuba')).toBeNull();
  });

  it('deux types : ambigu, on le traite comme un nom', () => {
    expect(typeQuery('hotel restaurant')).toBeNull();
  });
});

describe('tokenCoverage', () => {
  it('compte la part des mots trouvés, sans les mots-outils', () => {
    const name = 'aeroport international president modibo keita - senou';
    expect(tokenCoverage(name, 'aeroport bamako senou')).toBeCloseTo(2 / 3);
    expect(tokenCoverage(name, 'aeroport du senou')).toBe(1);
  });

  it('une rue qui ne partage qu’un mot passe derrière le lieu plus complet', () => {
    const airport = score({
      kind: 'fuzzy',
      similarity: 0.3,
      coverage: tokenCoverage(
        'aeroport international senou',
        'aeroport bamako senou',
      ),
    });
    const street = score({
      kind: 'fuzzy',
      similarity: 0.3,
      coverage: tokenCoverage('bamako', 'aeroport bamako senou'),
    });
    expect(airport).toBeGreaterThan(street);
  });
});

describe('matchKind', () => {
  it('distingue exact, préfixe, mot, contenu', () => {
    expect(matchKind('rue 14 ', 'rue 14')).toBe('exact');
    expect(matchKind('rue 14 bis', 'rue 14')).toBe('prefix');
    expect(matchKind('grande rue 14', 'rue 14')).toBe('word');
    expect(matchKind('pharmacie guerrerue', 'rue')).toBe('contains');
    expect(matchKind('avenue', 'avenu')).toBe('prefix');
  });
});

describe('score', () => {
  it('une correspondance exacte lointaine bat un simple « contient » tout proche', () => {
    const exactFar = score({
      kind: 'exact',
      similarity: 1,
      distanceMeters: 20000,
    });
    const containsNear = score({
      kind: 'contains',
      similarity: 0.4,
      distanceMeters: 0,
    });
    expect(exactFar).toBeGreaterThan(containsNear);
  });

  it('à correspondance égale, le plus proche passe devant', () => {
    const near = score({
      kind: 'prefix',
      similarity: 0.6,
      distanceMeters: 300,
    });
    const far = score({
      kind: 'prefix',
      similarity: 0.6,
      distanceMeters: 9000,
    });
    expect(near).toBeGreaterThan(far);
  });

  it('à correspondance égale, la grande route passe avant la ruelle', () => {
    const main = score({ kind: 'exact', similarity: 1, roadClass: 'primary' });
    const alley = score({ kind: 'exact', similarity: 1, roadClass: 'service' });
    expect(main).toBeGreaterThan(alley);
  });
});
