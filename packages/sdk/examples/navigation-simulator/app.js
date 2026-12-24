import {
  NavigationSession,
  OamClient,
  createMapLibreOptions,
  createOamAttributionControl,
} from '/sdk/index.js';

const TRIPS = [
  {
    name: 'Bolibana → Quinzambougou',
    from: [12.6392, -8.0028],
    to: [12.65, -7.98],
  },
  {
    name: 'ACI 2000 → Hippodrome',
    from: [12.6286, -8.0337],
    to: [12.6601, -7.9733],
  },
  {
    name: 'Daoudabougou → Missira',
    from: [12.5836, -7.9876],
    to: [12.6568, -7.9891],
  },
];

const $ = (id) => document.getElementById(id);
const EMPTY = { type: 'FeatureCollection', features: [] };
const TICK_MS = 100;

const query = new URLSearchParams(location.search);
$('api').value = query.get('api') ?? 'http://localhost:3000';
TRIPS.forEach((trip, i) => $('trip').add(new Option(trip.name, String(i))));

/** État de la simulation en cours ; `null` avant le premier départ. */
let run = null;

// ── Géométrie ───────────────────────────────────────────────────────────────

const METERS = 111195;
const rad = Math.PI / 180;

function delta(a, b) {
  return {
    x: (b[1] - a[1]) * METERS * Math.cos(((a[0] + b[0]) / 2) * rad),
    y: (b[0] - a[0]) * METERS,
  };
}

function meters(a, b) {
  const { x, y } = delta(a, b);
  return Math.hypot(x, y);
}

function shift([lat, lng], east, north) {
  return [lat + north / METERS, lng + east / (METERS * Math.cos(lat * rad))];
}

const toLine = (route) => route.geometry.coordinates.map(([x, y]) => [y, x]);
const toLngLat = ([lat, lng]) => [lng, lat];

/** Position et cap à `distance` mètres du début de la ligne. */
function locate(line, distance) {
  let left = distance;
  for (let i = 0; i < line.length - 1; i += 1) {
    const length = meters(line[i], line[i + 1]);
    if (left <= length && length > 0) {
      const t = left / length;
      const { x, y } = delta(line[i], line[i + 1]);
      return {
        point: [
          line[i][0] + t * (line[i + 1][0] - line[i][0]),
          line[i][1] + t * (line[i + 1][1] - line[i][1]),
        ],
        heading: (Math.atan2(x, y) / rad + 360) % 360,
        done: false,
      };
    }
    left -= length;
  }
  return { point: line[line.length - 1], heading: null, done: true };
}

/** Distance parcourue sur `candidate` avant de s'écarter de 60 m de `line`. */
function leavesAfter(candidate, line) {
  for (let d = 0; d <= 1500; d += 20) {
    const { point, done } = locate(candidate, d);
    let nearest = Infinity;
    for (let s = 0; s < line.length - 1; s += 1) {
      const ab = delta(line[s], line[s + 1]);
      const ap = delta(line[s], point);
      const square = ab.x ** 2 + ab.y ** 2;
      const t = square
        ? Math.min(1, Math.max(0, (ap.x * ab.x + ap.y * ab.y) / square))
        : 0;
      nearest = Math.min(nearest, Math.hypot(ap.x - t * ab.x, ap.y - t * ab.y));
    }
    if (nearest > 60) return d;
    if (done) break;
  }
  return Infinity;
}

// ── Carte ───────────────────────────────────────────────────────────────────

let map = null;
let marker = null;

async function createMap(client, center) {
  map?.remove();
  const options = createMapLibreOptions(client, { style: 'light', lang: 'fr' });
  const hasStyle = await fetch(options.style, {
    headers: client.apiKey ? { Authorization: `Bearer ${client.apiKey}` } : {},
  }).then(
    (response) => response.ok,
    () => false,
  );
  if (!hasStyle) {
    log('Fond de carte indisponible : trajet affiché sur fond uni.', true);
    options.style = {
      version: 8,
      sources: {},
      layers: [
        {
          id: 'fond',
          type: 'background',
          paint: { 'background-color': '#F1E8E5' },
        },
      ],
    };
  }
  map = new maplibregl.Map({
    container: 'map',
    ...options,
    center: toLngLat(center),
    zoom: 14.5,
  });
  map.addControl(createOamAttributionControl(client), 'bottom-right');
  map.addControl(new maplibregl.NavigationControl(), 'top-left');
  await new Promise((resolve) => map.once('load', resolve));

  const line = (id, paint) => {
    map.addSource(id, { type: 'geojson', data: EMPTY });
    map.addLayer({
      id,
      type: 'line',
      source: id,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint,
    });
  };
  line('previous', {
    'line-color': '#786F6C',
    'line-width': 4,
    'line-dasharray': [1, 2],
  });
  line('route', { 'line-color': '#C4502A', 'line-width': 6 });
  map.addSource('trace', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'trace',
    type: 'circle',
    source: 'trace',
    paint: { 'circle-radius': 2.5, 'circle-color': '#241C19' },
  });

  const element = document.createElement('div');
  element.className = 'vehicle';
  element.innerHTML =
    '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 1 19 20 11 16 3 20Z" fill="#241C19" stroke="#fff" stroke-width="1.5"/></svg>';
  marker = new maplibregl.Marker({ element, rotationAlignment: 'map' })
    .setLngLat(toLngLat(center))
    .addTo(map);
}

