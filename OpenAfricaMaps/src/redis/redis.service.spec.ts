import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisConnection } from './redis-connection';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisService,
        RedisConnection,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'REDIS_URL') return undefined;
              if (key === 'REDIS_HOST') return '127.0.0.1';
              if (key === 'REDIS_PORT') return 6379;
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<RedisService>(RedisService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Graceful degradation when Redis is disconnected', () => {
    it('get() should return null without throwing error', async () => {
      const result = await service.get('any-key');
      expect(result).toBeNull();
    });

    it('set() should not throw when disconnected', async () => {
      await expect(
        service.set('any-key', { foo: 'bar' }, 60),
      ).resolves.not.toThrow();
    });

    it('del() should not throw when disconnected', async () => {
      await expect(service.del('any-key')).resolves.not.toThrow();
    });

    it('delByPattern() should return 0 without throwing', async () => {
      const deleted = await service.delByPattern('oam:*');
      expect(deleted).toBe(0);
    });

    it('remember() should execute fallback function and return its result', async () => {
      const fallbackMock = jest
        .fn()
        .mockResolvedValue({ id: 'place-1', name: 'Restaurant Djoliba' });
      const result = await service.remember(
        'oam:places:test',
        300,
        fallbackMock,
      );

      expect(fallbackMock).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ id: 'place-1', name: 'Restaurant Djoliba' });
    });

    it('healthCheck() should return false when disconnected', async () => {
      const healthy = await service.healthCheck();
      expect(healthy).toBe(false);
    });
  });
});
