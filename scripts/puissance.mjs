/**
 * Asks a running service one real question per function, and writes the answers
 * as drawings for the home page, over a flat map of Bamako.
 *
 *     node scripts/puissance.mjs http://localhost:3005
 *
 * Needs `public/donnees/bamako.json` (scripts/bamako.py).
 * Data: OpenStreetMap contributors, ODbL.
 */
import { readFile, writeFile } from 'node:fs/promises';

const SERVICE = (process.argv[2] ?? 'http://localhost:3005').replace(/\/+$/, '');
const CLIENT = { latitude: 12.64814, longitude: -7.95334 };
const SHOP = { latitude: 12.6392, longitude: -8.0028 };
const CENTRE = { latitude: 12.645, longitude: -7.98 };
/** The map, in metres around the client, then its size in the drawing. */
const VIEW = { west: -7600, north: 3200, metres: 9000, width: 1000, height: 800 };
const SCALE = VIEW.width / VIEW.metres;

function point([latitude, longitude]) {
  return { latitude, longitude };
}
const text = ({ latitude, longitude }) => `${latitude},${longitude}`;
const round = (value) => Math.round(value * 10) / 10;
const place = (x, y) => [round((x - VIEW.west) * SCALE), round((VIEW.north - y) * SCALE)];
const metres = (longitude, latitude) => [(longitude - CLIENT.longitude) * 111_320 * Math.cos((CLIENT.latitude * Math.PI) / 180), (latitude - CLIENT.latitude) * 110_600];
const at = ({ longitude, latitude }) => place(...metres(longitude, latitude));
const line = (coordinates) => `M${coordinates.map((pair) => place(...metres(...pair)).join(' ')).join('L')}`;
const inView = ([x, y]) => x > 0 && x < VIEW.width && y > 0 && y < VIEW.height;

async function ask(path, query, body) {
  const url = `${SERVICE}/v1/${path}${query ? `?${new URLSearchParams(query)}` : ''}`;
  const answer = await fetch(url, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!answer.ok) throw new Error(`${path}: ${answer.status} ${await answer.text()}`);
  return (await answer.json()).data;
}

/** The places of an example, moved to the street beside them. */
async function onStreets(places) {
  return Promise.all(places.map(async (place) => {
    const [street] = (await ask('routes/nearest', { at: text(point(place)), mode: 'motorcycle' })).points;
    if (street.distanceMeters > 150) throw new Error(`${place} is ${street.distanceMeters} m from a street`);
    return street.location;
  }));
}
const RIDERS = await onStreets([[12.6392, -8.0028], [12.6602, -7.9871], [12.6375, -7.9700], [12.6298, -7.9925], [12.6655, -7.9665]]);
/** In the order somebody would write them down, not the best one. */
const STOPS = await onStreets([[12.6392, -8.0028], [12.6552, -7.9602], [12.6335, -7.9925], [12.6585, -7.9905], [12.6385, -7.9745], [12.6500, -7.9768], [12.6455, -7.9560]]);
/** The clients of a morning, for two riders. */
const DEPOTS = await onStreets([[12.6630, -7.9960], [12.6330, -7.9745]]);
const CLIENTS = await onStreets([[12.6655, -7.9860], [12.6600, -7.9800], [12.6570, -7.9930], [12.6525, -7.9880], [12.6540, -7.9700], [12.6455, -7.9560], [12.6400, -7.9630], [12.6340, -7.9800], [12.6375, -7.9900], [12.6430, -7.9790]]);
const DELIVERY = 1500;

const trip = { from: text(SHOP), to: text(CLIENT) };
const ride = (await ask('routes/directions', { ...trip, mode: 'motorcycle' })).routes[0];
const car = (await ask('routes/directions', { ...trip, mode: 'driving' })).routes[0];

const around = await ask('places', { category: 'restaurant-alimentation', near: text(CENTRE), radius: 2000, limit: 100 });
/** The sentences are asked again in each language of the site. */
const inEach = async (make) => Object.fromEntries(await Promise.all(['en', 'fr'].map(async (language) => [language, await make(language)])));
const addresses = await inEach((language) => ask('places/geocode/reverse', { at: text(CLIENT), language }));
const address = addresses.fr;
const landmark = await ask(`places/${encodeURIComponent(address.landmark.id)}`);
const along = await ask('places/along-route', null, { route: ride.geometry, bufferMeters: 200, category: 'boutique-kiosque', limit: 100 });
const zone = await ask('places/aggregate', null, { center: CENTRE, radiusMeters: 1500 });
const guided = await inEach(async (language) => (await ask('routes/navigation', { ...trip, mode: 'motorcycle', language })).routes[0].legs[0].maneuvers);
const matrix = await ask('routes/matrix', { origins: RIDERS.map(text).join(';'), destinations: text(CLIENT), mode: 'motorcycle' });
const best = await ask('routes/optimize', null, { waypoints: STOPS, mode: 'motorcycle', roundtrip: true });
const team = await ask('routes/optimize/fleet', null, {
  vehicles: DEPOTS.map((start, i) => ({ id: `${i}`, start })), stops: CLIENTS.map((stop, i) => ({ id: `${i}`, ...stop })), mode: 'motorcycle', balance: true,
});
if (team.unassigned.length > 0) throw new Error('A client of the team is not served');
const fence = await ask('regions/geofence', null, { points: CLIENTS.map((client, i) => ({ id: `${i}`, ...client })), zones: [{ id: 'livraison', center: CENTRE, radiusMeters: DELIVERY }] });
const asWritten = (await ask('routes/directions', null, { waypoints: [...STOPS, STOPS[0]], mode: 'motorcycle' })).routes[0];
const reach = (await ask('routes/isochrone', { center: text(CENTRE), contours: '3,5,7', mode: 'motorcycle' })).features;

