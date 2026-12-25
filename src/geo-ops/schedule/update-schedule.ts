/**
 * When a country's OSM data should be checked for updates.
 *
 * A schedule is one of:
 *   - "manual": never automatically;
 *   - "daily", "weekly", "monthly": at most once per period, inside the
 *     update window (OAM_UPDATE_WINDOW, e.g. "02:00-05:00");
 *   - a 5-field cron expression ("0 3 * * 1" = Mondays at 03:00), which
 *     carries its own timing: the window does not apply.
 *
 * Geofabrik publishes one extract per day, so checking more often than daily
 * finds nothing new. Times are the server's local time (set TZ in the
 * container).
 *
 * Everything here is pure, so it is tested without a clock or a database.
 */

const PERIOD_MS = {
  daily: 24 * 3_600_000,
  weekly: 7 * 24 * 3_600_000,
  monthly: 30 * 24 * 3_600_000,
} as const;

/**
 * Slack on periods: a "daily" check that ran at 02:10 yesterday must be due
 * again at 02:05 today, not only after 02:10.
 */
const PERIOD_SLACK_MS = 2 * 3_600_000;

export const DEFAULT_SCHEDULE = 'weekly';
/** Same default as docker-compose.yml. "00:00-23:59" allows any time. */
export const DEFAULT_WINDOW = '02:00-05:00';

export type Schedule =
  | { kind: 'manual' }
  | { kind: 'period'; name: keyof typeof PERIOD_MS }
  | { kind: 'cron'; expression: string; fields: CronFields };

export function parseSchedule(raw: string | null | undefined): Schedule {
  const value = (raw ?? '').trim().toLowerCase() || DEFAULT_SCHEDULE;
  if (value === 'manual') return { kind: 'manual' };
  if (value in PERIOD_MS) {
    return { kind: 'period', name: value as keyof typeof PERIOD_MS };
  }
  return { kind: 'cron', expression: value, fields: parseCron(value) };
}

export interface UpdateWindow {
  /** Minutes since midnight. */
  start: number;
  end: number;
}

/** "02:00-05:00" → window; empty → DEFAULT_WINDOW. Wraps past midnight. */
export function parseWindow(raw: string | null | undefined): UpdateWindow {
  const value = (raw ?? '').trim() || DEFAULT_WINDOW;
  const match = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) {
    throw new Error(
      `OAM_UPDATE_WINDOW must look like "02:00-05:00", got "${raw}".`,
    );
  }
  const [h1, m1, h2, m2] = match.slice(1).map(Number);
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) {
    throw new Error(`OAM_UPDATE_WINDOW has an invalid time: "${raw}".`);
  }
  return { start: h1 * 60 + m1, end: h2 * 60 + m2 };
}

export function insideWindow(window: UpdateWindow | null, at: Date): boolean {
  if (!window) return true;
  const minute = at.getHours() * 60 + at.getMinutes();
  return window.start <= window.end
    ? minute >= window.start && minute < window.end
    : minute >= window.start || minute < window.end;
}

/**
 * Whether a check is due now.
 *
 * `lastCheck` is the later of the last import and the last check. A country
 * never imported is never due: the first import is always a deliberate act.
 */
export function isDue(params: {
  schedule: Schedule;
  window: UpdateWindow | null;
  lastCheck: Date | null;
  now: Date;
}): boolean {
  const { schedule, window, lastCheck, now } = params;
  if (schedule.kind === 'manual' || !lastCheck) return false;
  if (schedule.kind === 'cron') {
    return cronMatchedBetween(schedule.fields, lastCheck, now);
  }
  if (!insideWindow(window, now)) return false;
  return (
    now.getTime() - lastCheck.getTime() >=
    PERIOD_MS[schedule.name] - PERIOD_SLACK_MS
  );
}

// ── Cron: minute hour day-of-month month day-of-week ────────────────────────

export interface CronFields {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  /** Day-of-month or day-of-week restricted (cron ORs them when both are). */
  domRestricted: boolean;
  dowRestricted: boolean;
}

const RANGES: Array<[number, number]> = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

export function parseCron(expression: string): CronFields {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(
      `Invalid schedule "${expression}": use manual, daily, weekly, monthly or a 5-field cron expression.`,
    );
  }
  const sets = parts.map((part, i) => parseField(part, RANGES[i], expression));
  // 7 is Sunday too.
  if (sets[4].has(7)) {
    sets[4].delete(7);
    sets[4].add(0);
  }
  return {
    minutes: sets[0],
    hours: sets[1],
    daysOfMonth: sets[2],
    months: sets[3],
    daysOfWeek: sets[4],
    domRestricted: parts[2] !== '*',
    dowRestricted: parts[4] !== '*',
  };
}

function parseField(
  field: string,
  [min, max]: [number, number],
  expression: string,
): Set<number> {
  const values = new Set<number>();
  for (const item of field.split(',')) {
    const [range, stepRaw] = item.split('/');
    const step = stepRaw === undefined ? 1 : Number(stepRaw);
    let from: number;
    let to: number;
    if (range === '*') {
      [from, to] = [min, max];
    } else if (range.includes('-')) {
      [from, to] = range.split('-').map(Number);
    } else {
      from = Number(range);
      to = stepRaw === undefined ? from : max;
    }
    if (
      ![from, to, step].every(Number.isInteger) ||
      step < 1 ||
      from < min ||
      to > max ||
      from > to
    ) {
      throw new Error(`Invalid cron field "${field}" in "${expression}".`);
    }
    for (let v = from; v <= to; v += step) values.add(v);
  }
  return values;
}

export function cronMatches(fields: CronFields, at: Date): boolean {
  if (!fields.minutes.has(at.getMinutes())) return false;
  if (!fields.hours.has(at.getHours())) return false;
  if (!fields.months.has(at.getMonth() + 1)) return false;
  const dom = fields.daysOfMonth.has(at.getDate());
  const dow = fields.daysOfWeek.has(at.getDay());
  if (fields.domRestricted && fields.dowRestricted) return dom || dow;
  if (fields.domRestricted) return dom;
  if (fields.dowRestricted) return dow;
  return true;
}

/** Longest gap scanned; a schedule missed for longer is due anyway. */
const MAX_SCAN_MINUTES = 400 * 24 * 60;

/** Whether the cron matched at some minute in (from, to]. */
export function cronMatchedBetween(
  fields: CronFields,
  from: Date,
  to: Date,
): boolean {
  const start = new Date(from);
  start.setSeconds(0, 0);
  let cursor = start.getTime() + 60_000;
  const end = to.getTime();
  let scanned = 0;
  while (cursor <= end) {
    if (cronMatches(fields, new Date(cursor))) return true;
    cursor += 60_000;
    if (++scanned > MAX_SCAN_MINUTES) return true;
  }
  return false;
}
