import type { TransportMode } from './routing.types';
import { numberSetting } from '../../settings/number-settings';
import { isRushHour } from '../../settings/rush-hours';
import { setting } from '../../settings/runtime-settings';

/**
 * Lengthens the travel times at rush hour, as there is no live traffic data.
 * Off by default; `OAM_TRAFFIC_PROFILE=urban` turns it on. The hours, the days
 * and the lengthening are settings too: the weekend is not the same everywhere.
 */
export function congestionMultiplier(
  departureTime?: Date,
  timezone?: string,
  mode: TransportMode = 'driving',
): number {
  if (!trafficProfileEnabled()) return 1.0;
  if (mode === 'walking' || mode === 'cycling') {
    return 1.0;
  }

  const when = departureTime ?? new Date();
  const { hour, minute, weekday } = localClock(when, timezone);
  if (!isRushHour(weekday, hour * 60 + minute)) return 1.0;

  return numberSetting(
    mode === 'motorcycle' || mode === 'tricycle'
      ? 'OAM_RUSH_FACTOR_MOTO'
      : 'OAM_RUSH_FACTOR',
  );
}

export function trafficProfileEnabled(): boolean {
  const profile = setting('OAM_TRAFFIC_PROFILE')?.trim().toLowerCase();
  return Boolean(profile) && profile !== 'off' && profile !== 'none';
}

function localClock(
  date: Date,
  timezone?: string,
): { hour: number; minute: number; weekday: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      hour12: false,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(date);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? '';
    return {
      weekday: get('weekday'),
      hour: Number(get('hour')) % 24,
      minute: Number(get('minute')) || 0,
    };
  } catch {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return {
      weekday: dayNames[date.getUTCDay()] ?? 'Mon',
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
    };
  }
}
