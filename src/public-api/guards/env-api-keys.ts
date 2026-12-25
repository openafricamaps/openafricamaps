/** Settings that used to hold API keys. Still passed by docker-compose.yml, only to be refused here. */
export const REMOVED_KEY_SETTINGS = [
  'OAM_PUBLIC_KEYS',
  'OAM_KEY_ALLOWED_ORIGINS',
  'OAM_API_KEYS_FILE',
] as const;

const HOW_TO_MIGRATE =
  'Create public or limited keys with the admin API instead (POST /v1/admin/console/keys): see "Remplacer les anciens réglages de clés" in docs/wiki/Exploitation.md.';

/**
 * The secret keys of `OAM_API_KEYS`, separated by commas, semicolons or line
 * breaks. Each has full access.
 *
 * Throws, so that the API does not start, when the environment still uses a
 * removed way of declaring keys. Ignoring it would drop restrictions the
 * operator relies on. The message never contains a key.
 */
export function readEnvApiKeys(env: NodeJS.ProcessEnv): string[] {
  const removed = REMOVED_KEY_SETTINGS.filter((name) => env[name]?.trim());
  if (removed.length > 0) {
    throw new Error(
      `${removed.join(', ')}: no longer supported. Remove from the environment (.env). ${HOW_TO_MIGRATE}`,
    );
  }
  const raw = env.OAM_API_KEYS ?? '';
  if (raw.includes('|')) {
    throw new Error(
      `OAM_API_KEYS: options after "|" (scopes, origins, rpm) are no longer supported, a key listed there has full access. ${HOW_TO_MIGRATE}`,
    );
  }
  return raw
    .split(/[,;\n]/)
    .map((key) => key.trim())
    .filter(Boolean);
}
