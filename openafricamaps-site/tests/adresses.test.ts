import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { partsOf, screenMetadata, screenOf, SCREENS, titleOf, type ScreenPath } from '../src/carte/pages';

const FOLDERS = { en: 'src/app/(carte)/carte', fr: 'src/app/(carte-fr)/fr/carte' } as const;

describe('the screens of the map', () => {
  it.each(['en', 'fr'] as const)('have each their page in %s, and no page is without a screen', (lang) => {
    const alone = Object.keys(SCREENS).filter((path) => !path.includes('/'));
    const folders = readdirSync(FOLDERS[lang], { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    expect(folders.sort()).toEqual(alone.sort());
    for (const screen of alone.filter((path) => path !== 'explorer')) {
      expect(readFileSync(`${FOLDERS[lang]}/${screen}/page.tsx`, 'utf8')).toContain(`screenMetadata('${lang}', '${screen}')`);
    }
    for (const page of ['outils/[part]', 'admin/[part]', 'explorer/point', 'explorer/lieu/[id]']) expect(existsSync(`${FOLDERS[lang]}/${page}/page.tsx`), page).toBe(true);
  });

  it('are found from their address', () => {
    const find = (path: string) => screenOf(path.split('/').filter(Boolean));
    expect(find('')).toBe('explorer');
    for (const path of Object.keys(SCREENS)) expect(find(path)).toBe(path);
    expect(find('explorer/lieu/n12')).toBe('explorer');
    expect(find('explorer/point')).toBe('explorer');
    for (const path of ['nimporte', 'trajet/x', 'outils/x', 'admin/x', 'explorer/x', 'explorer/lieu', 'toString']) expect(find(path), path).toBeNull();
    expect(partsOf('outils')).toEqual(['adresses', 'trace', 'image', 'developpeurs', 'etat']);
    expect(partsOf('admin')).toHaveLength(8);
  });

  it('have a title of their own in each language', () => {
    for (const lang of ['en', 'fr'] as const) {
      // The settings of the visitor and those of the service share their name.
      const titles = Object.keys(SCREENS).filter((path) => path !== 'admin/reglages').map((path) => titleOf(path as ScreenPath, lang));
      expect(new Set(titles).size).toBe(titles.length);
    }
    expect(titleOf('explorer', 'fr')).toBe('La carte | OpenAfricaMaps');
    expect(screenMetadata('fr', 'trajet')).toMatchObject({ title: 'Trajet | OpenAfricaMaps', alternates: { canonical: '/fr/carte/trajet', languages: { en: '/carte/trajet' } } });
    expect(screenMetadata('en', 'explorer').alternates?.canonical).toBe('/carte');
  });
});

describe('addresses', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('follows those shared before, and leaves the others', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { pathname: '/fr/carte' });
    const { addressOf, fromOldAddress, pointPath } = await import('../src/carte/lib/route');
    expect(fromOldAddress('#/trajet')).toBe('/trajet');
    expect(fromOldAddress('#/trajet?par=12.6,-8;12.7,-7.9&mode=driving')).toBe('/trajet#par=12.6,-8;12.7,-7.9&mode=driving');
    expect(fromOldAddress('#/explorer/point/12.6,-8')).toBe('/explorer/point#12.6,-8');
    expect(fromOldAddress('#/explorer/lieu/node%2F12')).toBe('/explorer/lieu/node%2F12');
    for (const hash of ['', '#12.6,-8', '#par=12.6,-8']) expect(fromOldAddress(hash)).toBeNull();
    expect(addressOf(pointPath(12.6, -8))).toBe('/fr/carte/explorer/point#12.6,-8');
  });
});
