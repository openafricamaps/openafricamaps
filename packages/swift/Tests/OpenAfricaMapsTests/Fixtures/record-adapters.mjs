// Writes `adapters.json`: the same answers of the API, and what the adapters of
// the TypeScript SDK make of them. Run it after a change to those adapters:
//   node --experimental-transform-types packages/swift/Tests/OpenAfricaMapsTests/Fixtures/record-adapters.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';

// The sources import each other without an extension.
registerHooks({
  resolve: (name, context, next) =>
    next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context),
});
const sdk = '../../../../sdk/src';
const { OamClient } = await import(`${sdk}/client.ts`);
const { GoogleMapsAdapter } = await import(`${sdk}/adapters/google-maps.ts`);
const { MapboxAdapter } = await import(`${sdk}/adapters/mapbox.ts`);

const L = (latitude, longitude) => ({ latitude, longitude });
const geo = [
  { source: 'osm', type: 'street', id: 'w1', name: 'Rue 14', displayName: 'Rue 14, Hamdallaye, Bamako', countryCode: 'ML', location: L(12.6392, -8.0028), confidence: 0.9, matchedSubstrings: [{ offset: 0, length: 3 }] },
  { source: 'plus-code', type: 'plus_code', name: '7C4HJXQW+MV', location: L(12.64, -7.99) },
  { source: 'oam', type: 'area', id: 'a1', name: 'Ségou', displayName: 'Ségou', location: null },
];
const reverse = { country: { code: 'ML', name: 'Mali' }, breadcrumb: [], locality: null, landmark: null, humanAddress: 'À 80 m de Pharmacie A, Bamako', plusCode: { global: '7C4HJXQW+MV', local: 'JXQW+MV' }, resolution: 'LANDMARK' };
const place = { id: 'n1', name: 'Pharmacie A', location: L(12.64, -8), address: null, category: { id: 'c1', name: 'Pharmacie', slug: 'pharmacie', icon: null, description: null, parentId: null }, contact: { phone: '+223 20 00 00 00', website: null }, openingHours: null, isOpenNow: false, geo: { country: null, area: null, locality: { id: 'l1', name: 'Hamdallaye', kind: 'QUARTER' } }, osm: null, tags: null, updatedAt: '2026-01-01T00:00:00.000Z' };
const step = (type, instruction, m, s) => ({ type, modifier: null, streetName: null, distanceMeters: m, durationSeconds: s, location: L(12.6392, -8.0028), instruction, voiceInstruction: instruction });
const route = { distanceMeters: 3456, durationSeconds: 412.6, geometry: { type: 'LineString', coordinates: [[-8.0028, 12.6392], [-7.98, 12.65]] }, legs: [{ distanceMeters: 3456, durationSeconds: 412.6, maneuvers: [step('depart', 'Partez', 3400, 400.5), step('arrive', null, 0, 0)] }] };
const trip = { routes: [route], engine: 'osrm' };
const matrix = { mode: 'driving', origins: [L(1, 2)], destinations: [L(1, 2), L(3, 4)], durations: [[0, 95.4], [null, 0]], distances: [[0, 1250], [null, 0]], engine: 'osrm' };
const poly = { type: 'Polygon', coordinates: [[[-8, 12], [-7, 12], [-7, 13], [-8, 12]]] };
const zones = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { minutes: 5, mode: 'driving', reachable: true }, geometry: poly }, { type: 'Feature', properties: { minutes: 1, mode: 'driving', reachable: false }, geometry: null }] };
const tour = { route, waypointOrder: [0, 2, 1], waypoints: [{ inputIndex: 0, tripIndex: 0, location: L(12.6392, -8.0028), name: 'Rue 14' }, { inputIndex: 1, tripIndex: 1, location: L(12.65, -7.98) }], engine: 'osrm' };
const checked = { verdict: 'PARTIAL', precision: 'STREET', confirmedParts: 1, checkedParts: 2, suggestedAddress: 'Rue 14, Bamako', location: L(12.6392, -8.0028), place: reverse, parts: [{ text: 'Rue 14', type: 'STREET', status: 'CONFIRMED', name: 'Rue 14', location: null }, { text: 'Bamacko', type: 'LOCALITY', status: 'CORRECTED', name: 'Bamako', location: null }] };
const zone = { timeZone: 'Africa/Bamako', name: 'heure moyenne de Greenwich', utcOffsetMinutes: 0, localTime: '2026-01-01T00:00:00', country: { code: 'ML', name: 'Mali' } };
const fallback = { modeFallback: { requested: 'motorcycle', used: 'driving', message: 'Computed for a car.' } };
const A = { lat: 12.6392, lng: -8.0028 }, B = { lat: 12.65, lng: -7.98 }, a = [-8.0028, 12.6392], b = [-7.98, 12.65], c = [-7.99, 12.64];
const cases = [
  ['google.geocode', geo, {}, (g) => g.geocode({ address: 'Rue 14', region: 'ml', language: 'fr-FR' })],
  ['google.geocode nothing', [], {}, (g) => g.geocode({ address: 'x' })],
  ['google.reverseGeocode', reverse, {}, (g) => g.reverseGeocode({ latlng: A, language: 'fr' })],
  ['google.placeAutocomplete', geo, {}, (g) => g.placeAutocomplete({ input: 'rue', location: A, region: 'ml', language: 'fr-FR' })],
  ['google.nearbySearch', [place], {}, (g) => g.nearbySearch({ location: A, radius: 500, type: 'pharmacie', keyword: 'x', opennow: true })],
  ['google.placeDetails', place, {}, (g) => g.placeDetails({ place_id: 'n1' })],
  ['google.validateAddress', checked, {}, (g) => g.validateAddress({ address: { addressLines: ['Rue 14', 'Bamacko'], regionCode: 'ML' } })],
  ['google.timezone', zone, {}, (g) => g.timezone({ location: A, timestamp: 1767323045, language: 'fr' })],
  ['google.directions', trip, fallback, (g) => g.directions({ origin: A, destination: B, mode: 'motorcycle', language: 'fr-FR' })],
  ['google.distanceMatrix', matrix, {}, (g) => g.distanceMatrix({ origins: [A, B], destinations: [B, A], mode: 'bicycling' })],
  ['mapbox.forwardGeocode', geo, {}, (_, m) => m.forwardGeocode({ query: 'Rue 14', country: 'ml', proximity: a, language: 'fr', limit: 3 })],
  ['mapbox.reverseGeocode', reverse, {}, (_, m) => m.reverseGeocode(a, { language: 'fr' })],
  ['mapbox.getDirections', trip, {}, (_, m) => m.getDirections({ waypoints: [a, c, b], profile: 'driving-traffic', alternatives: true })],
  ['mapbox.getDirections spoken', trip, {}, (_, m) => m.getDirections({ waypoints: [a, b], profile: 'walking', language: 'fr-FR' })],
  ['mapbox.getIsochrone', zones, {}, (_, m) => m.getIsochrone({ coordinates: a, contoursMinutes: [1, 5] })],
  ['mapbox.getMatrix', matrix, {}, (_, m) => m.getMatrix({ coordinates: [a, b, c], sources: [2], destinations: [0, 1], profile: 'cycling' })],
  ['mapbox.getOptimization', tour, {}, (_, m) => m.getOptimization({ waypoints: [a, b], roundtrip: false })],
];
const out = [];
for (const [name, data, meta, call] of cases) {
  let address;
  const oam = new OamClient({ baseUrl: 'https://maps.test', fetch: async (url, init) => {
    address = [...new URL(url).searchParams].map(([k, v]) => `${k}=${v}`).sort().join(' & ');
    return new Response(JSON.stringify({ data, meta }), { status: 200 });
  }});
  const expected = await call(new GoogleMapsAdapter(oam), new MapboxAdapter(oam));
  out.push({ name, answer: { data, meta }, query: address, expected });
}
writeFileSync(join(import.meta.dirname, 'adapters.json'), JSON.stringify(out, null, 1) + '\n');
