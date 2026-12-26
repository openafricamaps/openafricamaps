export type Kind = 'page' | 'endpoint' | 'guide' | 'field' | 'error' | 'site';
/** One thing to find: `page` says where it is, `text` is searched and shown. */
export interface Found { kind: Kind; href: string; title: string; page: string; text: string }
export interface Shown extends Found { id: number; /** The text around the word, every second part being the word. */ parts: string[] }

const MOST = 24;
/** How many of a kind are shown, so that one kind does not hide the others. */
const EACH: Record<Kind, number> = { page: 6, endpoint: 8, guide: 5, field: 6, error: 6, site: 3 };

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toLowerCase();

/** The part of the text around the first word found, cut on the words. Same length once made plain. */
function around(text: string, words: string[]): string[] {
  const flat = [...text].map((letter) => plain(letter)[0] ?? ' ').join('');
  const hit = words.map((word) => ({ at: flat.indexOf(word), size: word.length })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at)[0];
  const letters = [...text];
  if (!hit) return [letters.length > 110 ? `${letters.slice(0, 110).join('')}…` : text];
  const start = hit.at > 48 ? flat.indexOf(' ', hit.at - 40) + 1 : 0;
  const end = hit.at + hit.size + 80;
  return [
    (start > 0 ? '…' : '') + letters.slice(start, hit.at).join(''),
    letters.slice(hit.at, hit.at + hit.size).join(''),
    letters.slice(hit.at + hit.size, end).join('') + (end < letters.length ? '…' : ''),
  ];
}

/** What answers these words, the best first, by kind. Nothing written: the pages to start with. */
export function look(index: Found[], query: string): Array<{ kind: Kind; found: Shown[] }> {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [{ kind: 'page', found: index.map((item, id) => ({ ...item, id, parts: [item.text] })).filter(({ kind }) => kind === 'page').slice(0, 8) }];
  const whole = words.join(' ');
  const scored = index.flatMap((item, id) => {
    const title = plain(item.title);
    const page = plain(item.page);
    const text = plain(item.text);
    let score = title === whole ? 60 : title.startsWith(whole) ? 30 : title.includes(whole) ? 15 : 0;
    for (const word of words) {
      if (title.split(/[\s'._[\]-]+/).some((part) => part.startsWith(word))) score += 12;
      else if (title.includes(word)) score += 7;
      else if (page.includes(word)) score += 4;
      else if (text.includes(word)) score += 2;
      else return [];
    }
    if (item.kind === 'page') score += 3;
    if (item.kind === 'endpoint') score += 2;
    return [{ item, id, score }];
  }).sort((a, b) => b.score - a.score || a.id - b.id);

  const groups = new Map<Kind, Shown[]>();
  let count = 0;
  for (const { item, id } of scored) {
    const group = groups.get(item.kind) ?? [];
    if (group.length >= EACH[item.kind] || count >= MOST) continue;
    group.push({ ...item, id, parts: around(item.text, words) });
    groups.set(item.kind, group);
    count++;
  }
  return [...groups].map(([kind, found]) => ({ kind, found }));
}
