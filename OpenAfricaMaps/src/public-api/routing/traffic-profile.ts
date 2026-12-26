import type { TransportMode } from './routing.types';
import { setting } from '../../settings/runtime-settings';

/**
 * Historical urban congestion multiplier for Africa when real-time probe data
 * is unavailable. Disabled by default (`1.0`); enabled when
 * `OAM_TRAFFIC_PROFILE=urban` (or custom JSON schedule).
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
  if (weekday === 'Sat' || weekday === 'Sun') {
    return 1.0;
  }

  const minutesOfDay = hour * 60 + minute;
  const isMorningPeak =
    minutesOfDay >= 7 * 60 + 30 && minutesOfDay <= 9 * 60 + 30;
  const isEveningPeak = minutesOfDay >= 17 * 60 && minutesOfDay <= 19 * 60 + 30;

  if (!isMorningPeak && !isEveningPeak) {
    return 1.0;
  }

  if (mode === 'motorcycle' || mode === 'tricycle') {
    return 1.15;
  }
  return 1.35;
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
