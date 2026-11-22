const SENSITIVE_QUERY_KEYS = new Set([
  'key',
  'api_key',
  'apikey',
  'token',
  'access_token',
  'secret',
]);

/**
 * Masks sensitive query parameters (`key`, `token`, `secret`...) in a URL or
 * path+query string before writing it to logs or error payloads.
 */
export function redactUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '/';
  const qIndex = rawUrl.indexOf('?');
  if (qIndex < 0) return rawUrl;

  const base = rawUrl.slice(0, qIndex);
  const query = rawUrl.slice(qIndex + 1);
  if (!query) return base;

  const redacted = query
    .split('&')
    .map((pair) => {
      const eq = pair.indexOf('=');
      if (eq < 0) return pair;
      const name = pair.slice(0, eq);
      let decodedName = name;
      try {
        decodedName = decodeURIComponent(name);
      } catch {
        // Keep raw parameter name if percent-decoding fails.
      }
      if (SENSITIVE_QUERY_KEYS.has(decodedName.trim().toLowerCase())) {
        return `${name}=[REDACTED]`;
      }
      return pair;
    })
    .join('&');

  return `${base}?${redacted}`;
}
