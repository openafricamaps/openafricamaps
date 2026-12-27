/**
 * Garde les dernières réponses d'une fonction lente. Deux demandes pareilles en
 * même temps n'en font qu'une. Une erreur n'est jamais gardée.
 */
export function memo<A extends unknown[], T>(
  keyOf: (...args: A) => string,
  read: (...args: A) => Promise<T>,
  { minutes, most }: { minutes: number; most: number },
): (...args: A) => Promise<T> {
  const kept = new Map<string, { until: number; value: Promise<T> }>();
  return (...args) => {
    const key = keyOf(...args);
    const found = kept.get(key);
    if (found && found.until > Date.now()) return found.value;
    const value = read(...args);
    kept.delete(key);
    kept.set(key, { until: Date.now() + minutes * 60_000, value });
    value.catch(() => kept.delete(key));
    // Une Map garde l'ordre d'ajout : la première est la plus vieille.
    if (kept.size > most) kept.delete(kept.keys().next().value!);
    return value;
  };
}
