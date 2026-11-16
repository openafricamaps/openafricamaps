import { randomBytes } from 'crypto';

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

/** Slug d'organisation ou de projet : 48 caractères, jamais vide. */
export function slugify(
  input: string,
  fallback = 'org',
  maxLength = 48,
): string {
  return toSlug(input, maxLength) || fallback;
}

/**
 * Slug assorti d'un suffixe aléatoire, pour les slugs générés par la
 * plateforme (organisation créée à l'inscription, projet par défaut) : une
 * collision y serait une erreur incompréhensible pour l'utilisateur.
 */
export function slugifyWithSuffix(
  input: string,
  fallback = 'org',
  bytes = 3,
): string {
  return `${slugify(input, fallback)}-${randomBytes(bytes).toString('hex')}`;
}
