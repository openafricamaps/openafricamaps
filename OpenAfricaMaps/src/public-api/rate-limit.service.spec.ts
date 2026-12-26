import { RateLimitService } from './rate-limit.service';
import type { RedisAtomicService } from '../redis/redis-atomic.service';

describe('RateLimitService', () => {
  it('increments weighted cost in Redis when available', async () => {
    const incrementByWithTtl = jest.fn().mockResolvedValue(15);
    const service = new RateLimitService({
      incrementByWithTtl,
    } as unknown as RedisAtomicService);

    const res = await service.consume('key:abc', 60, 5);
    expect(incrementByWithTtl).toHaveBeenCalledWith(
      expect.stringMatching(/^oam:ratelimit:key:abc:\d+$/),
      5,
      60,
    );
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(45);
  });

  it('falls back to a bounded in-memory limiter when Redis returns null', async () => {
    const service = new RateLimitService({
      incrementByWithTtl: jest.fn().mockResolvedValue(null),
    } as unknown as RedisAtomicService);

    const first = await service.consume('ip:1.2.3.4', 10, 6);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(4);

    const second = await service.consume('ip:1.2.3.4', 10, 5);
    expect(second.allowed).toBe(false);
    expect(second.remaining).toBe(0);
  });
});
