/**
 * Numéro au format international, ou null. Huit chiffres seuls sont un numéro
 * malien : « 76 12 34 56 » devient « +22376123456 ».
 */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s.\-()]/g, '').replace(/^00/, '+');
  if (/^[2-9]\d{7}$/.test(compact)) return `+223${compact}`;
  if (/^\+223/.test(compact)) return /^\+223[2-9]\d{7}$/.test(compact) ? compact : null;
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}
