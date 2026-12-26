/**
 * What browsers and Node.js have and React Native lacks or gets wrong.
 *
 * Its `URL` adds a slash to an address without a query (up to 0.80 at least)
 * and does not check what it is given; `AbortSignal.timeout` came after 0.80.
 */

/** "https://maps.example.org:8443" out of an http(s) address. */
export function originOf(address: string): string {
  const parts = /^(https?:\/\/)(?:[^/?#@]*@)?([^/?#@]+)/i.exec(address);
  if (!parts) throw new TypeError(`Invalid base URL: ${address}`);
  return `${parts[1]}${parts[2]}`.toLowerCase();
}

/** "?q=Point+G&limit=5", or nothing; written as `URLSearchParams` does. */
export function queryString(
  query: Record<string, string | number | boolean | undefined>,
): string {
  const pairs = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([name, value]) => `${encode(name)}=${encode(String(value))}`);
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

function encode(text: string): string {
  return encodeURIComponent(text)
    .replace(
      /[!'()~]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    .replace(/%20/g, '+');
}

export interface Deadline {
  signal: AbortSignal;
  /** The same `TimeoutError` everywhere when the deadline is the cause. */
  explain(error: unknown): unknown;
  clear(): void;
}

/** Aborts a request after `ms`; `clear()` it once the answer is read. */
export function startDeadline(ms: number): Deadline {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, ms);
  return {
    signal: controller.signal,
    explain(error) {
      if (!expired) return error;
      const message = `No answer after ${ms} ms.`;
      // What `AbortSignal.timeout` gives, where that class exists.
      if (typeof DOMException === 'function') {
        return new DOMException(message, 'TimeoutError');
      }
      return Object.assign(new Error(message), { name: 'TimeoutError' });
    },
    clear: () => clearTimeout(timer),
  };
}
