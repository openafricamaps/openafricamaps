/**
 * Pure zero-dependency evaluator for common OpenStreetMap `opening_hours` tags.
 *
 * Supports: `24/7`, day lists & ranges (`Mo-Fr`, `Mo-Sa`, `Sa,Su`),
 * multiple time intervals (`08:00-13:00, 15:00-20:00`), overnight intervals
 * (`18:00-02:00`), `off`/`closed`, and semicolon-separated rules (last matching
 * rule wins per the OSM specification). Returns `null` when missing or not
 * deterministically parseable.
 */

const DAY_INDEX: Record<string, number> = {
  su: 0,
  mo: 1,
  tu: 2,
  we: 3,
  th: 4,
  fr: 5,
  sa: 6,
};

const WEEKDAY_SHORT_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface OpeningHoursOptions {
  now?: Date;
  timezone?: string | null;
}

export function evaluateOpeningHours(
  raw: string | null | undefined,
  options: OpeningHoursOptions = {},
): boolean | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^24\s*\/\s*7$/i.test(trimmed)) return true;

  const now = options.now ?? new Date();
  const { weekday, minutes } = localDayAndMinutes(now, options.timezone);

  const rules = trimmed
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean);
  if (rules.length === 0) return null;

  let matched: boolean | null = null;
  let parsedAny = false;

  for (const rule of rules) {
    const parsed = parseRule(rule);
    if (!parsed) continue;
    parsedAny = true;

    if (parsed.is247) {
      matched = true;
      continue;
    }

    const prevWeekday = (weekday + 6) % 7;
    if (parsed.closed) {
      if (parsed.days.has(weekday)) {
        matched = false;
      }
      continue;
    }

    let openToday = false;
    for (const span of parsed.times) {
      if (span.end > span.start) {
        if (
          parsed.days.has(weekday) &&
          minutes >= span.start &&
          minutes < span.end
        ) {
          openToday = true;
        }
      } else {
        // Overnight interval e.g. 18:00-02:00
        if (parsed.days.has(weekday) && minutes >= span.start) {
          openToday = true;
        }
        if (parsed.days.has(prevWeekday) && minutes < span.end) {
          openToday = true;
        }
      }
    }

    if (parsed.days.has(weekday) || parsed.days.has(prevWeekday)) {
      matched = openToday;
    }
  }

  return parsedAny ? (matched ?? false) : null;
}

interface ParsedRule {
  is247?: boolean;
  closed?: boolean;
  days: Set<number>;
  times: Array<{ start: number; end: number }>;
}

const ALL_DAYS = new Set([0, 1, 2, 3, 4, 5, 6]);

function parseRule(rule: string): ParsedRule | null {
  if (/^24\s*\/\s*7$/i.test(rule)) {
    return { is247: true, days: ALL_DAYS, times: [] };
  }

  // Strip optional month/public-holiday prefix only if unhandled? If it has PH, skip unsupported rule.
  if (/\b(PH|SH|sunrise|sunset)\b/i.test(rule)) return null;

  const match = rule.match(
    /^(?:([A-Za-z,\-\s]+?)\s+)?(off|closed|(?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*))$/i,
  );
  if (!match) return null;

  const dayExpr = match[1]?.trim();
  const timeExpr = match[2].trim();

  const days = dayExpr ? parseDays(dayExpr) : ALL_DAYS;
  if (!days || days.size === 0) return null;

  if (/^(off|closed)$/i.test(timeExpr)) {
    return { closed: true, days, times: [] };
  }

  const times = parseTimes(timeExpr);
  if (!times || times.length === 0) return null;
  return { days, times };
}

function parseDays(expr: string): Set<number> | null {
  const out = new Set<number>();
  const parts = expr
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const range = part.match(/^([A-Za-z]{2})\s*-\s*([A-Za-z]{2})$/);
    if (range) {
      const start = DAY_INDEX[range[1].toLowerCase()];
      const end = DAY_INDEX[range[2].toLowerCase()];
      if (start === undefined || end === undefined) return null;
      let cur = start;
      for (let guard = 0; guard < 7; guard++) {
        out.add(cur);
        if (cur === end) break;
        cur = (cur + 1) % 7;
      }
      continue;
    }
    const single = DAY_INDEX[part.toLowerCase()];
    if (single === undefined) return null;
    out.add(single);
  }
  return out;
}

function parseTimes(
  expr: string,
): Array<{ start: number; end: number }> | null {
  const out: Array<{ start: number; end: number }> = [];
  for (const chunk of expr.split(',')) {
    const m = chunk.trim().match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const sh = Number(m[1]);
    const sm = Number(m[2]);
    const eh = Number(m[3]);
    const em = Number(m[4]);
    if (sh > 24 || eh > 24 || sm > 59 || em > 59) return null;
    const start = sh * 60 + sm;
    const end = eh * 60 + em;
    out.push({ start, end });
  }
  return out;
}

function localDayAndMinutes(
  date: Date,
  timezone?: string | null,
): { weekday: number; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      hour12: false,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const weekday = WEEKDAY_SHORT_TO_INDEX[get('weekday')] ?? date.getUTCDay();
    const hour = Number(get('hour')) % 24;
    const minute = Number(get('minute')) || 0;
    return { weekday, minutes: hour * 60 + minute };
  } catch {
    return {
      weekday: date.getUTCDay(),
      minutes: date.getUTCHours() * 60 + date.getUTCMinutes(),
    };
  }
}
