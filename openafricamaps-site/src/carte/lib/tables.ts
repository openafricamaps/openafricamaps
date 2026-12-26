import { isLatLng, type LatLng } from './geo';

/** Reads a CSV or a pasted table; finds the separator by itself. */
export function parseTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const separator = [';', '\t', ','].find((s) => firstLine.includes(s)) ?? ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      row.push(cell.trim());
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((cells) => cells.some(Boolean));
}

export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (value: string | number | null | undefined) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return String(value);
    // A spreadsheet runs a text that starts like a formula.
    const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
    return /[";\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

export interface NamedPoint {
  name: string;
  location: LatLng;
}

/** Points of a table: "name, latitude, longitude" or "latitude, longitude". */
export function pointsOf(rows: string[][]): NamedPoint[] {
  return rows.flatMap((cells, index) => {
    for (let i = 0; i < cells.length - 1; i += 1) {
      const [latitude, longitude] = [toNumber(cells[i]), toNumber(cells[i + 1])];
      if (latitude === null || longitude === null || !isLatLng(latitude, longitude)) continue;
      const name = cells.find((text, at) => at !== i && at !== i + 1 && text !== '');
      return [{ name: name ?? `Point ${index + 1}`, location: { latitude, longitude } }];
    }
    return [];
  });
}

/** Points of a GPX track, in order. Browser only. */
export function pointsOfGpx(text: string): LatLng[] {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  const nodes = [...xml.querySelectorAll('trkpt, rtept')];
  return nodes.flatMap((node) => {
    const [latitude, longitude] = [Number(node.getAttribute('lat')), Number(node.getAttribute('lon'))];
    return isLatLng(latitude, longitude) ? [{ latitude, longitude }] : [];
  });
}

/** Keeps at most `max` items, spread evenly, with the first and the last. */
export function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  return Array.from({ length: max }, (_, i) => items[Math.round((i * (items.length - 1)) / (max - 1))]);
}

export function download(name: string, content: Blob | string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function toNumber(text: string): number | null {
  return /^-?\d+([.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : null;
}
