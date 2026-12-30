import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';

const ROOT = 'src/carte';
const FRENCH = /[àâçèêîïôùûœ«»]|(?<!\p{L})(le|les|des|une|du|sur|dans|pour|avec|votre|vos|aucune?|lieux?|trajet|carte|ajouter|rechercher)(?!\p{L})/iu;
/** Names of places and columns that a file may use, whatever the language. */
const NAMES = /^(Hamdallaye, Bamako\n|Marché de Médine\n)|^(terre|vert|telephone|adresse|horaires)$/;

/** The texts of a file with their place: in `tr(English, French)`, or alone. */
function textsOf(file: string) {
  const source = ts.createSourceFile(file, readFileSync(`${ROOT}/${file}`, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: Array<{ text: string; side: 'en' | 'fr' | 'alone' }> = [];
  const visit = (node: ts.Node, side: 'en' | 'fr' | 'alone') => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isCallExpression(node) && ['tr', 'named'].includes(node.expression.getText())) {
      visit(node.arguments[0], 'en');
      visit(node.arguments[1], 'fr');
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (node.text.trim()) found.push({ text: node.text.trim(), side });
    }
    ts.forEachChild(node, (child) => visit(child, side));
  };
  visit(source, 'alone');
  return found;
}

describe('the map application in two languages', () => {
  const files = readdirSync(ROOT, { recursive: true }).map((file) => String(file).replaceAll('\\', '/')).filter((file) => /\.tsx?$/.test(file) && !/^(MapApplication|CarteShell)/.test(file));
  it('has no French text without its English', () => {
    // An address such as "/admin/lieux" or an id such as "hors-ligne" is not a text.
    const left = files.flatMap((file) => textsOf(file)
      .filter(({ text, side }) => side === 'alone' && FRENCH.test(text) && !NAMES.test(text) && !/^#?\/?[a-z]+([/-][a-z]*)*(\?[a-z]+=|#([a-z]+=)?)?$/.test(text))
      .map(({ text }) => `${file}: ${text.slice(0, 80)}`));
    expect(left).toEqual([]);
  });
  it('has no French word on the English side', () => {
    const left = files.flatMap((file) => textsOf(file)
      .filter(({ text, side }) => side === 'en' && /[«»]|(?<!\p{L})(le|les|des|une|du|sur|dans|pour|avec|votre|vos|aucune?|lieux?|trajet|ajouter)(?!\p{L})/iu.test(text))
      .map(({ text }) => `${file}: ${text.slice(0, 80)}`));
    expect(left).toEqual([]);
  });
});

describe('files in either language', () => {
  it('reads columns, colours and icons in English and in French', async () => {
    const { placesOf } = await import('../src/carte/lib/own-places');
    const { parseTable } = await import('../src/carte/lib/tables');
    const tags = (csv: string) => placesOf(parseTable(csv)).places.map((place) => place.tags);
    const expected = [{ 'marker:color': 'bleu', 'marker:icon': 'colis', 'marker:group': 'A' }];
    expect(tags('name;latitude;longitude;group;color;icon\nX;12.6;-8;A;Blue;Parcel')).toEqual(expected);
    expect(tags('nom;latitude;longitude;groupe;couleur;icone\nX;12,6;-8;A;Bleu;Colis')).toEqual(expected);
  });
});

describe('the address chooses the language', () => {
  afterEach(() => vi.unstubAllGlobals());
  const at = async (pathname: string) => {
    vi.resetModules();
    vi.stubGlobal('location', { pathname });
    return { ...(await import('../src/carte/lib/format')), ...(await import('../src/carte/lib/labels')), ...(await import('../src/carte/lib/i18n')) };
  };
  it('writes numbers, sizes, days and countries in English', async () => {
    const { LANG, bytes, distance, countryName, plural, percent, openingHours, modeLabel, dateTime } = await at('/carte');
    expect(LANG).toBe('en');
    expect(bytes(15_100_000)).toBe('15.1 MB');
    expect(distance(12_340)).toBe('12.3 km');
    expect(countryName('CI')).toBe('Côte d’Ivoire');
    expect(countryName('TD')).toBe('Chad');
    expect([0, 1, 2].map((count) => plural(count, 'stop'))).toEqual(['0 stops', '1 stop', '2 stops']);
    expect(percent(42)).toBe('42%');
    expect(openingHours('Mo-Sa 08:00-20:00; Su off')).toEqual(['Mon-Sat 08:00-20:00', 'Sun closed']);
    expect(modeLabel('walking')).toBe('On foot');
    expect(dateTime('2026-12-26T09:30:00')).toMatch(/^Dec 26, 2026 at /);
  });
  it('and in French', async () => {
    const { LANG, bytes, countryName, plural, percent, openingHours } = await at('/fr/carte');
    expect(LANG).toBe('fr');
    expect(bytes(15_100_000)).toBe('15,1 Mo');
    expect(countryName('TD')).toBe('Tchad');
    expect([0, 1, 2].map((count) => plural(count, 'arrêt'))).toEqual(['0 arrêt', '1 arrêt', '2 arrêts']);
    expect(percent(42)).toBe('42 %');
    expect(openingHours('Su off')).toEqual(['dim. fermé']);
    expect((await at('/framboise')).LANG).toBe('en');
  });
});
