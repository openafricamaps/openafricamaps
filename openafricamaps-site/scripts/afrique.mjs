/**
 * Writes the shapes of Africa used by the home page, from Natural Earth
 * (public domain, `world-atlas`): node scripts/afrique.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { merge } from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';

const require = createRequire(import.meta.url);
// ISO 3166-1 numeric to alpha-2: the 54 countries of the OpenAfricaMaps catalogue.
const CODES = {
  '012': 'DZ', '024': 'AO', '204': 'BJ', '072': 'BW', 854: 'BF', 108: 'BI', 132: 'CV', 120: 'CM', 140: 'CF', 148: 'TD', 174: 'KM',
  178: 'CG', 180: 'CD', 384: 'CI', 262: 'DJ', 818: 'EG', 226: 'GQ', 232: 'ER', 748: 'SZ', 231: 'ET', 266: 'GA', 270: 'GM', 288: 'GH',
  324: 'GN', 624: 'GW', 404: 'KE', 426: 'LS', 430: 'LR', 434: 'LY', 450: 'MG', 454: 'MW', 466: 'ML', 478: 'MR', 480: 'MU', 504: 'MA',
  508: 'MZ', 516: 'NA', 562: 'NE', 566: 'NG', 646: 'RW', 678: 'ST', 686: 'SN', 690: 'SC', 694: 'SL', 706: 'SO', 710: 'ZA', 728: 'SS',
  729: 'SD', 834: 'TZ', 768: 'TG', 788: 'TN', 800: 'UG', 894: 'ZM', 716: 'ZW',
};
const NAMES = new Intl.DisplayNames('fr', { type: 'region' });

const world = simplify(presimplify(JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'))), 0.006);
const all = world.objects.countries.geometries;
const parts = (code) => all.filter((item) => CODES[item.id] === code || (code === 'SO' && item.properties.name === 'Somaliland'));

const round = (value) => Math.round(value * 100) / 100;
const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y; }, 0) / 2);

function shape(geometries) {
  const { coordinates } = merge(world, geometries);
  const rings = coordinates.map((polygon) => polygon.map((ring) => ring.slice(0, -1).map(([x, y]) => [round(x), round(y)])));
  const largest = Math.max(...rings.map(([outer]) => area(outer)));
  // Islets would be dust at this scale; a country made of islands keeps its own.
  return rings.filter(([outer]) => outer.length > 2 && (area(outer) > 0.08 || area(outer) >= largest * 0.4));
}

const countries = Object.values(CODES).map((code) => ({ code, name: NAMES.of(code), polygons: shape(parts(code)) }));
// Western Sahara is drawn without a name: it is not one of the 54 countries of the catalogue.
countries.push({ code: '', name: '', polygons: shape(all.filter((item) => item.id === '732')) });
const missing = countries.filter((country) => !country.polygons.length).map((country) => country.code);
if (missing.length) throw new Error(`No shape for ${missing}`);
writeFileSync('public/donnees/afrique.json', JSON.stringify(countries));

// The still picture, shown before the 3D is ready and when it cannot run.
const path = (polygons) => polygons.map((rings) => rings.map((ring) => `M${ring.map(([x, y]) => `${round(x + 26)} ${round(38 - y)}`).join('L')}Z`).join('')).join('');
const drawn = countries.map(({ code, polygons }) => `<path${code === 'ML' ? ' fill="#ede6e4"' : ''} d="${path(polygons)}"/>`).join('');
writeFileSync('public/donnees/afrique.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 74" fill="#8d827e" stroke="#16110f" stroke-width=".18" fill-rule="evenodd">${drawn}<circle cx="18" cy="25.35" r=".8" fill="#c4502a" stroke="none"/></svg>`);
console.log(countries.length, 'shapes,', countries.reduce((sum, item) => sum + item.polygons.flat(2).length, 0), 'points');
