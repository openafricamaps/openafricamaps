/**
 * The reference of the API: one entry per product, in the four families of the
 * service. Its French is in `apis.fr.ts`. `scripts/docs.mjs` sends every example to a running service, runs the
 * JavaScript ones, and keeps the answers in `reponses.json`. The tests compare
 * the parameters with those the service declares.
 */
export interface Param { name: string; type: string; required?: boolean; text: string }
export interface Endpoint {
  /** Anchor in the page and key of its answer. */
  id: string;
  title: string;
  method: 'GET' | 'POST';
  path: string;
  text: string;
  params?: Param[];
  /** Fields of the JSON body. */
  body?: Param[];
  /** What the answer holds, when its names do not say it. */
  fields?: Array<[name: string, text: string]>;
  /** The example: values of the path, of the query, or the body. */
  example: { path?: Record<string, string>; query?: Record<string, string>; body?: unknown };
  js: string;
  dart: string;
  /** The answer is a picture or a file, not JSON. */
  file?: string;
}
export interface Api { slug: string; name: string; lead: string; uses: string[]; right: string; notes?: string[]; endpoints: Endpoint[] }
export interface Family { id: string; name: string; text: string; apis: Api[] }

const A = { latitude: 12.6392, longitude: -8.0028 };
const B = { latitude: 12.65, longitude: -7.98 };
const C = { latitude: 12.6335, longitude: -7.9925 };
const D = { latitude: 12.6585, longitude: -7.9905 };
const at = (p: { latitude: number; longitude: number }) => `${p.latitude},${p.longitude}`;

const MODE: Param = { name: 'mode', type: 'text', text: '`driving` (default), `motorcycle`, `tricycle`, `truck`, `walking` or `cycling`. Only the modes installed on the server have their own routing.' };
const AVOID: Param = { name: 'avoid', type: 'list', text: 'What to avoid, separated by commas: `tolls`, `ferries`, `highways`, `unpaved` (dirt roads). `tolls` can go with `highways` or `unpaved`; other mixes are refused.' };
const LIMIT: Param = { name: 'limit', type: 'number', text: 'Number of results: 20 by default, 100 at most.' };
const COUNTRY: Param = { name: 'country', type: 'text', text: 'Two-letter country code, for example `ml`.' };
const LANG = 'Language of the names: `fr`, `en`, `ar`, `pt` or `sw`.';