function draw(id, coordinates) {
  map.getSource(id).setData({
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates },
  });
}

function drawTrace(points) {
  map.getSource('trace').setData({
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiPoint', coordinates: points.map(toLngLat) },
  });
}

// ── Panneau ─────────────────────────────────────────────────────────────────

const clockTime = (ms) =>
  new Date(ms).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const distanceText = (value) =>
  value >= 1000
    ? `${(value / 1000).toFixed(1).replace('.', ',')} km`
    : `${Math.round(value / 10) * 10} m`;

function log(message, alert = false) {
  const item = document.createElement('li');
  const time = document.createElement('time');
  time.textContent = clockTime(run?.clock ?? Date.now());
  item.append(time, message);
  item.classList.toggle('alert', alert);
  $('log').prepend(item);
}

/** L'API donne la phrase sans distance ; c'est l'application qui l'ajoute. */
function sentence({ stage, maneuver, distanceMeters, text }) {
  if (stage === 'now') return text ?? '';
  const what =
    text ?? (maneuver.type === 'arrive' ? 'tu arrives à destination' : '');
  const rounded = Math.round(distanceMeters / 10) * 10;
  return `Dans ${rounded} mètres, ${what}`;
}

function speak(text) {
  if (!$('voice').checked || !('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'fr-FR';
  speechSynthesis.speak(utterance);
}

function render(state) {
  const next = state.nextManeuver;
  $('instruction').textContent =
    state.status === 'arrived'
      ? 'Arrivé à destination'
      : next
        ? `${distanceText(state.distanceToNextManeuverMeters)} : ${next.voiceInstruction}`
        : '';
  $('remaining').textContent =
    `${distanceText(state.remainingDistanceMeters)}, ${Math.ceil(state.remainingDurationSeconds / 60)} min`;
  $('eta').textContent = clockTime(state.etaMs);
  $('lateral').textContent =
    `${Math.round(state.distanceFromRouteMeters ?? 0)} m`;
  $('status').textContent = state.isRerouting
    ? 'Hors itinéraire : recalcul en cours…'
    : state.isOffRoute
      ? 'Hors itinéraire'
      : state.status === 'arrived'
        ? 'Trajet terminé'
        : 'Sur l’itinéraire';
  $('status').classList.toggle('alert', state.isOffRoute);
}

// ── Simulation ──────────────────────────────────────────────────────────────

function createClient() {
  return new OamClient({
    baseUrl: $('api').value,
    apiKey: $('key').value,
    fetch: (...args) =>
      $('offline').checked
        ? Promise.reject(new TypeError('Réseau coupé (simulation)'))
        : fetch(...args),
  });
}

async function start() {
  stop();
  $('log').replaceChildren();
  const trip = TRIPS[Number($('trip').value)];
  const mode = $('mode').value;
  const client = createClient();
  await createMap(client, trip.from);

  const current = {
    client,
    mode,
    clock: Date.now(),
    line: [trip.from, trip.to],
    driven: 0,
    sinceFix: 0,
    noise: [0, 0],
    trace: [],
    paused: false,
    timer: null,
    session: null,
  };
  run = current;
  const session = new NavigationSession(client, {
    destination: trip.to,
    mode,
    now: () => current.clock,
  });
  current.session = session;

  session.on('progress', render);
  session.on('announcement', (announcement) => {
    const text = sentence(announcement);
    log(text);
    speak(text);
  });
  session.on('offroute', (state) =>
    log(
      `Hors itinéraire (${Math.round(state.distanceFromRouteMeters)} m)`,
      true,
    ),
  );
  session.on('rerouting', () => log('Recalcul demandé'));
  session.on('rerouted', ({ route }) => {
    log(`Nouvel itinéraire : ${distanceText(route.distanceMeters)}`);
    draw('previous', current.coordinates);
    follow(current, route);
  });
  session.on('error', (error) => {
    if (error.code === 'REROUTE_FAILED') {
      log(`Recalcul impossible : ${error.cause?.message ?? ''}`, true);
    } else {
      log(error.message, true);
    }
  });
  session.on('arrival', () => {
    log('Arrivée');
    stop();
  });

  await session.start(trip.from);
  if (run !== current) return;
  follow(current, session.route);
  const bounds = new maplibregl.LngLatBounds();
  current.coordinates.forEach((point) => bounds.extend(point));
  map.fitBounds(bounds, { padding: 60, duration: 0 });
  $('guidance').hidden = false;
  $('deviate').disabled = false;
  $('pause').disabled = false;
  current.timer = setInterval(() => tick(current), TICK_MS);
}

function stop() {
  if (run) {
    clearInterval(run.timer);
    if (run.session.state.status !== 'arrived') run.session.stop();
  }
  $('deviate').disabled = true;
  $('pause').disabled = true;
  $('pause').textContent = 'Pause';
}

/** Le livreur obéit au guidage : il rejoint le tracé puis le suit. */
function follow(current, route) {
  current.coordinates = route.geometry.coordinates;
  draw('route', current.coordinates);
  const position = locate(current.line, current.driven).point;
  const line = toLine(route);
  current.line = meters(position, line[0]) < 500 ? [position, ...line] : line;
  current.driven = 0;
  $('deviate').disabled = false;
}

/** Le livreur désobéit : il part vers un autre point, par de vraies rues. */
async function deviate() {
  const current = run;
  const { client, mode } = current;
  const position = locate(current.line, current.driven).point;
  const route = toLine(current.session.route);
  $('deviate').disabled = true;
  const decoys = [
    [700, 0],
    [-700, 0],
    [0, 700],
    [0, -700],
  ].map(([east, north]) => shift(position, east, north));
  const answers = await Promise.allSettled(
    decoys.map((to) => client.navigation({ from: position, to, mode })),
  );
  if (run !== current || current.session.state.status !== 'navigating') return;

  const here = locate(current.line, current.driven).point;
  let best = { line: null, after: Infinity };
  answers.forEach((answer) => {
    if (answer.status !== 'fulfilled') return;
    const line = [here, ...toLine(answer.value.data.routes[0])];
    const after = leavesAfter(line, route);
    if (after < best.after) best = { line, after };
  });
  if (!best.line) {
    // Hors connexion : à travers champs, perpendiculairement à la route.
    const { heading } = locate(current.line, current.driven);
    const side = ((heading ?? 0) + 90) * rad;
    best.line = [
      here,
      shift(here, 3000 * Math.sin(side), 3000 * Math.cos(side)),
    ];
  }
  current.line = best.line;
  current.driven = 0;
  log('Le livreur quitte l’itinéraire');
}

function tick(current) {
  if (current.paused) return;
  const seconds = (TICK_MS / 1000) * Number($('scale').value);
  const speed = Number($('speed').value) / 3.6;
  current.clock += seconds * 1000;
  current.driven += speed * seconds;
  const { point, heading, done } = locate(current.line, current.driven);
  marker.setLngLat(toLngLat(point));
  if (heading !== null) marker.setRotation(heading);

  current.sinceFix += seconds;
  if (current.sinceFix < 0.999) return;
  current.sinceFix = 0;
  let fix = point;
  if ($('noise').checked) {
    // Dérive lente, comme un vrai récepteur entre des immeubles.
    current.noise = current.noise.map(
      (value) => value * 0.9 + (Math.random() - 0.5) * 12,
    );
    fix = shift(point, ...current.noise);
  }
  current.trace.push(fix);
  if (current.trace.length > 600) current.trace.shift();
  drawTrace(current.trace);
  current.session.updatePosition(...fix, heading, done ? 0 : speed);
}

$('setup').addEventListener('submit', (event) => {
  event.preventDefault();
  $('start').disabled = true;
  start()
    .catch((error) => {
      stop();
      log(`Départ impossible : ${error.message}`, true);
    })
    .finally(() => {
      $('start').disabled = false;
      $('start').textContent = 'Recommencer';
    });
});
$('deviate').addEventListener('click', () => void deviate());
$('pause').addEventListener('click', () => {
  run.paused = !run.paused;
  $('pause').textContent = run.paused ? 'Reprendre' : 'Pause';
});
