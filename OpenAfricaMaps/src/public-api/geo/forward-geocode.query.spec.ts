import { Prisma } from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import { forwardGeocode } from './forward-geocode.query';

/** Runs the query on a fake client and returns the SQL that it sent. */
async function sqlOf(bias?: { latitude: number; longitude: number }) {
  const $queryRaw = jest.fn((strings: TemplateStringsArray, ...values) => {
    sent = Prisma.sql(strings, ...values);
    return Promise.resolve([]);
  });
  let sent = Prisma.empty;
  await forwardGeocode({ $queryRaw } as unknown as PrismaService, {
    query: 'Hamdallaye',
    limit: 5,
    bias,
  });
  const order = sent.sql.slice(sent.sql.lastIndexOf('ORDER BY'));
  return { order, values: sent.values };
}

describe('forwardGeocode — ordre des homonymes', () => {
  it('classe d’abord par nom, puis par distance quand la position est connue', async () => {
    const { order, values } = await sqlOf({ latitude: 12.6, longitude: -8 });

    expect(order).toMatch(/^ORDER BY match DESC,\s+ST_Distance\(/);
    // PostGIS wants the longitude first.
    expect(values.slice(-3)).toEqual([-8, 12.6, 5]);
  });

  it('met le plus grand en premier sans position, dans un ordre stable', async () => {
    const { order } = await sqlOf();

    expect(order).toMatch(
      /^ORDER BY match DESC, size, score DESC, "entityId"\s+LIMIT/,
    );
  });
});
