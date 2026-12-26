import { timeZoneAt } from './time-zone';

describe('timeZoneAt', () => {
  const winter = new Date('2026-12-24T23:30:00Z');

  it.each([
    ['Africa/Bamako', 0, '2026-12-24T23:30:00+00:00'],
    ['Africa/Nairobi', 180, '2026-12-25T02:30:00+03:00'],
    ['Atlantic/Cape_Verde', -60, '2026-12-24T22:30:00-01:00'],
  ])('%s', (zone, utcOffsetMinutes, localTime) => {
    expect(timeZoneAt(zone, winter, 'fr')).toMatchObject({
      timeZone: zone,
      utcOffsetMinutes,
      localTime,
    });
  });

  it('follows summer time', () => {
    const summer = new Date('2026-07-01T12:00:00Z');
    expect(timeZoneAt('Africa/Cairo', winter, 'fr').utcOffsetMinutes).toBe(120);
    expect(timeZoneAt('Africa/Cairo', summer, 'fr').utcOffsetMinutes).toBe(180);
  });
});
