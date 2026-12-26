import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../prisma/prisma.service';
import { LocalGeocodingProvider } from './local.provider';

interface Poi {
  id: string;
  name: string;
  lat: number;
}

describe('LocalGeocodingProvider.search', () => {
  let pois: Poi[];
  let sql: string[];
  /** Number of points sent to each address lookup. */
  let lookups: number[];

  const prisma = {
    $queryRaw: jest.fn((query: Prisma.Sql) => {
      sql.push(query.sql);
      if (query.sql.includes('WITH ORDINALITY')) {
        const count = (query.values[0] as number[]).length;
        lookups.push(count);
        return Promise.resolve(
          Array.from({ length: count }, (_, i) => ({
            i: i + 1,
            suburb: null,
            city: 'Bamako',
            state: null,
            countryCode: 'ML',
            countryName: 'Mali',
          })),
        );
      }
      const isNameSearch =
        query.sql.includes('FROM places p') &&
        !query.sql.includes('geoContext');
      return Promise.resolve(
        isNameSearch
          ? pois.map((p) => ({
              ...p,
              category: 'yes',
              osmKey: 'place=yes',
              address: null,
              nameSearch: p.name.toLowerCase(),
              lng: -8,
              sim: 1,
              dist: null,
            }))
          : [],
      );
    }),
  } as unknown as PrismaService;
  const provider = new LocalGeocodingProvider(prisma);

  beforeEach(() => {
    sql = [];
    lookups = [];
    pois = [];
  });

  /** `count` places of the same name, 1 km apart or all at the same spot. */
  const named = (name: string, count: number, apart: boolean): Poi[] =>
    Array.from({ length: count }, (_, i) => ({
      id: `${name}${i}`,
      name,
      lat: 12 + (apart ? i / 100 : 0),
    }));

  it('looks up the address of the results only, not of every candidate', async () => {
    pois = named('Sahel', 12, true);
    expect(await provider.search('sahel', { limit: 4 })).toHaveLength(4);
    expect(lookups).toEqual([4]);
  });

  it('goes further when places mapped twice leave the list short', async () => {
    pois = [...named('Sahel', 4, false), ...named('Sahel Vert', 3, true)];
    const results = await provider.search('sahel', { limit: 4 });
    expect(results.map((r) => r.displayName)).toEqual([
      'Sahel, Bamako',
      'Sahel Vert, Bamako',
      'Sahel Vert, Bamako',
      'Sahel Vert, Bamako',
    ]);
    expect(lookups).toEqual([4, 3]);
  });

  it('gives the name index its two longest words when one may be missing', async () => {
    await provider.search('grand hopital du mali');
    const names = sql.find((q) => q.includes('::int') && !q.includes('UNION'))!;
    // Without this OR, counting the words would read the whole table.
    expect(names).toMatch(/LIKE \? OR p\."nameNormalized" LIKE \?\)/);
  });

  it('does not read every school to find those of one neighbourhood', async () => {
    await provider.search('ecole hamdallaye');
    const ofType = sql.find((q) => q.includes('geoContext'))!;
    expect(ofType.match(/LIKE ANY/g)).toHaveLength(3);
    expect(ofType).not.toMatch(/FROM\s+places p\s+JOIN countries/);
  });
});
