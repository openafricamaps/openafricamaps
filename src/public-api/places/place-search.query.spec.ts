import type { PrismaService } from '../../prisma/prisma.service';
import { encodeCursor } from '../pagination';
import { PublicApiError } from '../public-api.errors';
import { listPlacesByFilters } from './place-search.query';

describe('listPlacesByFilters — pagination', () => {
  const queryRaw = jest.fn();
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  beforeEach(() => queryRaw.mockReset().mockResolvedValue([]));

  it('refuse, avant toute requête, un curseur émis sans tri de pertinence', async () => {
    const cursor = encodeCursor({ id: 'n1' });
    await expect(
      listPlacesByFilters(prisma, { query: 'marche', limit: 20, cursor }),
    ).rejects.toBeInstanceOf(PublicApiError);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('accepte ce même curseur sans texte, où l’identifiant suffit', async () => {
    const cursor = encodeCursor({ id: 'n1' });
    const page = await listPlacesByFilters(prisma, { limit: 20, cursor });
    expect(page.places).toEqual([]);
  });
});
