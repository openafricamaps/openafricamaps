export const MAX_SEARCH_QUERY_LENGTH = 200;

/**
 * Escapes PostgreSQL `LIKE` / `ILIKE` metacharacters (`\`, `%`, `_`) so user
 * input cannot act as wildcard amplification. Pair with `ESCAPE '\'` in SQL.
 */
export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\_%]/g, '\\$&');
}

/**
 * Trims and bounds a free-text search query to prevent excessive CPU usage in
 * PostgreSQL trigram / regex / LIKE queries.
 */
export function boundSearchQuery(
  raw: string,
  maxLength = MAX_SEARCH_QUERY_LENGTH,
): string {
  const trimmed = raw.trim();
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}
