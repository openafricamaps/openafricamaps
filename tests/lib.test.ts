import { describe, expect, it, vi } from 'vitest';
import { along, boundsOf, circle, isPlusCode, lineLength, meters, parseCoordinates, shift } from '../src/carte/lib/geo';
import { EXAMPLE } from '../src/carte/lib/examples';
import { bytes, countryName, distance, duration, openingHours } from '../src/carte/lib/format';
import { mainGroup, nearestFirst } from '../src/carte/lib/nearest';
import { matchQuery } from '../src/carte/lib/offline-search';
import { markOf, tagsOf } from '../src/carte/lib/marks';
import { placesOf } from '../src/carte/lib/own-places';
import { segmentsOf } from '../src/carte/lib/speeds';
import { parseTable, pointsOf, thin, toCsv } from '../src/carte/lib/tables';

// The formats below are those of the French application; `langues.test.ts` covers the English one.
vi.hoisted(() => { Object.assign(globalThis, { location: { pathname: '/fr/carte' } }); });

const BAMAKO = { latitude: 12.6392, longitude: -8.0028 };

describe('positions', () => {
  it('reads coordinates and refuses impossible ones', () => {
    expect(parseCoordinates('12.6392, -8.0028')).toEqual(BAMAKO);
    expect(parseCoordinates('12.6392 -8.0028')).toEqual(BAMAKO);
    expect(parseCoordinates('95, 10')).toBeNull();
    expect(parseCoordinates('Rue 12')).toBeNull();
  });
  it('recognises Plus Codes', () => {
    expect(isPlusCode('7C4HJXQW+MV')).toBe(true);
    expect(isPlusCode('JXQW+MV Bamako')).toBe(true);
    expect(isPlusCode('Bamako')).toBe(false);
  });
  it('measures, moves and walks along a line', () => {
    const east = shift(BAMAKO, 1000, 0);
    expect(meters(BAMAKO, east)).toBeCloseTo(1000, 0);
    const line = [[-8.0028, 12.6392], [east.longitude, east.latitude]];
    expect(lineLength(line)).toBeCloseTo(1000, 0);
    const half = along(line, 500);
    expect(meters(BAMAKO, half.point)).toBeCloseTo(500, 0);
    expect(half.heading).toBeCloseTo(90, 0);
    expect(along(line, 2000).done).toBe(true);
  });
  it('draws a closed circle and finds its bounds', () => {
    const [ring] = circle(BAMAKO, 500);
    expect(ring[0]).toEqual(ring.at(-1));
    const [west, south, east, north] = boundsOf([{ type: 'Polygon', coordinates: [ring] }])!;
    expect(west).toBeLessThan(-8.0028);
    expect(east).toBeGreaterThan(-8.0028);
    expect(south).toBeLessThan(north);
    expect(boundsOf([])).toBeNull();
  });
});

describe('names shared by several places', () => {
  const far = { title: 'Hamdallaye', point: { latitude: 15.26, longitude: -8.1 }, id: 'far' };
  const near = { title: 'HAMDALLAYÉ', point: { latitude: 12.6439, longitude: -8.0322 }, id: 'near' };
  const other = { title: 'Mairie', point: { latitude: 12.64, longitude: -8.02 }, id: 'other' };
  it('puts the nearest first and keeps the order of the names', () => {
    expect(nearestFirst([far, other, near], BAMAKO).map((item) => item.id)).toEqual(['near', 'far', 'other']);
    expect(nearestFirst([far, near], BAMAKO, 1).map((item) => item.id)).toEqual(['near']);
  });
  it('frames the main group only', () => {
    expect(mainGroup([far.point, near.point], BAMAKO)).toEqual([near.point]);
    expect(mainGroup([far.point], BAMAKO)).toEqual([far.point]);
    expect(mainGroup([], BAMAKO)).toEqual([]);
  });
});

