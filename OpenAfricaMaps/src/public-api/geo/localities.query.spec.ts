import { Prisma } from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import { PublicErrorCode } from '../public-api.errors';
import { findLocality, listLocalities } from './localities.query';
import type { LocalityListParams } from './locality-filters';

const BADALABOUGOU = {
  id: 'loc_1',
  name: 'Badalabougou',
  slug: 'badalabougou',
  kind: 'NEIGHBOURHOOD',
  adminAreaId: 'area_1',
  code: 'ML',
  lat: 12.6231,
  lng: -7.9966,
};

/** A fake client that gives `rows` and keeps the SQL that it was sent. */
function database(...rows: object[]) {
  const sent: Prisma.Sql[] = [];
  const $queryRaw = (strings: TemplateStringsArray, ...values: unknown[]) => {
    sent.push(Prisma.sql(strings, ...values));
    return Promise.resolve(rows);
  };
  return { prisma: { $queryRaw } as unknown as PrismaService, sent };
}

async function orderOf(params: Partial<LocalityListParams>) {
  const { prisma, sent } = database();
  await listLocalities(prisma, { limit: 5, ...params });
  return sent[0].sql.slice(sent[0].sql.lastIndexOf('ORDER BY'));
}

describe('listLocalities — ordre des réponses', () => {
  it('donne le nom exact d’abord, puis les débuts de nom, puis les autres', async () => {
    // « Badalabougou » arrivait au rang 43, derrière « Badala » et les autres.
    const order = await orderOf({ query: ' Badalabougou ' });

    const steps = [
      '"nameNormalized" = ',
      'starts_with(',
      'position(',
      'similarity(',
      'l.name ASC, l.id ASC',
    ].map((step) => order.indexOf(step));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('reste alphabétique sans nom cherché', async () => {
    const alphabetical = /^ORDER BY l\.name ASC, l\.id ASC\s+LIMIT/;

    expect(await orderOf({ countryCode: 'ml' })).toMatch(alphabetical);
    expect(await orderOf({ query: '  ' })).toMatch(alphabetical);
  });
});

describe('findLocality', () => {
  it('ne joint le contour que s’il est demandé', async () => {
    const { prisma, sent } = database(BADALABOUGOU);

    const locality = await findLocality(prisma, 'loc_1', false);

    expect(locality).toEqual({
      id: 'loc_1',
      name: 'Badalabougou',
      slug: 'badalabougou',
      kind: 'NEIGHBOURHOOD',
      countryCode: 'ML',
      areaId: 'area_1',
      location: { latitude: 12.6231, longitude: -7.9966 },
    });
    expect(sent[0].values).toContain('loc_1');
    expect(sent[0].sql).not.toContain('ST_AsGeoJSON');
  });

  it('rend `boundary: null` quand la localité n’a pas de contour', async () => {
    // The list leaves these localities out; asked by its id, one must be given.
    const { prisma, sent } = database({
      ...BADALABOUGOU,
      boundary: null,
      boundarySource: 'OSM',
    });

    const locality = await findLocality(prisma, 'loc_1', true);

    expect(locality).toMatchObject({
      boundary: null,
      boundaryIsApproximate: false,
    });
    expect(sent[0].sql).not.toContain('boundary IS NOT NULL');
  });

  it('dit si le contour est estimé', async () => {
    const boundary = { type: 'MultiPolygon', coordinates: [] };
    const { prisma } = database({
      ...BADALABOUGOU,
      boundary: JSON.stringify(boundary),
      boundarySource: 'DERIVED_VORONOI',
    });

    expect(await findLocality(prisma, 'loc_1', true)).toMatchObject({
      boundary,
      boundaryIsApproximate: true,
    });
  });

  it('répond « introuvable » à un identifiant inconnu', async () => {
    await expect(
      findLocality(database().prisma, 'nope', false),
    ).rejects.toMatchObject({ code: PublicErrorCode.RESOURCE_NOT_FOUND });
  });
});
