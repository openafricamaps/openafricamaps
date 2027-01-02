import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { LatLng } from '../../coordinates';
import { LocalGeocodingProvider } from './local.provider';

interface Poi {
  id: string;
  name: string;
  lat: number;
  category?: string;
  dist?: number;
}

describe('LocalGeocodingProvider.search', () => {
  let pois: Poi[];
  let streets: object[];
  let sql: string[];
  /** Number of points sent to each address lookup. */
  let lookups: number[];
  let ready: string[];
  /** Countries given to each query on streets or places. */
  let searchedIn: unknown[];

  const prisma = {
    $queryRaw: jest.fn((query: Prisma.Sql) => {
      sql.push(query.sql);
      if (query.sql.includes('SELECT c.id FROM countries')) {
        return Promise.resolve(ready.map((id) => ({ id })));
      }
      if (query.sql.includes('"countryId" = ANY')) {
        searchedIn.push(query.values.find(Array.isArray));
      }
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
      if (query.sql.includes('FROM streets s')) return Promise.resolve(streets);
      const isNameSearch =
        query.sql.includes('FROM places p') &&
        !query.sql.includes('geoContext');
      return Promise.resolve(
        isNameSearch
          ? pois.map((p) => ({
              category: 'yes',
              osmKey: 'place=yes',
              address: null,
              nameSearch: p.name.toLowerCase(),
              lng: -8,
              sim: 1,
              dist: null,
              ...p,
            }))
          : [],
      );
    }),
  } as unknown as PrismaService;
  const provider = new LocalGeocodingProvider(prisma);

  beforeEach(() => {
    sql = [];
    lookups = [];
    ready = ['ml'];
    searchedIn = [];
    pois = [];
    streets = [];
  });

  /** `count` places of the same name, 1 km apart or all at the same spot. */
  const named = (name: string, count: number, apart: boolean): Poi[] =>
    Array.from({ length: count }, (_, i) => ({
      id: `${name}${i}`,
      name,
      lat: 12 + (apart ? i / 100 : 0),
    }));

  it('gives the countries themselves to each query, and not a subquery', async () => {
    await provider.search('pharmacie', { countryCodes: ['ml'] });
    expect(searchedIn).toEqual([['ml'], ['ml'], ['ml']]);
    expect(sql.filter((q) => q.includes('FROM countries'))).toHaveLength(1);
  });

  it('finds nothing in a country that is not ready', async () => {
    ready = [];
    await expect(
      provider.search('pharmacie', { countryCodes: ['ng'] }),
    ).resolves.toEqual([]);
    expect(sql).toHaveLength(1);
  });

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

  it('puts the mosque of that name before a far street of that name', async () => {
    const name = 'grande mosquee';
    const category = 'place_of_worship';
    pois = [{ id: 'm', name, lat: 12.6, category, dist: 3_000 }];
    streets = [
      {
        name,
        searchText: name,
        roadClass: 'residential',
        lat: 14.7,
        lng: -17,
        sim: 1,
        dist: 1_033_000,
      },
    ];
    const results = await provider.search(name);
    expect(results.map((r) => r.providerId)).toEqual([
      'place:m',
      `street:${name}`,
    ]);
  });

  it('takes the nearest places for a type alone, the closest names otherwise', async () => {
    const order = async (query: string, bias?: LatLng) => {
      sql = [];
      await provider.search(query, { bias });
      return sql
        .filter((q) => /FROM\s+places p/.test(q))
        .filter((q) => !q.includes('ST_DWithin(p.location'))
        .map((q) => (/ORDER BY p\.location <->/.test(q) ? 'nearest' : 'name'));
    };
    const bamako = { latitude: 12.64, longitude: -8 };
    await expect(order('hotel', bamako)).resolves.toEqual([
      'nearest',
      'nearest',
    ]);
    await expect(order('hotel')).resolves.toEqual(['name', 'name']);
    await expect(order('azalai', bamako)).resolves.toEqual(['name']);
  });

  it('reads the whole continent only when there are too few places around', async () => {
    const bias = { latitude: 12.64, longitude: -8 };
    const searches = async (query: string) => {
      sql = [];
      await provider.search(query, { bias });
      return sql
        .filter((q) => /FROM places p/.test(q) && !q.includes('geoContext'))
        .map((q) => (q.includes('ST_DWithin(p.location') ? 'around' : 'all'));
    };
    pois = named('Hotel', 60, true);
    expect(await searches('hotel')).toEqual(['around']);
    pois = named('Hotel', 59, true);
    expect(await searches('hotel')).toEqual(['around', 'all']);
    expect(await searches('hotel amitie')).toEqual(['all']);
  });

  it('compares a point with the box of a country before its boundary', async () => {
    pois = named('Sahel', 1, true);
    await provider.search('sahel');
    const where = sql.find((q) => q.includes('WITH ORDINALITY'))!;
    expect(where).toMatch(/c\.boundary && p\.g AND ST_Covers/);
  });

  it('does not read every school to find those of one neighbourhood', async () => {
    await provider.search('ecole hamdallaye');
    const ofType = sql.find((q) => q.includes('geoContext'))!;
    expect(ofType.match(/LIKE ANY/g)).toHaveLength(3);
    expect(ofType).not.toMatch(/FROM\s+places p\s+LEFT JOIN/);
  });
});
