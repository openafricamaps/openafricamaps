import { expect, it } from 'vitest';
import { JOBS } from '../src/accueil/facts';
import { linkIn } from '../src/accueil/links';
import { homeTexts } from '../src/accueil/texts';
import { slugsIn } from '../src/docs/pages';
import { LANGS } from '../src/langue';

const texts = (value: unknown): string[] => (typeof value === 'string' ? [value] : typeof value === 'object' && value ? Object.values(value).flatMap(texts) : []);

it.each(LANGS)('writes the whole home page in %s', (lang) => {
  const t = homeTexts(lang);
  expect(t.power.questions).toHaveLength(12);
  expect(t.jobs.list).toHaveLength(JOBS.length);
  expect(texts(t).filter((text) => !text.trim() || /undefined|NaN/.test(text))).toEqual([]);
  for (const [href] of t.footer.columns.flatMap(({ links }) => links)) {
    const [, page] = /^(?:\/fr)?\/docs\/([\w-]+)$/.exec(linkIn(lang, href)) ?? [];
    if (page) expect(slugsIn(lang)).toContain(page);
  }
});

it('has as many texts in each language, and writes the numbers its own way', () => {
  const [en, fr] = [homeTexts('en'), homeTexts('fr')];
  expect(texts(fr)).toHaveLength(texts(en).length);
  expect(en.stage.captions[0].text).toContain('23,036');
  expect(fr.stage.captions[0].text).toMatch(/23\s036/);
  expect(en.stage.captions[3].trips?.map((text) => text.replaceAll('\u00a0', ' '))).toEqual(['6.2 km by motorcycle', '7.4 km by car']);
  expect(fr.jobs.list.map(([title]) => title)).toEqual(JOBS);
});
