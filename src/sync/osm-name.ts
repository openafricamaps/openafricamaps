/**
 * Nom affiché d'un objet OSM : `name`, à défaut `name:fr`.
 *
 * Partagé par toutes les écritures d'import (`sync/*`) : la future
 * comparaison OSM (mode « suggestions ») devra l'utiliser aussi, sans quoi
 * elle proposerait des « changements de nom » qui n'en sont pas.
 */
export function osmDisplayName(tags: Record<string, string>): string | null {
  return tags.name?.trim() || tags['name:fr']?.trim() || null;
}
