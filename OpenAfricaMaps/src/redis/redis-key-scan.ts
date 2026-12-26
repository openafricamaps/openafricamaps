import type { Logger } from '@nestjs/common';
import type Redis from 'ioredis';

/**
 * Supprime les clés correspondant à `scanPattern` par SCAN non bloquant
 * (jamais `KEYS *`) ; `keep` filtre éventuellement côté Node.
 */
export async function scanAndDelete(
  client: Redis,
  scanPattern: string,
  keep: (key: string) => boolean = () => true,
): Promise<number> {
  let cursor = '0';
  let totalDeleted = 0;
  do {
    const [nextCursor, keys] = await client.scan(
      cursor,
      'MATCH',
      scanPattern,
      'COUNT',
      100,
    );
    cursor = nextCursor;
    const hits = keys.filter(keep);
    if (hits.length > 0) {
      await client.del(...hits);
      totalDeleted += hits.length;
    }
  } while (cursor !== '0');
  return totalDeleted;
}

/**
 * Plus long préfixe littéral commun aux motifs.
 *
 * Chaque motif est tronqué à son premier caractère glob : le préfixe balayé
 * ne peut donc jamais être plus étroit que ce que les motifs décrivent, et
 * aucune clé attendue n'échappe au balayage.
 */
export function commonPrefix(patterns: readonly string[]): string {
  const literals = patterns.map((pattern) => pattern.split(/[*?[]/)[0]);
  let prefix = literals[0] ?? '';
  for (const literal of literals.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < literal.length && prefix[i] === literal[i])
      i++;
    prefix = prefix.slice(0, i);
  }
  return prefix;
}

/** Traduit un motif glob Redis (`*`, `?`) en expression régulière ancrée. */
export function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

/**
 * Supprime les clés d'un ou plusieurs motifs ; plusieurs motifs = un seul SCAN
 * sur leur préfixe commun. Une erreur est journalisée et vaut 0 suppression.
 */
export async function deleteMatching(
  client: Redis,
  patterns: readonly string[],
  logger: Logger,
): Promise<number> {
  try {
    if (patterns.length === 1) return await scanAndDelete(client, patterns[0]);
    const matchers = patterns.map(globToRegExp);
    return await scanAndDelete(client, `${commonPrefix(patterns)}*`, (key) =>
      matchers.some((m) => m.test(key)),
    );
  } catch (err) {
    const what =
      patterns.length === 1
        ? `delByPattern error for pattern "${patterns[0]}"`
        : `delByPatterns error for "${patterns.join(', ')}"`;
    logger.warn(`Redis ${what}: ${(err as Error)?.message}`);
    return 0;
  }
}
