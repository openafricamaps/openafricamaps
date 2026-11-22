import { isIP } from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('fe8') || lower.startsWith('fe9')) return true;
  if (lower.startsWith('fea') || lower.startsWith('feb')) return true;
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (isIP(mapped) === 4) return isPrivateOrReservedIpv4(mapped);
    return true;
  }
  return false;
}

/**
 * Validates that an outbound URL discovered from an external API is safe to
 * fetch: HTTPS only, no embedded credentials, no loopback/private/link-local
 * IP addresses or internal hostnames, and optionally matching an allowlist.
 */
export function assertSafeExternalUrl(
  rawUrl: string,
  allowedHostSuffixes?: readonly string[],
): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Refused malformed external URL: "${rawUrl}".`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(
      `Refused non-HTTPS external URL (${parsed.protocol}): "${parsed.origin}".`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error('Refused external URL containing embedded credentials.');
  }

  const host = parsed.hostname.toLowerCase();
  const bareHost = host.replace(/^\[|\]$/g, '');
  if (
    !bareHost ||
    BLOCKED_HOSTNAMES.has(bareHost) ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal') ||
    bareHost.endsWith('.localhost')
  ) {
    throw new Error(`Refused internal external URL host "${bareHost}".`);
  }

  const ipVersion = isIP(bareHost);
  if (
    (ipVersion === 4 && isPrivateOrReservedIpv4(bareHost)) ||
    (ipVersion === 6 && isPrivateOrReservedIpv6(bareHost))
  ) {
    throw new Error(`Refused private/reserved IP address "${bareHost}".`);
  }

  if (allowedHostSuffixes && allowedHostSuffixes.length > 0) {
    const allowed = allowedHostSuffixes.some((suffix) => {
      const norm = suffix.toLowerCase();
      return bareHost === norm || bareHost.endsWith(`.${norm}`);
    });
    if (!allowed) {
      throw new Error(
        `Refused external URL host "${bareHost}" outside allowlist.`,
      );
    }
  }

  return parsed.toString();
}
