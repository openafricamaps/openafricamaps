import { parseArgs } from './oam';

describe('oam argument parsing', () => {
  it('defaults to help', () => {
    expect(parseArgs([]).command).toBe('help');
  });

  it('separates arguments, boolean flags and value flags', () => {
    const parsed = parseArgs([
      'add',
      'ml',
      'sn',
      '--schedule',
      'daily',
      '--wait',
    ]);
    expect(parsed.command).toBe('add');
    expect(parsed.args).toEqual(['ml', 'sn']);
    expect(parsed.flags.get('schedule')).toBe('daily');
    expect(parsed.flags.get('wait')).toBe(true);
  });

  it('does not swallow an argument after a boolean flag', () => {
    const parsed = parseArgs(['update', '--force', 'ml']);
    expect(parsed.flags.get('force')).toBe(true);
    expect(parsed.args).toEqual(['ml']);
  });
});
