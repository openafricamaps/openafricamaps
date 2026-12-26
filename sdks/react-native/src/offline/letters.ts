/**
 * Blocks of 256 letters of the scripts written in Africa, as served in
 * `assets/maps/fonts`: Latin, Arabic, Ethiopic, N'Ko, Vai, Tifinagh…
 */
export const LETTER_RANGES = [
  '0-255',
  '256-511',
  '512-767',
  '768-1023',
  '1536-1791',
  '1792-2047',
  '2048-2303',
  '4608-4863',
  '4864-5119',
  '7680-7935',
  '8192-8447',
  '8448-8703',
  '11264-11519',
  '11520-11775',
  '42240-42495',
  '42496-42751',
  '42752-43007',
  '43776-44031',
  '64256-64511',
  '64512-64767',
  '64768-65023',
  '65024-65279',
];

/** Fonts used by the layers of a style; `text-font` may be an expression. */
export function fontsOf(layers: readonly StyleLayer[]): Set<string> {
  // The labels of the markers of `OamMap`.
  const fonts = new Set(['Noto Sans Medium']);
  const read = (value: unknown): void => {
    if (typeof value === 'string' && value.startsWith('Noto Sans')) {
      fonts.add(value);
    }
    if (Array.isArray(value)) value.forEach(read);
  };
  for (const layer of layers) read(layer.layout?.['text-font']);
  return fonts;
}

export interface StyleLayer {
  id: string;
  source?: string;
  layout?: Record<string, unknown>;
}

export interface StyleDocument {
  glyphs: string;
  sprite?: string;
  sources: Record<string, Record<string, unknown>>;
  layers: StyleLayer[];
}
