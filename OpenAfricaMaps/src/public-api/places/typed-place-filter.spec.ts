import type { PrismaService } from '../../prisma/prisma.service';
import {
  listPlacesByFilters,
  listPlacesByProximity,
} from './place-search.query';
import { typedPlaceFilter } from './typed-place-filter.sql';

const BAMAKO = { latitude: 12.6392, longitude: -8.0028 };

describe('typedPlaceFilter', () => {
  it('sépare le type du quartier demandé', () => {
    const values = typedPlaceFilter('Pharmacie Hamdallaye')?.values;
    expect(values).toContainEqual(['pharmacy']);
    expect(values).toContain('%hamdallaye%');
  });

  it('exige chaque mot, le plus long lisant l’index', () => {
    const filter = typedPlaceFilter('école kalaban coura');
    expect(filter?.values).toEqual(
      expect.arrayContaining(['%kalaban%', '%coura%']),
    );
  });

  it('garde la lettre seule d’un nom, mais pas un article', () => {
    expect(typedPlaceFilter('hôpital point g')?.values).toContain('% g %');
    expect(typedPlaceFilter('hotel de l amitie')?.values).not.toContain(
      '% l %',
    );
    expect(typedPlaceFilter("hôtel de l'amitié")?.values).not.toContain(
      '% l %',
    );
  });

  it('distingue mosquées et églises, que OSM range ensemble', () => {
    expect(typedPlaceFilter('mosquée badala')?.values).toContain('muslim');
    expect(typedPlaceFilter('église badala')?.values).toContain('christian');
    expect(typedPlaceFilter('banque badala')?.values).not.toContain('muslim');
  });

  it('neutralise les jokers saisis par l’appelant', () => {
    expect(typedPlaceFilter('pharmacie hamda_laye')?.values).toContain(
      '%pharmacie hamda\\_laye%',
    );
  });

  it.each(['pharmacie', 'badala', 'hotel restaurant', '', undefined])(
    'laisse « %s » à la recherche par nom',
    (text) => expect(typedPlaceFilter(text)).toBeNull(),
  );
});

describe('recherche « type + quartier »', () => {
  const queryRaw = jest.fn();
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  beforeEach(() => queryRaw.mockReset().mockResolvedValue([]));

  it('revient à la recherche par nom quand le quartier est inconnu', async () => {
    await listPlacesByFilters(prisma, { query: 'pharmacie zzz', limit: 5 });
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('ne lance qu’une requête pour un type seul', async () => {
    await listPlacesByFilters(prisma, { query: 'pharmacie', limit: 5 });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('cherche un quartier au-delà du rayon par défaut, sauf rayon demandé', async () => {
    const query = { query: 'pharmacie faladie', near: BAMAKO, limit: 5 };
    await listPlacesByProximity(prisma, query);
    const [typed, byName] = queryRaw.mock.calls as unknown[][];
    expect(typed).toContain(50000);
    expect(byName).toContain(5000);

    queryRaw.mockClear();
    await listPlacesByProximity(prisma, { ...query, radiusMeters: 800 });
    expect((queryRaw.mock.calls as unknown[][])[0]).toContain(800);
  });
});
