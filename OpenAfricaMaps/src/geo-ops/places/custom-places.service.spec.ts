import { PLACE_WRITE_CACHE_PATTERNS } from '../../common/cache-keys';
import type { PrismaService } from '../../prisma/prisma.service';
import type { RedisService } from '../../redis/redis.service';
import { CustomPlacesService } from './custom-places.service';

describe('CustomPlacesService.deleteByExternalId', () => {
  const deleteMany = jest.fn();
  const delByPatterns = jest.fn().mockResolvedValue(undefined);
  const service = new CustomPlacesService(
    { place: { deleteMany } } as unknown as PrismaService,
    { delByPatterns } as unknown as RedisService,
  );
  beforeEach(() => delByPatterns.mockClear());

  it('efface les listes en cache : un lieu supprimé ne doit plus apparaître', async () => {
    deleteMany.mockResolvedValue({ count: 1 });
    await service.deleteByExternalId('depot-1');
    expect(delByPatterns).toHaveBeenCalledWith(PLACE_WRITE_CACHE_PATTERNS);
  });

  it('laisse le cache en place quand rien n’a changé', async () => {
    deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.deleteByExternalId('inconnu')).rejects.toThrow();
    expect(delByPatterns).not.toHaveBeenCalled();
  });
});
