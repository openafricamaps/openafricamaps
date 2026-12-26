import {
  cronMatchedBetween,
  cronMatches,
  insideWindow,
  isDue,
  parseCron,
  parseSchedule,
  parseWindow,
} from './update-schedule';

/** Local time, like the scheduler. */
const at = (iso: string) => new Date(iso);

describe('parseSchedule', () => {
  it('defaults to weekly', () => {
    expect(parseSchedule(undefined)).toEqual({
      kind: 'period',
      name: 'weekly',
    });
    expect(parseSchedule('  ')).toEqual({ kind: 'period', name: 'weekly' });
  });

  it('reads presets, case-insensitively', () => {
    expect(parseSchedule('Manual')).toEqual({ kind: 'manual' });
    expect(parseSchedule('DAILY')).toEqual({ kind: 'period', name: 'daily' });
    expect(parseSchedule('monthly')).toEqual({
      kind: 'period',
      name: 'monthly',
    });
  });

  it('reads a cron expression and rejects garbage', () => {
    expect(parseSchedule('0 3 * * 1').kind).toBe('cron');
    expect(() => parseSchedule('hourly')).toThrow(/manual, daily/);
    expect(() => parseSchedule('61 * * * *')).toThrow(/Invalid cron field/);
  });
});

describe('update window', () => {
  it('defaults to the night, like docker-compose.yml', () => {
    expect(parseWindow('')).toEqual(parseWindow('02:00-05:00'));
    expect(parseWindow(undefined)).toEqual(parseWindow('02:00-05:00'));
  });

  it('is any time without a window', () => {
    expect(insideWindow(null, at('2026-11-16T14:00:00'))).toBe(true);
  });

  it('includes the start and excludes the end', () => {
    const window = parseWindow('02:00-05:00');
    expect(insideWindow(window, at('2026-11-16T02:00:00'))).toBe(true);
    expect(insideWindow(window, at('2026-11-16T04:59:00'))).toBe(true);
    expect(insideWindow(window, at('2026-11-16T05:00:00'))).toBe(false);
  });

  it('wraps past midnight', () => {
    const window = parseWindow('22:00-04:00');
    expect(insideWindow(window, at('2026-11-16T23:30:00'))).toBe(true);
    expect(insideWindow(window, at('2026-11-16T03:00:00'))).toBe(true);
    expect(insideWindow(window, at('2026-11-16T12:00:00'))).toBe(false);
  });

  it('rejects malformed windows', () => {
    expect(() => parseWindow('2h-5h')).toThrow(/OAM_UPDATE_WINDOW/);
    expect(() => parseWindow('25:00-05:00')).toThrow(/invalid time/);
  });
});

describe('isDue', () => {
  const window = parseWindow('02:00-05:00');

  it('never schedules a country that was never imported', () => {
    expect(
      isDue({
        schedule: parseSchedule('daily'),
        window: null,
        lastCheck: null,
        now: at('2026-11-16T03:00:00'),
      }),
    ).toBe(false);
  });

  it('never schedules manual countries', () => {
    expect(
      isDue({
        schedule: parseSchedule('manual'),
        window: null,
        lastCheck: at('2020-01-01T00:00:00'),
        now: at('2026-11-16T03:00:00'),
      }),
    ).toBe(false);
  });

  it('runs a daily check once per night, even if yesterday ran a bit later', () => {
    const schedule = parseSchedule('daily');
    const lastCheck = at('2026-11-15T02:10:00');
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-16T02:05:00') }),
    ).toBe(true);
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-15T04:00:00') }),
    ).toBe(false);
  });

  it('waits for the window', () => {
    const schedule = parseSchedule('daily');
    const lastCheck = at('2026-11-14T02:10:00');
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-16T14:00:00') }),
    ).toBe(false);
  });

  it('runs weekly checks after seven days', () => {
    const schedule = parseSchedule('weekly');
    const lastCheck = at('2026-11-09T03:00:00');
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-15T03:00:00') }),
    ).toBe(false);
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-16T03:00:00') }),
    ).toBe(true);
  });

  it('lets a cron expression carry its own time, ignoring the window', () => {
    const schedule = parseSchedule('30 14 * * *');
    const lastCheck = at('2026-11-15T14:30:00');
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-16T14:29:00') }),
    ).toBe(false);
    expect(
      isDue({ schedule, window, lastCheck, now: at('2026-11-16T14:35:00') }),
    ).toBe(true);
  });
});

describe('cron', () => {
  it('handles lists, ranges and steps', () => {
    const fields = parseCron('*/15 2-4 * * 1,3,5');
    // 2026-11-16 is a Monday.
    expect(cronMatches(fields, at('2026-11-16T02:45:00'))).toBe(true);
    expect(cronMatches(fields, at('2026-11-16T02:50:00'))).toBe(false);
    expect(cronMatches(fields, at('2026-11-17T02:45:00'))).toBe(false);
  });

  it('treats 7 as Sunday', () => {
    // 2026-11-15 is a Sunday.
    expect(cronMatches(parseCron('0 3 * * 7'), at('2026-11-15T03:00:00'))).toBe(
      true,
    );
  });

  it('ORs day-of-month and day-of-week when both are set, like cron', () => {
    const fields = parseCron('0 3 1 * 1');
    expect(cronMatches(fields, at('2026-11-16T03:00:00'))).toBe(true); // Monday
    expect(cronMatches(fields, at('2026-12-01T03:00:00'))).toBe(true); // 1st
    expect(cronMatches(fields, at('2026-11-18T03:00:00'))).toBe(false);
  });

  it('finds a match in an interval, excluding its start', () => {
    const fields = parseCron('0 3 * * *');
    expect(
      cronMatchedBetween(
        fields,
        at('2026-11-16T03:00:00'),
        at('2026-11-16T10:00:00'),
      ),
    ).toBe(false);
    expect(
      cronMatchedBetween(
        fields,
        at('2026-11-16T02:59:00'),
        at('2026-11-16T03:00:00'),
      ),
    ).toBe(true);
  });
});