export const FAMILIES: Family[] = [
  {
    id: 'maps', name: 'Maps', text: 'Show the map',
    apis: [
      {
        slug: 'map-tiles', name: 'Map Tiles API', right: '`styles` and `tiles`',
        lead: 'The map to display in a page or an app, light or dark.',
        uses: ['Display a map that people can move and zoom', 'Follow the light or dark theme of your app', 'Write names in the language of your users'],
        notes: ['The map is made of vectors: the device draws it with MapLibre, a free library. The fonts and icons also come from your server, no outside site is called.'],
        endpoints: [
          {
            id: 'styles', title: 'List the styles', method: 'GET', path: '/v1/maps/styles', text: 'The available styles, with the address of each one.',
            example: {}, js: 'const { data } = await oam.mapStyles();', dart: 'final styles = (await oam.mapStyles()).data;',
          },
          {
            id: 'style', title: 'Get a style', method: 'GET', path: '/v1/maps/styles/{id}', text: 'A complete MapLibre style. Give its address to the map, it does the rest.',
            params: [
              { name: 'id', type: 'text', required: true, text: '`light`, `dark`, `white`, `grayscale` or `black`. A map built with Planetiler only has `light` and `dark`.' },
              { name: 'lang', type: 'text', text: 'Preferred language for names. Without it, the local name is written.' },
            ],
            example: { path: { id: 'light' }, query: { lang: 'en' } }, file: 'A MapLibre style, in JSON.',
            js: "import { OamMap } from '@openafricamaps/sdk/map';\n\nconst map = new OamMap('#map', {\n  client: oam,\n  center: [12.6392, -8.0028],\n  theme: 'light',\n  lang: 'en',\n});",
            dart: "OamMap(\n  client: oam,\n  center: const GeoPoint(12.6392, -8.0028),\n  theme: OamMapTheme.light,\n  lang: 'en',\n)",
          },
          {
            id: 'metadata', title: 'Get the addresses of the map', method: 'GET', path: '/v1/maps/metadata', text: 'The addresses of the tiles, fonts and icons, to build your own style.',
            example: {}, js: 'const { data } = await oam.mapMetadata();', dart: 'final map = (await oam.mapMetadata()).data;',
          },
          {
            id: 'tiles', title: 'Read a tile', method: 'GET', path: '/v1/maps/tiles/basemap/{z}/{x}/{y}', text: 'One piece of the map. MapLibre asks for them itself: you do not have to.',
            params: [
              { name: 'z', type: 'number', required: true, text: 'Zoom, from 0 to 15.' },
              { name: 'x', type: 'number', required: true, text: 'Column.' },
              { name: 'y', type: 'number', required: true, text: 'Row, followed by `.pbf`.' },
            ],
            example: { path: { z: '12', x: '1956', y: '1903.pbf' } }, file: 'A vector tile in MVT format. `/v1/maps/tiles/admin/{z}/{x}/{y}.pbf` gives the administrative boundaries.',
            js: 'const { data } = await oam.mapMetadata();\nconst template = data.basemap.tiles; // contains {z}, {x} and {y}', dart: 'final template = (await oam.mapMetadata()).data.tiles;',
          },
          {
            id: 'archive', title: 'Read the whole map', method: 'GET', path: '/v1/maps/tiles/basemap.pmtiles', text: 'The whole file, in PMTiles format. The `Range` header lets you read only a part of it.',
            example: {}, file: 'A PMTiles file. Its size depends on the installed countries.',
            js: 'const url = oam.pmtilesUrl();', dart: 'final url = oam.pmtilesUrl;',
          },
        ],
      },
      {
        slug: 'static-maps', name: 'Static Maps API', right: '`styles`',
        lead: 'A picture of the map, with markers and a line, without a browser.',
        uses: ['Attach a map to a receipt, an email or a message', 'Show a finished trip in a list, without loading a real map'],
        endpoints: [
          {
            id: 'static', title: 'Create a picture', method: 'GET', path: '/v1/maps/static', text: 'The server draws the picture from the installed map.',
            params: [
              { name: 'center', type: 'position', required: true, text: 'Center of the picture: `latitude,longitude`.' },
              { name: 'zoom', type: 'number', text: 'From 0 (the world) to 18 (the street).' },
              { name: 'size', type: 'text', text: 'Width and height in pixels, `600x400` by default, at most 1280 per side.' },
              { name: 'theme', type: 'text', text: '`light` (default) or `dark`.' },
              { name: 'format', type: 'text', text: '`svg` (default), `png` or `webp`.' },
              { name: 'scale', type: 'number', text: '`2` doubles the sharpness, for phone screens.' },
              { name: 'quality', type: 'number', text: 'From 10 to 100, for `webp`. 85 by default.' },
              { name: 'markers', type: 'list', text: 'At most 50 markers, separated by `|`. Each one is written `latitude,longitude,color,text`.' },
              { name: 'path', type: 'list', text: 'At most 200 points, separated by `;`, joined by a line.' },
            ],
            example: { query: { center: at(A), zoom: '14', size: '600x320', format: 'webp', scale: '2', markers: `${at(A)},#C4502A,A` } }, file: 'image',
            js: "const url = oam.staticMapUrl({\n  center: [12.6392, -8.0028],\n  zoom: 14,\n  size: '600x320',\n  format: 'webp',\n  scale: 2,\n  markers: ['12.6392,-8.0028,#C4502A,A'],\n});",
            dart: "Image.network(\n  oam.staticMapUrl(\n    center: const GeoPoint(12.6392, -8.0028),\n    zoom: 14,\n    height: 320,\n    scale: 2,\n    markers: const [GeoPoint(12.6392, -8.0028)],\n  ),\n)",
          },
        ],
      },
      {
        slug: 'offline-maps', name: 'Offline Maps API', right: '`offline`',
        lead: 'The map and the search of a city, kept on the device to work without a network.',
        uses: ['A delivery app that works where there is no network', 'A travel guide to download before the trip'],
        notes: ['Whoever runs the server prepares the areas with `oam offline-pack`. Routes are not included: they always need the network.', 'The Flutter SDK downloads, checks, displays and searches on its own: see [Offline](/docs/offline).'],
        endpoints: [
          {
            id: 'packs', title: 'List the areas', method: 'GET', path: '/v1/maps/offline/packs', text: 'The areas to download, with their size and the fingerprint used to check each file.',
            fields: [['sha256', 'Fingerprint of the file: compare it after the download'], ['search.counts', 'Number of localities, streets and places the search knows']],
            example: {}, js: 'const { data } = await oam.offlinePacks();', dart: 'final packs = (await oam.offlinePacks()).data;',
          },
          {
            id: 'pack-map', title: 'Download the map', method: 'GET', path: '/v1/maps/offline/packs/{id}/download', text: 'The map file. A broken download resumes with the `Range` header.',
            params: [{ name: 'id', type: 'text', required: true, text: 'Identifier of the area to download.' }],
            example: { path: { id: 'bamako' } }, file: 'A PMTiles file.',
            js: "const url = oam.offlinePackDownloadUrl('bamako');", dart: "import 'package:openafricamaps/offline.dart';\n\nfinal area = await OfflineMaps(oam, folder).download(pack, lang: 'en');\nfinal map = OamMap(\n  client: oam,\n  center: area.pack.bounds.center,\n  style: area.style(),\n);",
          },
          {
            id: 'pack-search', title: 'Download the search', method: 'GET', path: '/v1/maps/offline/packs/{id}/search', text: 'An SQLite database with the localities, streets and places of the area.',
            params: [{ name: 'id', type: 'text', required: true, text: 'Identifier of the area to download.' }],
            example: { path: { id: 'bamako' } }, file: 'An SQLite database.',
            js: "const url = oam.offlinePackSearchUrl('bamako');", dart: "area.search('hopital gab', near: position);\narea.nearby(position, category: 'pharmacie');",
          },
        ],
      },
    ],
  },
  {
    id: 'routes', name: 'Routes', text: 'Get from one place to another',
    apis: [
      {
        slug: 'directions', name: 'Directions API', right: '`routing`',
        lead: 'The path, the distance and the duration between two points or more.',
        uses: ['Draw a route on the map', 'Give a fare based on distance', 'Announce an arrival time'],
        notes: ['If the server has no routing for motorcycles, tricycles or trucks, it answers with a car route and says so in `meta.modeFallback`. Read this field before you send a truck on the road.', 'There is no live traffic. The server can apply average rush hours.'],
        endpoints: [
          {
            id: 'directions', title: 'Compute a route', method: 'GET', path: '/v1/routes/directions', text: 'The best route first, with its maneuvers and the line to draw.',
            params: [
              { name: 'from', type: 'position', required: true, text: 'Start: `latitude,longitude`.' }, { name: 'to', type: 'position', required: true, text: 'Destination.' }, MODE,
              { name: 'alternatives', type: 'yes/no', text: '`true` adds other possible routes.' }, AVOID,
              { name: 'departure_time', type: 'date', text: 'ISO 8601 date, to take rush hours into account.' },
            ],
            fields: [['routes[].geometry', 'GeoJSON line: longitude first'], ['routes[].legs[].maneuvers', 'The turns, without text. For the sentences, use the Navigation API']],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle' } },
            js: "const { data, meta } = await oam.directions({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n});",
            dart: 'final trip = await oam.directions(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n);\nfinal line = trip.data.routes.first.points;',
          },
          {
            id: 'waypoints', title: 'Go through stops', method: 'POST', path: '/v1/routes/directions', text: 'From 2 to 25 points, visited in the given order. To find the best order, use the Route Optimization API.',
            body: [{ name: 'waypoints', type: 'positions', required: true, text: 'Start, stops, destination: `{ latitude, longitude }`.' }, MODE, { name: 'alternatives', type: 'yes/no', text: 'Other possible routes.' }, { name: 'avoid', type: 'list', text: 'As above, in an array.' }, { name: 'departure_time', type: 'date', text: 'ISO 8601 date.' }],
            example: { body: { waypoints: [A, C, B], mode: 'motorcycle' } },
            js: "const { data } = await oam.directions({\n  from: [12.6392, -8.0028],\n  via: [[12.6335, -7.9925]],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n});",
            dart: 'final trip = await oam.directions(\n  from: const GeoPoint(12.6392, -8.0028),\n  via: const [GeoPoint(12.6335, -7.9925)],\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n);',
          },
          {
            id: 'eta', title: 'Estimate the arrival time', method: 'GET', path: '/v1/routes/eta', text: 'Only the duration, the distance and the time: a lighter answer than a full route.',
            params: [{ name: 'from', type: 'position', required: true, text: 'Start.' }, { name: 'to', type: 'position', required: true, text: 'Destination.' }, MODE, AVOID, { name: 'depart_at', type: 'date', text: 'Departure time, now by default.' }],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle', depart_at: '2026-12-21T09:00:00Z' } },
            js: "const { data } = await oam.eta({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n  departAt: '2026-12-21T09:00:00Z',\n});",
            dart: 'final eta = (await oam.eta(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n  departAt: DateTime.utc(2026, 12, 21, 9),\n)).data;',
          },
        ],
      },
      {
        slug: 'navigation', name: 'Navigation API', right: '`routing`',
        lead: 'The route with the sentences to show and to say at each turn, in five languages.',
        uses: ['Guide a courier or a driver in your own app', 'Give landmarks where the streets have no name'],
        notes: ['To follow the vehicle live (announcements, leaving the route, new route, arrival), use `NavigationSession`, in every SDK but the one for Laravel. You give it the GPS positions, it tells you what happens.'],
        endpoints: [
          {
            id: 'navigation', title: 'Compute a guided route', method: 'GET', path: '/v1/routes/navigation', text: 'Like Directions, with the text of each maneuver.',
            params: [
              { name: 'from', type: 'position', required: true, text: 'Start.' }, { name: 'to', type: 'position', required: true, text: 'Destination.' }, MODE,
              { name: 'language', type: 'text', text: 'Language of the sentences: `fr`, `en`, `ar`, `pt` or `sw`.' }, AVOID,
              { name: 'departure_time', type: 'date', text: 'ISO 8601 date.' }, { name: 'destination_name', type: 'text', text: 'Name said on arrival.' },
            ],
            fields: [['instruction', 'Full sentence, to display'], ['voiceInstruction', 'Short sentence, to say out loud'], ['landmark', 'Landmark, when the street has no name'], ['importance', '`critical`, `important`, `normal` or `low`']],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle', language: 'en' } },
            js: "const { data } = await oam.navigation({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n  lang: 'en',\n});",
            dart: "final trip = await oam.navigation(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n  lang: 'en',\n);",
          },
        ],
      },
      {
        slug: 'distance-matrix', name: 'Distance Matrix API', right: '`routing`',
        lead: 'The durations and distances between several starts and several destinations, in one request.',
        uses: ['Pick the courier who will arrive first', 'Compare several depots for one customer'],
        endpoints: [
          {
            id: 'matrix', title: 'Compare routes', method: 'GET', path: '/v1/routes/matrix', text: '25 points per side and 300 cells at most. Without `destinations`, the starts are compared with each other.',
            params: [{ name: 'origins', type: 'positions', required: true, text: 'Starts, separated by `;`.' }, { name: 'destinations', type: 'positions', text: 'Destinations, separated by `;`.' }, MODE, { name: 'departure_time', type: 'date', text: 'ISO 8601 date, to take rush hours into account.' }],
            fields: [['durations[i][j]', 'Seconds from start i to destination j; `null` if there is no road'], ['distances[i][j]', 'Meters, in the same order']],
            example: { query: { origins: `${at(A)};${at(C)};${at(D)}`, destinations: at(B), mode: 'motorcycle' } },
            js: "const { data } = await oam.matrix({\n  origins: [\n    [12.6392, -8.0028],\n    [12.6335, -7.9925],\n    [12.6585, -7.9905],\n  ],\n  destinations: [[12.65, -7.98]],\n  mode: 'motorcycle',\n});\nconst times = data.durations.map(([seconds]) => seconds ?? Infinity);\nconst first = times.indexOf(Math.min(...times)); // the fastest",
            dart: 'final matrix = (await oam.matrix(\n  origins: const [\n    GeoPoint(12.6392, -8.0028),\n    GeoPoint(12.6335, -7.9925),\n    GeoPoint(12.6585, -7.9905),\n  ],\n  destinations: const [GeoPoint(12.65, -7.98)],\n  mode: TransportMode.motorcycle,\n)).data;',
          },
        ],
      },
      {
        slug: 'route-optimization', name: 'Route Optimization API', right: '`routing`',
        lead: 'The best order for the stops, for one courier or for a whole team.',
        uses: ['Prepare the morning round', 'Share parcels between several motorcycles without exceeding their load', 'Respect the times promised to customers'],
        notes: ['Sharing between several vehicles looks for a very good solution in one or two seconds. It is not always the best possible one: beyond a few stops, finding it for certain would take too long.'],
        endpoints: [
          {
            id: 'optimize', title: 'Order the stops of one courier', method: 'POST', path: '/v1/routes/optimize', text: 'From 2 to 50 points. The same address exists in `GET`, with `waypoints` separated by `;`.',
            params: [],
            body: [{ name: 'waypoints', type: 'positions', required: true, text: 'The stops, in any order.' }, MODE, { name: 'roundtrip', type: 'yes/no', text: 'Return to the start at the end.' }, { name: 'source', type: 'text', text: '`first` keeps the first point first.' }, { name: 'destination', type: 'text', text: '`last` keeps the last point last.' }, { name: 'departure_time', type: 'date', text: 'ISO 8601 date, to take rush hours into account.' }],
            fields: [['waypointOrder', 'Numbers of your points, in the order to follow'], ['route', 'The full route, ready to draw']],
            example: { body: { waypoints: [A, B, C, D], mode: 'motorcycle', roundtrip: true } },
            js: "const { data } = await oam.optimize({\n  waypoints: [\n    [12.6392, -8.0028],\n    [12.65, -7.98],\n    [12.6335, -7.9925],\n    [12.6585, -7.9905],\n  ],\n  mode: 'motorcycle',\n  roundtrip: true,\n});",
            dart: 'final tour = (await oam.optimize(\n  const [\n    GeoPoint(12.6392, -8.0028),\n    GeoPoint(12.65, -7.98),\n    GeoPoint(12.6335, -7.9925),\n    GeoPoint(12.6585, -7.9905),\n  ],\n  mode: TransportMode.motorcycle,\n  roundtrip: true,\n)).data;',
          },
          {
            id: 'fleet', title: 'Share the stops between several couriers', method: 'POST', path: '/v1/routes/optimize/fleet', text: 'At most 20 vehicles, 80 stops and 100 different positions. The service decides who serves which stop, and in what order.',
            body: [
              { name: 'vehicles', type: 'list', required: true, text: '`id` and `start`. Optional: `end` (back to the start by default), `openEnd`, `capacity`, `maxStops`, `availableFrom`, `availableUntil`.' },
              { name: 'stops', type: 'list', required: true, text: '`id`, `latitude`, `longitude`. Optional: `demand` (in the unit of `capacity`), `serviceSeconds`, `notBefore`, `notAfter`.' },
              MODE, { name: 'departureTime', type: 'date', text: 'Departure of all vehicles, now by default.' },
              { name: 'balance', type: 'yes/no', text: '`true` gives rounds of similar length, even if the total is a little longer.' },
              { name: 'geometry', type: 'yes/no', text: '`false` removes the lines, for a faster answer.' },
            ],
            fields: [['tours[].stops[]', 'Stops in order, with the arrival and departure times'], ['unassigned[].reason', '`UNREACHABLE`: no road. `CAPACITY`: too heavy for every vehicle. `TIME`: impossible at the requested time. `NO_ROOM`: vehicles are full'], ['unusedVehicles', 'Vehicles that were not needed']],
            example: { body: { vehicles: [{ id: 'moussa', start: A, capacity: 10 }, { id: 'awa', start: D, capacity: 10 }], stops: [{ id: 'customer-1', ...B, demand: 4 }, { id: 'customer-2', ...C, demand: 3 }, { id: 'customer-3', latitude: 12.6552, longitude: -7.9602, demand: 5, notBefore: '2026-12-21T09:30:00Z' }], mode: 'motorcycle', departureTime: '2026-12-21T09:00:00Z', geometry: false } },
            js: "const { data } = await oam.optimizeFleet({\n  vehicles: [\n    { id: 'moussa', start: [12.6392, -8.0028], capacity: 10 },\n    { id: 'awa', start: [12.6585, -7.9905], capacity: 10 },\n  ],\n  stops: [\n    { id: 'customer-1', at: [12.65, -7.98], demand: 4 },\n    { id: 'customer-2', at: [12.6335, -7.9925], demand: 3 },\n    { id: 'customer-3', at: [12.6552, -7.9602], demand: 5, notBefore: '2026-12-21T09:30:00Z' },\n  ],\n  mode: 'motorcycle',\n  departureTime: '2026-12-21T09:00:00Z',\n  geometry: false,\n});",
            dart: "final day = (await oam.optimizeFleet(\n  vehicles: const [\n    FleetVehicle(id: 'moussa', start: GeoPoint(12.6392, -8.0028), capacity: 10),\n    FleetVehicle(id: 'awa', start: GeoPoint(12.6585, -7.9905), capacity: 10),\n  ],\n  stops: [\n    const FleetStop(id: 'customer-1', at: GeoPoint(12.65, -7.98), demand: 4),\n    const FleetStop(id: 'customer-2', at: GeoPoint(12.6335, -7.9925), demand: 3),\n    FleetStop(\n      id: 'customer-3',\n      at: const GeoPoint(12.6552, -7.9602),\n      demand: 5,\n      notBefore: DateTime.utc(2026, 12, 21, 9, 30),\n    ),\n  ],\n  mode: TransportMode.motorcycle,\n  departureTime: DateTime.utc(2026, 12, 21, 9),\n)).data;",
          },
        ],
      },
      {
        slug: 'isochrone', name: 'Isochrone API', right: '`routing`',
        lead: 'Everything that can be reached in 5, 10 or 15 minutes.',
        uses: ['Draw an honest delivery area', 'See which neighborhoods are far from a health center'],
        notes: ['The outline is a good approximation, measured around the center in 16 directions. A lake in the middle of the area is not cut out.'],
        endpoints: [
          {
            id: 'isochrone', title: 'Draw the reachable area', method: 'GET', path: '/v1/routes/isochrone', text: 'One GeoJSON polygon per duration, from the smallest to the largest.',
            params: [{ name: 'center', type: 'position', required: true, text: 'Starting point.' }, { name: 'contours', type: 'list', required: true, text: '1 to 5 durations in minutes, from 1 to 60, separated by commas.' }, MODE, { name: 'departure_time', type: 'date', text: 'ISO 8601 date, to take rush hours into account.' }],
            example: { query: { center: at(A), contours: '5,10', mode: 'motorcycle' } },
            js: "const { data } = await oam.isochrone({\n  center: [12.6392, -8.0028],\n  contours: [5, 10],\n  mode: 'motorcycle',\n});",
            dart: 'final zones = (await oam.isochrone(\n  const GeoPoint(12.6392, -8.0028),\n  minutes: [5, 10],\n  mode: TransportMode.motorcycle,\n)).data;',
          },
        ],
      },
      {
        slug: 'roads', name: 'Roads API', right: '`routing`',
        lead: 'Put GPS positions back on the roads.',
        uses: ['Measure the distance really traveled', 'Clean up a shaky track', 'Move back a point that fell in a courtyard'],
        endpoints: [
          {
            id: 'map-matching', title: 'Snap a track to the roads', method: 'POST', path: '/v1/routes/map-matching', text: 'From 2 to 100 points, in travel order. A short form exists in `GET`, with `path` separated by `;`.',
            body: [{ name: 'path', type: 'list', required: true, text: '`latitude`, `longitude`, and if possible `timestamp` (seconds) and `accuracyMeters`: the result is better.' }, MODE],
            fields: [['segments', 'One piece per continuous part: a GPS gap splits the track'], ['confidence', 'From 0 to 1']],
            example: { body: { path: [A, { latitude: 12.6399, longitude: -8.0012 }, { latitude: 12.6407, longitude: -7.9996 }], mode: 'driving' } },
            js: "const { data } = await oam.mapMatching({\n  path: [\n    { latitude: 12.6392, longitude: -8.0028 },\n    { latitude: 12.6399, longitude: -8.0012 },\n    { latitude: 12.6407, longitude: -7.9996 },\n  ],\n  mode: 'driving',\n});",
            dart: 'final track = (await oam.mapMatching(const [\n  TrackPoint(GeoPoint(12.6392, -8.0028)),\n  TrackPoint(GeoPoint(12.6399, -8.0012)),\n  TrackPoint(GeoPoint(12.6407, -7.9996)),\n])).data;',
          },
          {
            id: 'nearest', title: 'Find the nearest road', method: 'GET', path: '/v1/routes/nearest', text: 'The road points closest to a position.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'number', type: 'number', text: 'Number of points, from 1 to 10.' }, MODE],
            example: { query: { at: at(A), number: '2' } },
            js: 'const { data } = await oam.nearest([12.6392, -8.0028], { number: 2 });', dart: 'final roads = (await oam.nearest(\n  const GeoPoint(12.6392, -8.0028),\n  number: 2,\n)).data.points;',
          },
        ],
      },
    ],
  },
  {
    id: 'places', name: 'Places', text: 'Find a place or an address',
    apis: [
      {
        slug: 'places', name: 'Places API', right: '`places`; `geocode` for suggestions',
        lead: 'Shops, services and public places, with search and suggestions as people type.',
        uses: ['A search bar', 'The pharmacies open around you', 'The gas stations along the way'],
        notes: ['The search ignores accents and accepts typing mistakes. Always give the position of the person: in Mali, many places share the same name.', '`isOpenNow` is `null` when the opening hours are not known. It does not mean closed.'],
        endpoints: [
          {
            id: 'places', title: 'List places', method: 'GET', path: '/v1/places', text: 'All filters combine. With `near`, the closest comes first.',
            params: [
              COUNTRY, { name: 'area', type: 'text', text: 'Administrative area, with all those it contains.' }, { name: 'locality', type: 'text', text: 'Identifier of a city or a neighborhood.' },
              { name: 'category', type: 'text', text: 'Type of place, for example `pharmacie`. The list is further down.' }, { name: 'q', type: 'text', text: 'Text searched in the name.' },
              { name: 'near', type: 'position', text: 'Position of the person.' }, { name: 'radius', type: 'number', text: 'Meters around `near`: 5,000 by default, 50,000 at most.' },
              { name: 'bbox', type: 'rectangle', text: '`west,south,east,north`: the places visible on screen.' }, { name: 'openNow', type: 'yes/no', text: 'Only the places that are open now.' },
              { name: 'source', type: 'text', text: '`osm`, `overture`, or `custom` for the places you added.' }, LIMIT, { name: 'cursor', type: 'text', text: 'Value of `meta.nextCursor`, for the next page.' },
            ],
            example: { query: { category: 'pharmacie', near: at(A), radius: '2000', limit: '2' } },
            js: "const { data, meta } = await oam.places({\n  category: 'pharmacie',\n  near: [12.6392, -8.0028],\n  radiusMeters: 2000,\n  limit: 2,\n});",
            dart: "final found = await oam.places(\n  category: 'pharmacie',\n  near: const GeoPoint(12.6392, -8.0028),\n  radiusMeters: 2000,\n);\nfinal next = found.meta.nextCursor;",
          },
          {
            id: 'search', title: 'Search places and addresses', method: 'GET', path: '/v1/places/search', text: 'The request made for a search bar: places on one side, addresses on the other.',
            params: [{ name: 'q', type: 'text', required: true, text: 'What the person typed.' }, { name: 'near', type: 'position', text: 'Position of the person.' }, { name: 'radius', type: 'number', text: 'Meters around `near`.' }, COUNTRY, { name: 'worldwide', type: 'yes/no', text: 'Also search addresses outside the default country.' }, { name: 'limit', type: 'number', text: 'For each of the two lists: 20 by default, 100 at most.' }],
            example: { query: { q: 'pharmacie hamdallaye', near: at(A), limit: '1' } },
            js: "const { data } = await oam.search({\n  q: 'pharmacie hamdallaye',\n  near: [12.6392, -8.0028],\n  limit: 1,\n});", dart: "final found = (await oam.search(\n  'pharmacie hamdallaye',\n  near: const GeoPoint(12.6392, -8.0028),\n)).data;",
          },
          {
            id: 'autocomplete', title: 'Suggest as people type', method: 'GET', path: '/v1/places/autocomplete', text: 'From 3 letters. Wait for a short pause between two keys before asking.',
            params: [{ name: 'q', type: 'text', required: true, text: 'The beginning of the name.' }, { name: 'at', type: 'position', text: 'Position of the person.' }, COUNTRY, { name: 'lang', type: 'text', text: LANG }, { name: 'worldwide', type: 'yes/no', text: 'Also search outside the default country.' }, LIMIT],
            fields: [['matchedSubstrings', 'Letters that matched, to show in bold']],
            example: { query: { q: 'badala', at: at(A), limit: '2' } },
            js: "const { data } = await oam.autocomplete({ q: 'badala', at: [12.6392, -8.0028], limit: 2 });", dart: "// The ready-made field does all this for you.\nOamSearchField(\n  client: oam,\n  near: const GeoPoint(12.6392, -8.0028),\n  onSelected: (choice) => print(choice.point),\n)",
          },
          {
            id: 'place', title: 'Read a place', method: 'GET', path: '/v1/places/{idOrSlug}', text: 'The details of a place: phone, website, opening hours, neighborhood.',
            params: [{ name: 'idOrSlug', type: 'text', required: true, text: 'Identifier given by another answer.' }],
            example: { path: { idOrSlug: '@place' } }, js: 'const { data } = await oam.place(id);', dart: 'final place = (await oam.place(id)).data;',
          },
          {
            id: 'categories', title: 'List the types of places', method: 'GET', path: '/v1/places/categories', text: 'The values accepted by `category`.',
            example: {}, js: 'const { data } = await oam.categories();', dart: 'final categories = (await oam.categories()).data;',
          },
          {
            id: 'along-route', title: 'Search along a route', method: 'POST', path: '/v1/places/along-route', text: 'The places close to a line, in the order you meet them.',
            body: [{ name: 'route', type: 'GeoJSON', required: true, text: 'A `LineString` of at most 1,000 points: the `geometry` of a route.' }, { name: 'bufferMeters', type: 'number', text: 'Distance to the road, from 25 to 5,000 m. 300 by default.' }, { name: 'category', type: 'text', text: 'Type of place.' }, { name: 'q', type: 'text', text: 'Text searched in the name.' }, { name: 'openNow', type: 'yes/no', text: 'Open now.' }, LIMIT],
            example: { body: { route: { type: 'LineString', coordinates: [[-8.0028, 12.6392], [-7.9925, 12.6335], [-7.98, 12.65]] }, bufferMeters: 400, category: 'station-service', limit: 1 } },
            js: "const trip = await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98] });\nconst { data } = await oam.placesAlongRoute({\n  route: trip.data.routes[0].geometry,\n  bufferMeters: 400,\n  category: 'station-service',\n});",
            dart: "final stations = (await oam.placesAlongRoute(\n  route.points,\n  bufferMeters: 400,\n  category: 'station-service',\n)).data;",
          },
          {
            id: 'aggregate', title: 'Count the places in an area', method: 'POST', path: '/v1/places/aggregate', text: 'The number of places per type in a circle or a polygon, without listing them.',
            body: [{ name: 'center', type: 'position', text: 'Center of the circle. Give `center` or `polygon`.' }, { name: 'radiusMeters', type: 'number', text: '5,000 by default, 50,000 at most.' }, { name: 'polygon', type: 'GeoJSON', text: 'A `Polygon` of at most 1,000 points.' }, { name: 'categories', type: 'list', text: 'Only these types.' }],
            example: { body: { center: A, radiusMeters: 1500 } },
            js: 'const { data } = await oam.aggregatePlaces({\n  center: { latitude: 12.6392, longitude: -8.0028 },\n  radiusMeters: 1500,\n});', dart: 'final count = (await oam.aggregatePlaces(\n  center: const GeoPoint(12.6392, -8.0028),\n  radiusMeters: 1500,\n)).data;',
          },
        ],
      },
      {
        slug: 'geocoding', name: 'Geocoding API', right: '`geocode`',
        lead: 'Go from an address to a position, and from a position to an address people understand.',
        uses: ['Place a customer on the map', 'Tell a courier where a point is, with a landmark', 'Give a short address to a place that has none'],
        endpoints: [
          {
            id: 'geocode', title: 'Find a position', method: 'GET', path: '/v1/places/geocode', text: 'Neighborhood, city, street, place or Plus Code. For a full address in several parts, use the Address Validation API.',
            params: [{ name: 'q', type: 'text', required: true, text: 'The name to look for.' }, COUNTRY, { name: 'lang', type: 'text', text: LANG }, { name: 'at', type: 'position', text: 'Position of the person: when names are equal, the closest comes first.' }, { name: 'worldwide', type: 'yes/no', text: 'Also search outside the default country.' }, LIMIT],
            fields: [['location', '`null` for an area whose center is not known'], ['displayName', 'Name with its surroundings, to tell apart two streets with the same name']],
            example: { query: { q: 'Badalabougou', country: 'ml', limit: '1' } },
            js: "const { data } = await oam.geocode({ q: 'Badalabougou', country: 'ml', limit: 1 });", dart: "final found = (await oam.geocode('Badalabougou', country: 'ml')).data;",
          },
          {
            id: 'reverse', title: 'Describe a position', method: 'GET', path: '/v1/places/geocode/reverse', text: 'The neighborhood, the municipality, the best-known landmark and an address as people would say it.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'detail', type: 'text', text: '`address` adds the street and the number, if they exist.' }, { name: 'language', type: 'text', text: 'Language of `humanAddress`: `fr`, `en`, `ar`, `pt` or `sw`.' }],
            fields: [['humanAddress', 'The sentence to show'], ['landmark', 'The best-known landmark within 500 m, not the closest one'], ['plusCode.local', 'Short code, to write next to the name of the city'], ['resolution', '`POLYGON`: inside a real outline. `VORONOI`: inside an estimated outline. `NEAREST`: closest neighborhood']],
            example: { query: { at: at(A), language: 'en' } },
            js: "const { data } = await oam.reverse([12.6392, -8.0028], { lang: 'en' });", dart: "final here = (await oam.reverse(\n  const GeoPoint(12.6392, -8.0028),\n  lang: 'en',\n)).data.humanAddress;",
          },
          {
            id: 'geocode-batch', title: 'Find a hundred positions at once', method: 'POST', path: '/v1/places/geocode/batch', text: 'At most 100 searches. A row with an error does not stop the others.',
            body: [{ name: 'items', type: 'list', required: true, text: 'Each item has `q`, and optionally `country`, `lang`, `at`, `limit`.' }],
            example: { body: { items: [{ q: 'Kayes', country: 'ml', limit: 1 }, { q: 'Sikasso', country: 'ml', limit: 1 }] } },
            js: "const { data } = await oam.geocodeBatch([\n  { q: 'Kayes', country: 'ml', limit: 1 },\n  { q: 'Sikasso', country: 'ml', limit: 1 },\n]);", dart: "final rows = (await oam.geocodeBatch(\n  ['Kayes', 'Sikasso'],\n  country: 'ml',\n)).data;",
          },
          {
            id: 'reverse-batch', title: 'Describe a hundred positions at once', method: 'POST', path: '/v1/places/geocode/reverse/batch', text: 'At most 100 positions, with the same answers as above.',
            body: [{ name: 'points', type: 'positions', required: true, text: '`latitude`, `longitude`, and optionally `detail`.' }],
            example: { body: { points: [A] } },
            js: 'const { data } = await oam.reverseBatch([{ latitude: 12.6392, longitude: -8.0028 }]);', dart: 'final rows = (await oam.reverseBatch(\n  const [GeoPoint(12.6392, -8.0028)],\n)).data;',
          },
          {
            id: 'plus-codes', title: 'Read and write a Plus Code', method: 'GET', path: '/v1/places/plus-codes', text: 'A short address for a place that has none. The code stands for a 14 m square, anywhere on Earth. Send `at` or `code`.',
            params: [{ name: 'at', type: 'position', text: 'Position to turn into a code.' }, { name: 'code', type: 'text', text: 'Code to place: `7C4HJXQW+MV`, or `JXQW+MV` with `near`.' }, { name: 'near', type: 'position', text: 'Reference point for the short code, for example the city center.' }, { name: 'length', type: 'number', text: '`11` stands for a 3 m square.' }],
            example: { query: { at: at(A), near: '12.65,-8' } },
            js: "const { data } = await oam.encodePlusCode([12.6392, -8.0028], { near: [12.65, -8] });\nconst back = await oam.decodePlusCode(data.shortCode ?? data.code, { near: [12.65, -8] });", dart: 'const town = GeoPoint(12.65, -8);\nfinal code = (await oam.encodePlusCode(\n  const GeoPoint(12.6392, -8.0028),\n  near: town,\n)).data;\nfinal back = await oam.decodePlusCode(code.shortCode!, near: town);',
          },
        ],
      },
      {
        slug: 'address-validation', name: 'Address Validation API', right: '`geocode`',
        lead: 'Check an address written by a customer, part by part, and suggest a clean version.',
        uses: ['Fix an address while the order is being placed', 'Sort a list of customers before a round'],
        notes: ['Landmarks are understood: “derrière la grande mosquée, Badalabougou” (behind the great mosque).', 'A door number is not on any map here: it is kept as it is and marked `NOT_CHECKED`.'],
        endpoints: [
          {
            id: 'validate', title: 'Check an address', method: 'GET', path: '/v1/places/address-validation', text: 'Separate the parts with commas, in any order.',
            params: [{ name: 'address', type: 'text', required: true, text: 'The address, as the customer wrote it.' }, COUNTRY, { name: 'near', type: 'position', text: 'Chooses between two places with the same name.' }],
            fields: [['verdict', '`CONFIRMED`: everything was found. `TO_CONFIRM`: show `suggestedAddress` and ask. `NOT_FOUND`'], ['parts[].status', '`CONFIRMED`, `CORRECTED` (other spelling), `AMBIGUOUS` (several places), `NOT_FOUND`, `NOT_CHECKED`'], ['precision', 'What the position stands for: a street, a neighborhood…']],
            example: { query: { address: 'Rue 14, Badalabugu, Bamako', country: 'ml' } },
            js: "const { data } = await oam.validateAddress({\n  address: 'Rue 14, Badalabugu, Bamako',\n  country: 'ml',\n});\nif (data.verdict === 'TO_CONFIRM') {\n  console.log(`Did you mean ${data.suggestedAddress}?`);\n}",
            dart: "final checked = (await oam.validateAddress(\n  'Rue 14, Badalabugu, Bamako',\n  country: 'ml',\n)).data;",
          },
        ],
      },
    ],
  },
  {
    id: 'regions', name: 'Regions', text: 'Know the territory',
    apis: [
      {
        slug: 'boundaries', name: 'Boundaries API', right: '`geocode`',
        lead: 'Countries, regions, districts, municipalities, cities and neighborhoods.',
        uses: ['Fill a “region, municipality, neighborhood” list', 'Split a business by area', 'Draw the outline of a neighborhood'],
        notes: ['Each country has its own levels: région and cercle in Mali. Their names are in `levelLabels`.', 'Many neighborhood outlines are estimated: `boundaryIsApproximate` says so.', 'The boundaries come from one file per country, which you can replace by yours: see [Countries and boundaries](/docs/countries-boundaries).'],
        endpoints: [
          { id: 'countries', title: 'List the countries', method: 'GET', path: '/v1/regions/countries', text: 'The installed countries, and those being prepared.', example: {}, js: 'const { data } = await oam.countries();', dart: 'final countries = (await oam.countries()).data;' },
          { id: 'country', title: 'Read a country', method: 'GET', path: '/v1/regions/countries/{iso2}', text: 'Its center, its time zone and the names of its administrative levels.', params: [{ name: 'iso2', type: 'text', required: true, text: 'Two-letter code.' }], example: { path: { iso2: 'ml' } }, js: "const { data } = await oam.country('ml');", dart: "final mali = (await oam.country('ml')).data;" },
          {
            id: 'areas', title: 'List the administrative areas', method: 'GET', path: '/v1/regions/countries/{iso2}/areas', text: 'All the areas of one level, or those another area contains.',
            params: [{ name: 'iso2', type: 'text', required: true, text: 'Country code.' }, { name: 'level', type: 'number', text: 'From 1 (the largest) to 4.' }, { name: 'parent', type: 'text', text: 'Identifier of the area that contains them.' }, { name: 'q', type: 'text', text: 'Text searched in the name.' }, LIMIT],
            example: { path: { iso2: 'ml' }, query: { level: '1', limit: '2' } }, js: "const { data } = await oam.areas('ml', { level: 1, limit: 2 });", dart: "final regions = (await oam.areas('ml', level: 1)).data;",
          },
          { id: 'area', title: 'Read an area', method: 'GET', path: '/v1/regions/areas/{idOrSlug}', text: 'The area, and all those that contain it.', params: [{ name: 'idOrSlug', type: 'text', required: true, text: 'Identifier of the area to download.' }], example: { path: { idOrSlug: '@area' } }, js: 'const { data } = await oam.area(id);', dart: 'final area = (await oam.area(id)).data;' },
          {
            id: 'localities', title: 'List cities, villages and neighborhoods', method: 'GET', path: '/v1/regions/localities', text: 'With the outline of each one if you ask for it.',
            params: [COUNTRY, { name: 'area', type: 'text', text: 'Administrative area, with those it contains.' }, { name: 'kind', type: 'list', text: '`CITY`, `TOWN`, `VILLAGE`, `HAMLET`, `SUBURB`, `QUARTER`, `NEIGHBOURHOOD`.' }, { name: 'q', type: 'text', text: 'Text searched in the name.' }, { name: 'geometry', type: 'yes/no', text: 'Adds the outline. The answer becomes heavy.' }, LIMIT],
            example: { query: { country: 'ml', kind: 'CITY', limit: '2' } }, js: "const { data } = await oam.localities({ country: 'ml', kind: 'CITY', limit: 2 });", dart: "final cities = (await oam.localities(\n  country: 'ml',\n  kinds: ['CITY'],\n)).data;",
          },
        ],
      },
      {
        slug: 'geofencing', name: 'Geofencing API', right: '`geocode`',
        lead: 'Know which area each point is in.',
        uses: ['Tell whether a customer is inside the delivery area', 'Know when a vehicle enters a depot', 'Sort orders by municipality'],
        notes: ['Nothing is stored: you send the areas with the points. So the service does not watch the vehicles for you, your app does the asking.'],
        endpoints: [
          {
            id: 'geofence', title: 'Place points inside areas', method: 'POST', path: '/v1/regions/geofence', text: 'At most 100 points and 50 areas. An area is an administrative area, a polygon or a circle.',
            body: [{ name: 'points', type: 'positions', required: true, text: '`latitude`, `longitude`, and an optional `id`.' }, { name: 'zones', type: 'list', required: true, text: '`id`, then `area` (identifier of an administrative area), `polygon` (GeoJSON), or `center` with `radiusMeters` (5,000 by default, 50,000 at most).' }],
            fields: [['inside', 'Areas that contain the point'], ['nearest', 'If it is in none of them: the closest one, and the distance to its edge']],
            example: { body: { points: [{ id: 'customer-1', ...A }, { id: 'customer-2', ...B }], zones: [{ id: 'depot', center: A, radiusMeters: 500 }] } },
            js: "const { data } = await oam.geofence({\n  points: [\n    { id: 'customer-1', latitude: 12.6392, longitude: -8.0028 },\n    { id: 'customer-2', latitude: 12.65, longitude: -7.98 },\n  ],\n  zones: [{ id: 'depot', center: [12.6392, -8.0028], radiusMeters: 500 }],\n});",
            dart: "final found = (await oam.geofence(\n  points: const [GeoPoint(12.6392, -8.0028), GeoPoint(12.65, -7.98)],\n  zones: [\n    GeofenceZone.circle(\n      'depot',\n      const GeoPoint(12.6392, -8.0028),\n      radiusMeters: 500,\n    ),\n  ],\n)).data;",
          },
        ],
      },
      {
        slug: 'time-zone', name: 'Time Zone API', right: '`geocode`',
        lead: 'What time it is somewhere.',
        uses: ['Show a correct arrival time in another country', 'Avoid calling a customer at night'],
        notes: ['For the installed countries, with one time zone per country. Eastern DR Congo therefore gets Kinshasa time, one hour off.'],
        endpoints: [
          {
            id: 'timezone', title: 'Find the local time', method: 'GET', path: '/v1/regions/timezone', text: 'Now, or at a given moment.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'time', type: 'date', text: 'ISO 8601 date, now by default.' }, { name: 'language', type: 'text', text: 'Language of the name: `fr`, `en`, `ar`, `pt` or `sw`.' }],
            example: { query: { at: at(A), time: '2026-12-21T09:00:00Z', language: 'en' } },
            js: "const { data } = await oam.timeZone([12.6392, -8.0028], {\n  time: '2026-12-21T09:00:00Z',\n  lang: 'en',\n});", dart: "final zone = (await oam.timeZone(\n  const GeoPoint(12.6392, -8.0028),\n  lang: 'en',\n)).data;",
          },
        ],
      },
    ],
  },
];

export const APIS = FAMILIES.flatMap(({ apis }) => apis);

/** Units of the minute limit taken by one request, when it is not 1. */
export const COSTS: Record<string, number> = { static: 5, matrix: 5, optimize: 5, isochrone: 5, aggregate: 5, 'along-route': 5, validate: 5, geofence: 5, fleet: 25, 'geocode-batch': 25, 'reverse-batch': 25 };

/** Address of an example, without the server. */
export function exampleUrl({ path, example }: Endpoint, ids: Record<string, string> = {}): string {
  const filled = path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = example.path?.[name] ?? name;
    return value.startsWith('@') ? (ids[value.slice(1)] ?? value) : value;
  });
  const query = Object.entries(example.query ?? {}).map(([name, value]) => `${name}=${encodeURIComponent(value).replaceAll('%2C', ',').replaceAll('%3B', ';').replaceAll('%3A', ':')}`);
  return query.length > 0 ? `${filled}?${query.join('&')}` : filled;
}
