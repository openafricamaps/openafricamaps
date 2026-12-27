import { describe, expect, it, vi } from 'vitest';
import { memo } from '../../src/common/memo.js';

describe('réponses gardées', () => {
  it('demande une seule fois, même en même temps', async () => {
    const read = vi.fn((name: string) => Promise.resolve(name.toUpperCase()));
    const ask = memo((name: string) => name, read, { minutes: 1, most: 10 });
    expect(await Promise.all([ask('a'), ask('a'), ask('b')])).toEqual(['A', 'A', 'B']);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('ne garde pas une erreur, et oublie les plus vieilles', async () => {
    let broken = true;
    const read = vi.fn((name: string) => (broken ? Promise.reject(new Error('panne')) : Promise.resolve(name)));
    const ask = memo((name: string) => name, read, { minutes: 1, most: 1 });
    await expect(ask('a')).rejects.toThrow('panne');
    broken = false;
    expect(await ask('a')).toBe('a');
    await ask('b');
    await ask('a');
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('redemande après le délai', async () => {
    vi.useFakeTimers();
    const read = vi.fn(() => Promise.resolve(1));
    const ask = memo(() => 'x', read, { minutes: 5, most: 10 });
    await ask();
    vi.advanceTimersByTime(5 * 60_000 + 1);
    await ask();
    expect(read).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
