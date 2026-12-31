import { setting } from './runtime-settings';

export const DEFAULT_RUSH_HOURS = '07:30-09:30,17:00-19:30';
export const DEFAULT_RUSH_DAYS = 'mon,tue,wed,thu,fri';
export const WEEK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** `07:30-09:30,17:00-19:30` as minutes of the day. Throws when it is not usable. */
export function parseRushHours(text: string): Array<[number, number]> {
  return text.split(',').map((range) => {
    const found = /^\s*(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})\s*$/.exec(range);
    const [h1, m1, h2, m2] = (found ?? []).slice(1).map(Number);
    const [from, to] = [h1 * 60 + m1, h2 * 60 + m2];
    if (!found || m1 > 59 || m2 > 59 || to > 24 * 60 || from >= to) {
      throw new Error(
        `use times such as ${DEFAULT_RUSH_HOURS}, each one ending after it starts`,
      );
    }
    return [from, to];
  });
}

/** `mon,tue` as a list. Throws on a day that does not exist. */
export function parseRushDays(text: string): string[] {
  const days = text.split(',').map((day) => day.trim().toLowerCase());
  if (days.some((day) => !WEEK_DAYS.includes(day))) {
    throw new Error(`use days among ${WEEK_DAYS.join(', ')}`);
  }
  return days;
}

const usable = <T>(name: string, fallback: string, parse: (t: string) => T) => {
  try {
    return parse(setting(name)?.trim() || fallback);
  } catch {
    return parse(fallback);
  }
};

/** `weekday` in three letters, such as `Mon`. */
export function isRushHour(weekday: string, minutesOfDay: number): boolean {
  return (
    usable('OAM_RUSH_DAYS', DEFAULT_RUSH_DAYS, parseRushDays).includes(
      weekday.toLowerCase(),
    ) &&
    usable('OAM_RUSH_HOURS', DEFAULT_RUSH_HOURS, parseRushHours).some(
      ([from, to]) => minutesOfDay >= from && minutesOfDay <= to,
    )
  );
}
