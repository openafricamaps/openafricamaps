/**
 * Lit un drapeau de requête.
 *
 * `?worldwide` sans valeur vaut vrai : c'est ainsi qu'on écrit un drapeau dans
 * une URL, et l'exiger sous la forme `worldwide=true` surprendrait.
 */
export function parseFlag(raw: string | undefined): boolean {
  if (raw === undefined) return false;
  return raw === '' || raw === '1' || raw.toLowerCase() === 'true';
}
