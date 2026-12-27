/** Une page de ce site, et rien d'autre : jamais une adresse extérieure. */
export function safeReturn(value: unknown): string {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return '/';
  try {
    const url = new URL(value, 'http://guide.invalid');
    return url.host === 'guide.invalid' ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}
