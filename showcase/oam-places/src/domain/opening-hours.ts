/**
 * Lecture des horaires d'OpenStreetMap (`opening_hours`), limitée à ce que l'on
 * rencontre dans un annuaire : jours, plages, « 24/7 » et « off ». Une écriture
 * plus compliquée n'est pas devinée : `parseHours` rend null, et la fiche
 * montre le texte d'origine.
 */

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
export const DAY_NAMES = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
] as const;

/** Minutes depuis minuit. `end` dépasse 1440 quand on ferme le lendemain. */
export interface Interval {
  start: number;
  end: number;
}

/** Du lundi au dimanche. Un jour vide est un jour fermé. */
export type Week = Interval[][];

const DAY_MINUTES = 1440;

function parseTime(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) return null;
  return hours * 60 + minutes;
}

function parseIntervals(text: string): Interval[] | null {
  const intervals: Interval[] = [];
  for (const part of text.split(',')) {
    const [from, to, ...rest] = part.split('-');
    if (from === undefined || to === undefined || rest.length > 0) return null;
    const start = parseTime(from);
    let end = parseTime(to);
    if (start === null || end === null) return null;
    if (end <= start) end += DAY_MINUTES;
    intervals.push({ start, end });
  }
  return intervals.sort((a, b) => a.start - b.start);
}

function parseDays(text: string): number[] | null {
  const days = new Set<number>();
  for (const part of text.split(',').map((p) => p.trim())) {
    // Les jours fériés ne disent rien d'un jour ordinaire.
    if (part === 'PH' || part === 'SH') continue;
    const [from, to, ...rest] = part.split('-');
    const first = DAYS.indexOf(from as (typeof DAYS)[number]);
    const last = to === undefined ? first : DAYS.indexOf(to as (typeof DAYS)[number]);
    if (first < 0 || last < 0 || rest.length > 0) return null;
    for (let day = first; ; day = (day + 1) % 7) {
      days.add(day);
      if (day === last) break;
    }
  }
  return [...days];
}

export function parseHours(raw: string | null | undefined): Week | null {
  const text = raw?.trim();
  if (!text) return null;
  if (text === '24/7') return DAYS.map(() => [{ start: 0, end: DAY_MINUTES }]);

  const week: Week = DAYS.map(() => []);
  let known = false;
  for (const rule of text.split(';').map((r) => r.trim()).filter(Boolean)) {
    const match = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)[-,\s]*)+)?\s*(.*)$/.exec(rule);
    if (!match) return null;
    const dayText = match[1]?.replace(/\s+/g, '').replace(/,$/, '');
    const timeText = (match[2] ?? '').trim();
    const days = dayText ? parseDays(dayText) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return null;
    if (timeText === 'off' || timeText === 'closed') {
      for (const day of days) week[day] = [];
      if (days.length > 0) known = true;
      continue;
    }
    // « Mo-Fr » sans heure : on sait les jours, pas les heures.
    if (!timeText) return null;
    const intervals = parseIntervals(timeText.replace(/\s+/g, ''));
    if (!intervals) return null;
    for (const day of days) week[day] = intervals;
    if (days.length > 0) known = true;
  }
  return known ? week : null;
}

/** Jour (0 = lundi) et minute du jour, à l'heure de la ville. */
export function localMoment(at: Date, timeZone: string): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const value = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(value('weekday'));
  return { day, minute: Number(value('hour')) * 60 + Number(value('minute')) };
}

export type HoursStatus =
  | { open: true; always: true }
  | { open: true; always: false; closesAt: number }
  | { open: false; opensAt: number | null; inDays: number };