// A trace as a cheap phone records it: a point every 150 m, up to 45 m off.
const trace = [];
let left = 0;
let seed = 7;
const chance = () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647) * 2 - 1;
ride.geometry.coordinates.forEach((pair, i, all) => {
  if (!i) return;
  const [ax, ay] = all[i - 1];
  const [bx, by] = pair;
  const [mx, my] = metres(ax, ay);
  const [nx, ny] = metres(bx, by);
  const length = Math.hypot(nx - mx, ny - my);
  for (; left < length; left += 150) {
    const part = left / length;
    trace.push({ latitude: ay + (by - ay) * part + (chance() * 45) / 110_600, longitude: ax + (bx - ax) * part + (chance() * 45) / 108_600 });
  }
  left -= length;
});
const matched = await ask('routes/map-matching', null, { path: trace, mode: 'motorcycle' });

const seconds = matrix.durations.map(([value]) => value);
const report = {
  view: [VIEW.width, VIEW.height],
  client: at(CLIENT), shop: at(SHOP), centre: at(CENTRE),
  around: { count: around.length, points: around.map((item) => at(item.location)).filter(inView) },
  address: { text: { en: addresses.en.humanAddress, fr: address.humanAddress }, landmark: at(landmark.location) },
  along: { count: along.length, names: along.map((item) => item.name), points: along.map((item) => at(item.location)) },
  zone: { total: zone.total, radius: round(1500 * SCALE), categories: zone.categories.slice(0, 6) },
  ride: { line: line(ride.geometry.coordinates), metres: ride.distanceMeters, seconds: ride.durationSeconds },
  car: { line: line(car.geometry.coordinates), metres: car.distanceMeters, seconds: car.durationSeconds },
  steps: guided.fr.map((step, i) => ({ at: at(step.location), text: { en: guided.en[i].instruction, fr: step.instruction } })),
  riders: RIDERS.map((rider, i) => ({ at: at(rider), seconds: seconds[i], best: seconds[i] === Math.min(...seconds) })),
  tour: {
    line: line(best.route.geometry.coordinates), metres: best.route.distanceMeters, seconds: best.route.durationSeconds,
    writtenMetres: asWritten.distanceMeters, writtenSeconds: asWritten.durationSeconds,
    stops: best.waypoints.map((stop) => ({ at: at(STOPS[stop.inputIndex]), order: stop.tripIndex })),
  },
  team: team.tours.map((tour) => ({ line: line(tour.geometry.coordinates), start: at(DEPOTS[tour.vehicle]), stops: tour.stops.map(({ stop }) => at(CLIENTS[stop])), metres: tour.distanceMeters, seconds: tour.travelSeconds })),
  fence: { radius: round(DELIVERY * SCALE), clients: fence.map(({ point, inside }) => ({ at: at(CLIENTS[point]), inside: inside.length > 0 })) },
  reach: reach.map((feature) => ({ minutes: feature.properties.minutes, line: `${line(feature.geometry.coordinates[0])}Z` })).reverse(),
  trace: { points: trace.map(at), line: matched.segments.map((segment) => line(segment.geometry.coordinates)).join(''), metres: matched.distanceMeters },
};
await writeFile('src/accueil/puissance.json', `${JSON.stringify(report, null, 1)}\n`);

// The map under the answers.
const city = JSON.parse(await readFile('public/donnees/bamako.json', 'utf8'));
function drawn([x, y, ...moves], closed = '') {
  const [startX, startY] = place(x, y);
  let path = `M${Math.round(startX * 10) / 10} ${startY}l`;
  const parts = [];
  for (let i = 0; i < moves.length; i += 2) parts.push(`${round(moves[i] * SCALE)} ${round(-moves[i + 1] * SCALE)}`);
  path += parts.join(' ');
  return path + closed;
}
const seen = (steps) => {
  let [x, y] = steps;
  if (inView(place(x, y))) return true;
  for (let i = 2; i < steps.length; i += 2) if (inView(place((x += steps[i]), (y += steps[i + 1])))) return true;
  return false;
};
const [large, medium, small] = city.roads.map((kind) => kind.flat().filter(seen).map((steps) => drawn(steps)).join(''));
const water = city.water.map((rings) => rings.map((ring) => drawn(ring, 'z')).join('')).join('');
await writeFile('public/donnees/bamako.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${water}" fill="#0c0908" fill-rule="evenodd"/><path d="${small}" stroke="#392e29" stroke-width="1"/><path d="${medium}" stroke="#594a42" stroke-width="1.8"/><path d="${large}" stroke="#7c695f" stroke-width="3"/></svg>\n`);
console.log({ ...report, ride: ride.distanceMeters, car: car.distanceMeters, along: report.along.names, steps: report.steps.length, tour: { ...report.tour, line: 0 }, team: 0, reach: reach.length, trace: [trace.length, matched.distanceMeters, matched.confidence, matched.segments.length], around: around.length });