describe('tables', () => {
  it('reads quotes, French decimals and Windows line ends', () => {
    expect(parseTable('\uFEFFnom;lat;lng\r\n"Dépôt; ""A""";12,6392;-8,0028\r\n\r\n')).toEqual([['nom', 'lat', 'lng'], ['Dépôt; "A"', '12,6392', '-8,0028']]);
    expect(pointsOf(parseTable('nom;lat;lng\nA;12,6392;-8,0028'))).toEqual([{ name: 'A', location: BAMAKO }]);
    expect(pointsOf(parseTable('12.6392, -8.0028'))).toEqual([{ name: 'Point 1', location: BAMAKO }]);
  });
  it('never writes a formula, and keeps negative numbers', () => {
    const csv = toCsv([['=HYPERLINK("x")', -8.5, null, 'a;b']]);
    expect(csv).toBe('\uFEFF"\'=HYPERLINK(""x"")";-8.5;;"a;b"\r\n');
    expect(parseTable(csv)[0][3]).toBe('a;b');
  });
  it('thins a track and keeps both ends', () => {
    const all = Array.from({ length: 1000 }, (_, i) => i);
    const some = thin(all, 100);
    expect(some).toHaveLength(100);
    expect([some[0], some.at(-1)]).toEqual([0, 999]);
  });
  it('reads own places, and gives a steady id', () => {
    const rows = parseTable('Nom;Latitude;Longitude;Catégorie;Téléphone\nRelais Médine;12,64;-8,0;boutique-kiosque;+223\nfaux;;;;');
    const { places, skipped } = placesOf(rows);
    expect(skipped).toBe(1);
    expect(places).toEqual([{ externalId: 'relais-medine-12.64000--8.00000', name: 'Relais Médine', latitude: 12.64, longitude: -8, categorySlug: 'boutique-kiosque', phone: '+223' }]);
    expect(placesOf([])).toEqual({ places: [], skipped: 0 });
  });
  it('reads the group, colour and icon of a place', () => {
    const read = placesOf(parseTable('nom;latitude;longitude;groupe;couleur;icone\nA;12,6;-8;Dépôts;Bleu;Depot\nB;12,6;-8;;Fluo;'));
    expect(read.places.map((place) => place.tags)).toEqual([{ 'marker:color': 'bleu', 'marker:icon': 'depot', 'marker:group': 'Dépôts' }, undefined]);
  });
  it('keeps the other tags of a place when its look changes', () => {
    const mark = markOf({ 'marker:color': 'rose' }, 'pharmacie');
    expect(mark).toEqual({ color: 'rose', icon: 'pharmacie', group: '' });
    expect(tagsOf({ ...mark, color: 'vert' }, { ref: '7', 'marker:color': 'rose', 'marker:group': 'X' })).toEqual({ ref: '7', 'marker:color': 'vert' });
  });
  it('reads fleet speeds', () => {
    expect(segmentsOf(parseTable('de,vers,kmh\n1,2,18\n2,3,500\n3,x,20'))).toEqual({ segments: [{ fromOsmNodeId: 1, toOsmNodeId: 2, speedKmh: 18 }], skipped: 2 });
    expect(segmentsOf([])).toEqual({ segments: [], skipped: 0 });
  });
});

describe('examples', () => {
  it('are read whole by their own screens', () => {
    expect(pointsOf(parseTable(EXAMPLE.tour))).toHaveLength(5);
    expect(pointsOf(parseTable(EXAMPLE.positions))).toHaveLength(4);
    expect(placesOf(parseTable(EXAMPLE.places))).toMatchObject({ skipped: 0, places: { length: 3 } });
    expect(segmentsOf(parseTable(EXAMPLE.speeds))).toMatchObject({ skipped: 0, segments: { length: 4 } });
  });
});

describe('texts', () => {
  it('writes distances, durations and sizes', () => {
    expect(distance(47)).toBe('47 m');
    expect(distance(654)).toBe('650 m');
    expect(distance(2440)).toBe('2,4 km');
    expect(duration(20)).toBe("moins d'1 min");
    expect(duration(3900)).toBe('1 h 05');
    expect(bytes(15_100_000)).toBe('15,1 Mo');
    expect(countryName('CI')).toBe('Côte d’Ivoire');
  });
  it('writes opening hours', () => {
    expect(openingHours('24/7')).toEqual(['24 h/24, 7 j/7']);
    expect(openingHours('Mo-Sa 08:00-20:00; Su off')).toHaveLength(2);
  });
  it('makes a safe offline query', () => {
    expect(matchQuery('Pharmacie du "pt')).toBe('"Pharmacie" "du" "pt"*');
    expect(matchQuery('  * " ')).toBeNull();
  });
});
