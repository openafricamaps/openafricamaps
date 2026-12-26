import { evaluateOpeningHours } from './opening-hours';

describe('OSM opening_hours evaluator', () => {
  it('handles 24/7 and missing/unparseable values honestly', () => {
    expect(evaluateOpeningHours('24/7')).toBe(true);
    expect(evaluateOpeningHours(null)).toBeNull();
    expect(evaluateOpeningHours(undefined)).toBeNull();
    expect(evaluateOpeningHours('by appointment')).toBeNull();
  });

  it('evaluates weekday ranges and split shifts in local timezone', () => {
    // 2026-11-19 is a Thursday; 10:00Z in Africa/Bamako (UTC+0) and 10:00Z in Africa/Nairobi (UTC+3 = 13:00)
    const thu1000Z = new Date('2026-11-19T10:00:00Z');
    expect(
      evaluateOpeningHours('Mo-Fr 08:00-12:30, 14:30-19:00', {
        now: thu1000Z,
        timezone: 'Africa/Bamako',
      }),
    ).toBe(true);
    expect(
      evaluateOpeningHours('Mo-Fr 08:00-12:30, 14:30-19:00', {
        now: thu1000Z,
        timezone: 'Africa/Nairobi',
      }),
    ).toBe(false);
  });

  it('respects semicolon overrides (closed days) and overnight spans', () => {
    const sun1100Z = new Date('2026-11-22T11:00:00Z');
    expect(
      evaluateOpeningHours('Mo-Su 09:00-18:00; Su off', {
        now: sun1100Z,
        timezone: 'UTC',
      }),
    ).toBe(false);

    const fri0100Z = new Date('2026-11-20T01:00:00Z');
    expect(
      evaluateOpeningHours('Th-Sa 18:00-02:00', {
        now: fri0100Z,
        timezone: 'UTC',
      }),
    ).toBe(true);
  });
});
