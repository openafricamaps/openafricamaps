/**
 * `null` lève la restriction pays du moteur ; `undefined` laisse son défaut
 * (le Mali) s'appliquer. Le paramètre `country` de la requête l'emporte sur
 * les deux.
 */
export function countryCodesFor(params: {
  countryCode?: string;
  worldwide?: boolean;
}): string[] | null | undefined {
  if (params.countryCode) return [params.countryCode.toLowerCase()];
  return params.worldwide ? null : undefined;
}
