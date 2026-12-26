/**
 * Normalise un texte libre en segment d'URL : accents DÉCOMPOSÉS puis
 * retirés (« Ségou » = « Segou »), tout le reste devient un tiret.
 */
export function toSlug(
  input: string,
  maxLength = Number.POSITIVE_INFINITY,
): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, maxLength);
}
