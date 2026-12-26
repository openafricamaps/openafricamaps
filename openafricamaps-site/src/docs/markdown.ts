/** The little Markdown the guides are written in. */
export type Block =
  | { kind: 'title' | 'lead' | 'text'; text: string }
  | { kind: 'heading'; text: string; id: string }
  | { kind: 'list'; items: string[]; ordered: boolean }
  | { kind: 'code'; language: string; code: string }
  | { kind: 'table'; head: string[]; rows: string[][]; right: boolean[] };

export const anchor = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cells = (line: string) => line.slice(1, -1).split('|').map((cell) => cell.trim());

export function parseMarkdown(source: string): Block[] {
  const lines = source.replaceAll('\r', '').split('\n');
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    const take = (belongs: (line: string) => boolean) => {
      const start = i;
      while (i + 1 < lines.length && belongs(lines[i + 1])) i++;
      return lines.slice(start, i + 1);
    };
    if (line.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && lines[i] !== '```'; i++) code.push(lines[i]);
      blocks.push({ kind: 'code', language: line.slice(3), code: code.join('\n') });
    } else if (line.startsWith('# ')) blocks.push({ kind: 'title', text: line.slice(2) });
    else if (line.startsWith('## ')) blocks.push({ kind: 'heading', text: line.slice(3), id: anchor(line.slice(3)) });
    else if (line.startsWith('> ')) blocks.push({ kind: 'lead', text: line.slice(2) });
    else if (line.startsWith('|')) {
      const [head, marks, ...rows] = take((next) => next.startsWith('|')).map(cells);
      blocks.push({ kind: 'table', head, rows, right: marks.map((mark) => mark.endsWith(':') && !mark.startsWith(':')) });
    } else if (/^(- |\d+\. )/.test(line)) {
      blocks.push({ kind: 'list', ordered: !line.startsWith('- '), items: take((next) => /^(- |\d+\. )/.test(next)).map((item) => item.replace(/^(- |\d+\. )/, '')) });
    } else blocks.push({ kind: 'text', text: line });
  }
  return blocks;
}
