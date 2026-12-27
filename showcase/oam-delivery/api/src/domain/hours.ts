import type { Hours } from '@contract';

const MINUTES_PER_DAY = 1440;
const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export interface OpenState {
  open: boolean;
  closesAt: string | null;
  opensAt: string | null;
}

/**
 * Ouvert ou non, et jusqu'à quand, à l'heure du commerce.
 *
 * Une fermeture plus petite que l'ouverture tombe le lendemain : « 18:00 à
 * 02:00 » est ouvert le soir, et encore après minuit.
 */
export function openState(hours: Hours, at: Date, timeZone: string): OpenState {
  const { day, minute } = localMoment(at, timeZone);
  const spans = weekSpans(hours);
  if (spans.length === 0) return { open: false, closesAt: null, opensAt: null };

  const now = day * MINUTES_PER_DAY + minute;
  const week = 7 * MINUTES_PER_DAY;
  let end = closingAfter(spans, now, week);
  if (end !== null) {
    // Deux plages qui se touchent, minuit compris, n'en font qu'une.
    for (let step = 0; step <= spans.length; step += 1) {
      const further = closingAfter(spans, end % week, week);
      if (further === null) return { open: true, closesAt: clock(end), opensAt: null };
      end = end - (end % week) + further;
    }
    return { open: true, closesAt: null, opensAt: null };
  }
  const start = Math.min(...spans.map((span) => span.from + (span.from <= now ? week : 0)));
  return { open: false, closesAt: null, opensAt: `${dayWord(day, start)}${clock(start)}` };
}

/** Fin de la plage qui contient ce moment, ou null. */
function closingAfter(spans: Span[], now: number, week: number): number | null {
  for (const span of spans) {
    // Une plage du dimanche soir peut finir le lundi : on la cherche aussi une semaine plus loin.
    for (const moment of [now, now + week]) {
      if (moment >= span.from && moment < span.to) return span.to - (moment - now);
    }
  }
  return null;
}

interface Span {
  from: number;
  to: number;
}

function weekSpans(hours: Hours): Span[] {
  return hours.flatMap((spans, day) =>
    spans.map(({ from, to }) => {
      const start = day * MINUTES_PER_DAY + minutes(from);
      const length = (minutes(to) - minutes(from) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
      return { from: start, to: start + (length || MINUTES_PER_DAY) };
    }),
  );
}

function dayWord(today: number, start: number): string {
  const day = Math.floor(start / MINUTES_PER_DAY) % 7;
  const ahead = Math.floor(start / MINUTES_PER_DAY) - today;
  if (ahead === 0) return '';
  return ahead === 1 ? 'demain ' : `${DAY_NAMES[day]} `;
}

export const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));

function clock(total: number): string {
  const minute = total % MINUTES_PER_DAY;
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function localMoment(at: Date, timeZone: string): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const read = (type: string) => parts.find((part) => part.type === type)!.value;
  return {
    day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(read('weekday')),
    minute: Number(read('hour')) * 60 + Number(read('minute')),
  };
}
