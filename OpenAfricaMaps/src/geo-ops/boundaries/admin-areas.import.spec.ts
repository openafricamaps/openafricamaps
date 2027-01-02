import type { PoolClient } from 'pg';
import { writeAdminAreas } from './admin-areas.import';
import type { AreaRow } from './boundary-file';

const area = (level: number, code: string, parent: string | null): AreaRow => ({
  level,
  code,
  parent,
  name: `${code} of level ${level}`,
  localType: null,
  names: [],
  geojson: '{"type":"MultiPolygon","coordinates":[]}',
});

/** A database that has `known`, and notes what it is asked. */
function database(known: Array<Record<string, unknown>> = []) {
  const queries: Array<{ text: string; params: unknown[] }> = [];
  const client = {
    query: (text: string, params: unknown[] = []) => {
      queries.push({ text, params });
      const areas = text.includes('"sourceRef" AS ref');
      return Promise.resolve({ rows: areas ? known : [] });
    },
  } as unknown as PoolClient;
  const at = (start: string) =>
    queries.findIndex(({ text }) => text.trim().startsWith(start));
  return { client, queries, at };
}

const country = { id: 'dj', code: 'DJ', name: 'Djibouti' };

describe('Administrative areas written again', () => {
  it('links the localities and places to the new areas, in the same transaction', async () => {
    const { client, queries, at } = database();
    await writeAdminAreas(client, country, {
      about: {},
      outline: null,
      areas: [area(1, 'DJ01', null)],
    });

    const end = at('COMMIT');
    const counted = at('ANALYZE admin_area');
    expect(counted).toBeGreaterThan(at('INSERT INTO admin_area\n'));
    for (const table of ['localities', 'places']) {
      const relinked = queries.findIndex(({ text }) =>
        text.includes(`UPDATE ${table} t SET "adminAreaId"`),
      );
      expect(relinked).toBeGreaterThan(counted);
      expect(relinked).toBeLessThan(end);
    }
  });

  it('keeps the areas that are still there, and removes the others', async () => {
    const { client, queries, at } = database([
      { id: 'one', level: 1, ref: 'DJ01', slug: 'djibouti' },
      { id: 'gone', level: 1, ref: 'DJ09', slug: 'former' },
    ]);
    await writeAdminAreas(client, country, {
      about: {},
      outline: null,
      areas: [area(1, 'DJ01', null)],
    });

    expect(queries[at('DELETE FROM admin_area ')].params).toEqual([['gone']]);
    expect(queries[at('UPDATE admin_area a SET')].params).toContain('one');
    expect(at('INSERT INTO admin_area\n')).toBe(-1);
    expect(at('DELETE FROM geo_names')).toBeLessThan(
      at('DELETE FROM admin_area '),
    );
  });

  it('does not mix two levels that use the same codes', async () => {
    const { client, queries } = database([
      { id: 'region', level: 2, ref: 'X1', slug: 'a' },
      { id: 'district', level: 3, ref: 'X1', slug: 'b' },
      { id: 'ward', level: 4, ref: 'W1', slug: 'c' },
    ]);
    await writeAdminAreas(client, country, {
      about: {},
      outline: null,
      areas: [area(2, 'X1', null), area(3, 'X1', 'X1'), area(4, 'W1', 'X1')],
    });

    const parents = queries.find(({ text }) =>
      text.includes('AS v(enfant, parent)'),
    );
    expect(parents?.params).toEqual(['district', 'region', 'ward', 'district']);
  });

  it('writes the names of the levels only when the file gives them', async () => {
    const without = database();
    await writeAdminAreas(without.client, country, {
      about: {},
      outline: null,
      areas: [area(1, 'DJ01', null)],
    });
    expect(without.at('DELETE FROM admin_level_labels')).toBe(-1);

    const { client, queries, at } = database();
    await writeAdminAreas(client, country, {
      about: { levels: { 1: { singular: 'Région', plural: 'Régions' } } },
      outline: null,
      areas: [area(1, 'DJ01', null)],
    });
    expect(queries[at('INSERT INTO admin_level_labels')].params).toEqual([
      'dj',
      1,
      'Région',
      'Régions',
    ]);
  });
});