export function hoursStatus(week: Week, at: Date, timeZone: string): HoursStatus {
  const { day, minute } = localMoment(at, timeZone);
  const today = week[day] ?? [];
  const yesterday = week[(day + 6) % 7] ?? [];

  const always = week.every((d) => d.some((i) => i.start === 0 && i.end === DAY_MINUTES));
  if (always) return { open: true, always: true };

  const current =
    today.find((i) => i.start <= minute && minute < i.end) ??
    yesterday
      .map((i) => ({ start: i.start - DAY_MINUTES, end: i.end - DAY_MINUTES }))
      .find((i) => minute < i.end);
  if (current) return { open: true, always: false, closesAt: current.end % DAY_MINUTES };

  for (let inDays = 0; inDays <= 7; inDays += 1) {
    const next = (week[(day + inDays) % 7] ?? []).find((i) => inDays > 0 || i.start > minute);
    if (next) return { open: false, opensAt: next.start, inDays };
  }
  return { open: false, opensAt: null, inDays: 0 };
}

export function isOpenAt(raw: string | null, at: Date, timeZone: string): boolean | null {
  const week = parseHours(raw);
  return week ? hoursStatus(week, at, timeZone).open : null;
}

/** 510 → « 8 h 30 », 1440 → « minuit ». */
export function formatTime(minutes: number): string {
  const inDay = minutes % DAY_MINUTES;
  if (inDay === 0) return 'minuit';
  const hours = Math.floor(inDay / 60);
  const rest = inDay % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}

export function formatDay(intervals: Interval[]): string {
  if (intervals.length === 0) return 'Fermé';
  return intervals
    .map((i) =>
      i.start === 0 && i.end === DAY_MINUTES
        ? '24 h sur 24'
        : `${formatTime(i.start)} – ${formatTime(i.end)}`,
    )
    .join(', ');
}

export function describeStatus(status: HoursStatus, today: number): string {
  if (status.open) {
    return status.always ? 'Ouvert jour et nuit' : `Ouvert jusqu’à ${formatTime(status.closesAt)}`;
  }
  if (status.opensAt === null) return 'Fermé';
  const time = formatTime(status.opensAt);
  if (status.inDays === 0) return `Fermé, ouvre à ${time}`;
  if (status.inDays === 1) return `Fermé, ouvre demain à ${time}`;
  return `Fermé, ouvre ${DAY_NAMES[(today + status.inDays) % 7]} à ${time}`;
}

/** Écrit une semaine dans le format d'OpenStreetMap, jours semblables réunis. */
export function writeHours(week: Week): string | null {
  if (week.every((d) => d.length === 0)) return null;
  if (week.every((d) => d.length === 1 && d[0]?.start === 0 && d[0].end === DAY_MINUTES)) {
    return '24/7';
  }
  const pad = (minutes: number) => {
    const inDay = minutes > DAY_MINUTES ? minutes - DAY_MINUTES : minutes;
    return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
  };
  const written = week.map((d) => d.map((i) => `${pad(i.start)}-${pad(i.end)}`).join(','));
  const rules: string[] = [];
  for (let day = 0; day < 7; ) {
    let last = day;
    while (last < 6 && written[last + 1] === written[day]) last += 1;
    if (written[day]) {
      rules.push(`${DAYS[day]}${last > day ? `-${DAYS[last]}` : ''} ${written[day]}`);
    }
    day = last + 1;
  }
  return rules.join('; ');
}

/** Une semaine en peu de lignes : « Lundi à samedi, 8 h – 21 h », « Dimanche, fermé ». */
export function describeWeek(week: Week): string[] {
  const lines: string[] = [];
  for (let first = 0; first < 7; ) {
    const hours = formatDay(week[first]!);
    let last = first;
    while (last < 6 && formatDay(week[last + 1]!) === hours) last++;
    const days =
      first === 0 && last === 6
        ? 'tous les jours'
        : last === first
          ? DAY_NAMES[first]!
          : `${DAY_NAMES[first]} ${last === first + 1 ? 'et' : 'à'} ${DAY_NAMES[last]}`;
    lines.push(`${days[0]!.toUpperCase()}${days.slice(1)}, ${hours === 'Fermé' ? 'fermé' : hours}`);
    first = last + 1;
  }
  return lines;
}
