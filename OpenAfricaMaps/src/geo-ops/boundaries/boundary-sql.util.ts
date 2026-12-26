export type BoundarySource = 'COD-AB' | 'geoBoundaries' | 'OSM';

export const SOURCE: BoundarySource = 'COD-AB';
export const SUBDIVIDE_MAX_VERTICES = 256;
export const BATCH_SIZE = 25;

/** Étiquette ltree : minuscules ASCII, chiffres et `_`. */
export function ltreeLabel(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'item';
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}
