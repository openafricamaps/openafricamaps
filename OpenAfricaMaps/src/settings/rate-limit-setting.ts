const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;

/** Requests per minute and per key, from OAM_RATE_LIMIT_PER_MINUTE; 0 = no limit. */
export function parseRateLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_RATE_LIMIT_PER_MINUTE;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `OAM_RATE_LIMIT_PER_MINUTE must be a non-negative integer, got "${raw}".`,
    );
  }
  return value;
}
