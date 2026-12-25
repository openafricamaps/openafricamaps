/**
 * The reference of the API: one entry per product, in the four families of the
 * service. `scripts/docs.mjs` sends every example to a running service, runs the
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

const MODE: Param = { name: 'mode', type: 'texte', text: '`driving` (par défaut), `motorcycle`, `tricycle`, `truck`, `walking` ou `cycling`. Seuls les modes installés sur le serveur ont leur propre calcul.' };
const AVOID: Param = { name: 'avoid', type: 'liste', text: 'À éviter, séparés par des virgules : `tolls` (péages), `ferries` (bacs), `highways` (autoroutes), `unpaved` (pistes).' };
const LIMIT: Param = { name: 'limit', type: 'nombre', text: 'Nombre de résultats : 20 par défaut, 100 au plus.' };
const COUNTRY: Param = { name: 'country', type: 'texte', text: 'Code du pays en deux lettres, par exemple `ml`.' };
const LANG = 'Langue des noms : `fr`, `en`, `ar`, `pt` ou `sw`.';

export const FAMILIES: Family[] = [
  {
    id: 'maps', name: 'Maps', text: 'Montrer la carte',
    apis: [
      {
        slug: 'map-tiles', name: 'Map Tiles API', right: '`styles` et `tiles`',
        lead: 'La carte à afficher dans une page ou une application, en clair ou en sombre.',
        uses: ['Afficher une carte que l’on peut déplacer et agrandir', 'Suivre le thème clair ou sombre de votre application', 'Écrire les noms dans la langue de vos utilisateurs'],
        notes: ['La carte est vectorielle : l’appareil la dessine lui-même avec MapLibre, une bibliothèque libre. Les polices et les icônes viennent aussi de votre serveur, aucun site extérieur n’est appelé.'],
        endpoints: [
          {
            id: 'styles', title: 'Lister les styles', method: 'GET', path: '/v1/maps/styles', text: 'Les styles disponibles, avec l’adresse de chacun.',
            example: {}, js: 'const { data } = await oam.mapStyles();', dart: 'final styles = (await oam.mapStyles()).data;',
          },
          {
            id: 'style', title: 'Obtenir un style', method: 'GET', path: '/v1/maps/styles/{id}', text: 'Un style MapLibre complet. Donnez son adresse à la carte, elle fait le reste.',
            params: [
              { name: 'id', type: 'texte', required: true, text: '`light`, `dark`, `white`, `grayscale` ou `black`. La carte fabriquée avec Planetiler n’a que `light` et `dark`.' },
              { name: 'lang', type: 'texte', text: 'Langue préférée des noms. À défaut, le nom local est écrit.' },
            ],
            example: { path: { id: 'light' }, query: { lang: 'fr' } }, file: 'Un style MapLibre, au format JSON.',
            js: "import * as maplibregl from 'maplibre-gl';\nimport { createMapLibreOptions, createOamAttributionControl } from '@openafricamaps/sdk';\n\nconst map = new maplibregl.Map({\n  container: 'map',\n  center: [-8.0028, 12.6392], // MapLibre veut la longitude d’abord\n  zoom: 12,\n  ...createMapLibreOptions(oam, { style: 'light', lang: 'fr' }),\n});\nmap.addControl(createOamAttributionControl(oam)); // les sources, à toujours montrer",
            dart: "OamMap(\n  client: oam,\n  center: const GeoPoint(12.6392, -8.0028),\n  theme: OamMapTheme.light,\n  lang: 'fr',\n)",
          },
          {
            id: 'metadata', title: 'Obtenir les adresses de la carte', method: 'GET', path: '/v1/maps/metadata', text: 'Les adresses des tuiles, des polices et des icônes, pour construire votre propre style.',
            example: {}, js: 'const { data } = await oam.mapMetadata();', dart: 'final map = (await oam.mapMetadata()).data;',
          },
          {
            id: 'tiles', title: 'Lire une tuile', method: 'GET', path: '/v1/maps/tiles/basemap/{z}/{x}/{y}', text: 'Un morceau de la carte. MapLibre les demande lui-même : vous n’avez pas à le faire.',
            params: [
              { name: 'z', type: 'nombre', required: true, text: 'Zoom, de 0 à 15.' },
              { name: 'x', type: 'nombre', required: true, text: 'Colonne.' },
              { name: 'y', type: 'nombre', required: true, text: 'Ligne, suivie de `.pbf`.' },
            ],
            example: { path: { z: '12', x: '1956', y: '1903.pbf' } }, file: 'Une tuile vectorielle au format MVT. `/v1/maps/tiles/admin/{z}/{x}/{y}.pbf` donne les limites administratives.',
            js: 'const { data } = await oam.mapMetadata();\nconst template = data.basemap.tiles; // contient {z}, {x} et {y}', dart: 'final template = (await oam.mapMetadata()).data.tiles;',
          },
          {
            id: 'archive', title: 'Lire toute la carte', method: 'GET', path: '/v1/maps/tiles/basemap.pmtiles', text: 'Le fichier entier, au format PMTiles. L’en-tête `Range` permet d’en lire seulement une partie.',
            example: {}, file: 'Un fichier PMTiles. Sa taille dépend des pays installés.',
            js: 'const url = oam.pmtilesUrl();', dart: 'final url = oam.pmtilesUrl;',
          },
        ],
      },
      {
        slug: 'static-maps', name: 'Static Maps API', right: '`styles`',
        lead: 'Une image de la carte, avec des repères et un tracé, sans navigateur.',
        uses: ['Joindre un plan à un reçu, un courriel ou un message', 'Montrer un trajet terminé dans une liste, sans charger une vraie carte'],
        endpoints: [
          {
            id: 'static', title: 'Créer une image', method: 'GET', path: '/v1/maps/static', text: 'L’image est dessinée par le serveur à partir de la carte installée.',
            params: [
              { name: 'center', type: 'position', required: true, text: 'Centre de l’image : `latitude,longitude`.' },
              { name: 'zoom', type: 'nombre', text: 'De 0 (le monde) à 18 (la rue).' },
              { name: 'size', type: 'texte', text: 'Largeur et hauteur en pixels, `600x400` par défaut, 1280 au plus par côté.' },
              { name: 'theme', type: 'texte', text: '`light` (par défaut) ou `dark`.' },
              { name: 'format', type: 'texte', text: '`svg` (par défaut), `png` ou `webp`.' },
              { name: 'scale', type: 'nombre', text: '`2` double la finesse, pour les écrans de téléphone.' },
              { name: 'quality', type: 'nombre', text: 'De 10 à 100, pour `webp`. 85 par défaut.' },
              { name: 'markers', type: 'liste', text: '50 repères au plus, séparés par `|`. Chacun s’écrit `latitude,longitude,couleur,texte`.' },
              { name: 'path', type: 'liste', text: '200 points au plus, séparés par `;`, reliés par un trait.' },
            ],
            example: { query: { center: at(A), zoom: '14', size: '600x320', format: 'webp', scale: '2', markers: `${at(A)},#C4502A,A` } }, file: 'image',
            js: "const url = oam.staticMapUrl({\n  center: [12.6392, -8.0028],\n  zoom: 14,\n  size: '600x320',\n  format: 'webp',\n  scale: 2,\n  markers: ['12.6392,-8.0028,#C4502A,A'],\n});",
            dart: "Image.network(\n  oam.staticMapUrl(\n    center: const GeoPoint(12.6392, -8.0028),\n    zoom: 14,\n    height: 320,\n    scale: 2,\n    markers: const [GeoPoint(12.6392, -8.0028)],\n  ),\n)",
          },
        ],
      },
      {
        slug: 'offline-maps', name: 'Offline Maps API', right: '`offline`',
        lead: 'La carte et la recherche d’une ville, à garder dans l’appareil pour travailler sans réseau.',
        uses: ['Une application de livraison qui marche dans les zones sans réseau', 'Un guide touristique à télécharger avant le voyage'],
        notes: ['Celui qui gère le serveur prépare les zones avec `oam offline-pack`. Les trajets ne sont pas compris : ils demandent toujours le réseau.', 'Le SDK Flutter télécharge, vérifie, affiche et cherche tout seul : voir [Hors ligne](/docs/hors-ligne).'],
        endpoints: [
          {
            id: 'packs', title: 'Lister les zones', method: 'GET', path: '/v1/maps/offline/packs', text: 'Les zones à télécharger, avec leur taille et l’empreinte qui permet de vérifier chaque fichier.',
            fields: [['sha256', 'Empreinte du fichier : comparez-la après le téléchargement'], ['search.counts', 'Nombre de localités, de rues et de lieux que la recherche connaît']],
            example: {}, js: 'const { data } = await oam.offlinePacks();', dart: 'final packs = (await oam.offlinePacks()).data;',
          },
          {
            id: 'pack-map', title: 'Télécharger la carte', method: 'GET', path: '/v1/maps/offline/packs/{id}/download', text: 'Le fichier de la carte. Une coupure se reprend avec l’en-tête `Range`.',
            params: [{ name: 'id', type: 'texte', required: true, text: 'Identifiant de la zone.' }],
            example: { path: { id: 'bamako' } }, file: 'Un fichier PMTiles.',
            js: "const url = oam.offlinePackDownloadUrl('bamako');", dart: "import 'package:openafricamaps/offline.dart';\n\nfinal area = await OfflineMaps(oam, folder).download(pack, lang: 'fr');\nfinal map = OamMap(\n  client: oam,\n  center: area.pack.bounds.center,\n  style: area.style(),\n);",
          },
          {
            id: 'pack-search', title: 'Télécharger la recherche', method: 'GET', path: '/v1/maps/offline/packs/{id}/search', text: 'Une base SQLite avec les localités, les rues et les lieux de la zone.',
            params: [{ name: 'id', type: 'texte', required: true, text: 'Identifiant de la zone.' }],
            example: { path: { id: 'bamako' } }, file: 'Une base SQLite.',
            js: "const url = oam.offlinePackSearchUrl('bamako');", dart: "area.search('hopital gab', near: position);\narea.nearby(position, category: 'pharmacie');",
          },
        ],
      },
    ],
  },
  {
    id: 'routes', name: 'Routes', text: 'Aller d’un endroit à un autre',
    apis: [
      {
        slug: 'directions', name: 'Directions API', right: '`routing`',
        lead: 'Le chemin, la distance et la durée entre deux points ou plus.',
        uses: ['Tracer un trajet sur la carte', 'Donner un prix de course selon la distance', 'Annoncer une heure d’arrivée'],
        notes: ['Si le serveur n’a pas de calcul pour la moto, le tricycle ou le camion, il répond avec un trajet de voiture et le signale dans `meta.modeFallback`. Lisez ce champ avant d’envoyer un camion sur la route.', 'Il n’y a pas de trafic en direct. Le serveur peut appliquer des heures de pointe moyennes, ou les vitesses mesurées par votre flotte.'],
        endpoints: [
          {
            id: 'directions', title: 'Calculer un trajet', method: 'GET', path: '/v1/routes/directions', text: 'Le meilleur trajet d’abord, avec ses manœuvres et la ligne à dessiner.',
            params: [
              { name: 'from', type: 'position', required: true, text: 'Départ : `latitude,longitude`.' }, { name: 'to', type: 'position', required: true, text: 'Arrivée.' }, MODE,
              { name: 'alternatives', type: 'oui/non', text: '`true` ajoute d’autres trajets possibles.' }, AVOID,
              { name: 'departure_time', type: 'date', text: 'Date ISO 8601, pour tenir compte des heures de pointe.' },
            ],
            fields: [['routes[].geometry', 'Ligne GeoJSON : longitude d’abord'], ['routes[].legs[].maneuvers', 'Les virages, sans texte. Pour les phrases, prenez Navigation API']],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle' } },
            js: "const { data, meta } = await oam.directions({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n});",
            dart: 'final trip = await oam.directions(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n);\nfinal line = trip.data.routes.first.points;',
          },
          {
            id: 'waypoints', title: 'Passer par des étapes', method: 'POST', path: '/v1/routes/directions', text: 'De 2 à 25 points, visités dans l’ordre donné. Pour trouver le meilleur ordre, prenez Route Optimization API.',
            body: [{ name: 'waypoints', type: 'positions', required: true, text: 'Départ, étapes, arrivée : `{ latitude, longitude }`.' }, MODE, { name: 'alternatives', type: 'oui/non', text: 'Autres trajets possibles.' }, { name: 'avoid', type: 'liste', text: 'Comme ci-dessus, dans un tableau.' }, { name: 'departure_time', type: 'date', text: 'Date ISO 8601.' }],
            example: { body: { waypoints: [A, C, B], mode: 'motorcycle' } },
            js: "const { data } = await oam.directions({\n  from: [12.6392, -8.0028],\n  via: [[12.6335, -7.9925]],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n});",
            dart: 'final trip = await oam.directions(\n  from: const GeoPoint(12.6392, -8.0028),\n  via: const [GeoPoint(12.6335, -7.9925)],\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n);',
          },
          {
            id: 'eta', title: 'Estimer l’heure d’arrivée', method: 'GET', path: '/v1/routes/eta', text: 'Seulement la durée, la distance et l’heure : une réponse plus légère qu’un trajet complet.',
            params: [{ name: 'from', type: 'position', required: true, text: 'Départ.' }, { name: 'to', type: 'position', required: true, text: 'Arrivée.' }, MODE, AVOID, { name: 'depart_at', type: 'date', text: 'Heure du départ, maintenant par défaut.' }],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle', depart_at: '2026-12-21T09:00:00Z' } },
            js: "const { data } = await oam.eta({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n  departAt: '2026-12-21T09:00:00Z',\n});",
            dart: 'final eta = (await oam.eta(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n  departAt: DateTime.utc(2026, 12, 21, 9),\n)).data;',
          },
        ],
      },
      {
        slug: 'navigation', name: 'Navigation API', right: '`routing`',
        lead: 'Le trajet avec les phrases à afficher et à dire à chaque virage, en cinq langues.',
        uses: ['Guider un livreur ou un chauffeur dans votre propre application', 'Donner des repères là où les rues n’ont pas de nom'],
        notes: ['Pour suivre le véhicule en direct (annonces, sortie du trajet, nouveau calcul, arrivée), utilisez `NavigationSession` dans les deux SDK. Vous lui donnez les positions du GPS, elle vous prévient.'],
        endpoints: [
          {
            id: 'navigation', title: 'Calculer un trajet guidé', method: 'GET', path: '/v1/routes/navigation', text: 'Comme Directions, avec le texte de chaque manœuvre.',
            params: [
              { name: 'from', type: 'position', required: true, text: 'Départ.' }, { name: 'to', type: 'position', required: true, text: 'Arrivée.' }, MODE,
              { name: 'language', type: 'texte', text: 'Langue des phrases : `fr`, `en`, `ar`, `pt` ou `sw`.' }, AVOID,
              { name: 'departure_time', type: 'date', text: 'Date ISO 8601.' }, { name: 'destination_name', type: 'texte', text: 'Nom dit à l’arrivée.' },
            ],
            fields: [['instruction', 'Phrase complète, à afficher'], ['voiceInstruction', 'Phrase courte, à prononcer'], ['landmark', 'Repère, quand la rue n’a pas de nom'], ['importance', '`critical`, `important`, `normal` ou `low`']],
            example: { query: { from: at(A), to: at(B), mode: 'motorcycle', language: 'fr' } },
            js: "const { data } = await oam.navigation({\n  from: [12.6392, -8.0028],\n  to: [12.65, -7.98],\n  mode: 'motorcycle',\n  lang: 'fr',\n});",
            dart: "final trip = await oam.navigation(\n  from: const GeoPoint(12.6392, -8.0028),\n  to: const GeoPoint(12.65, -7.98),\n  mode: TransportMode.motorcycle,\n  lang: 'fr',\n);",
          },
        ],
      },
      {
        slug: 'distance-matrix', name: 'Distance Matrix API', right: '`routing`',
        lead: 'Les durées et les distances entre plusieurs départs et plusieurs arrivées, en une demande.',
        uses: ['Choisir le livreur qui arrivera le premier', 'Comparer plusieurs dépôts pour un même client'],
        endpoints: [
          {
            id: 'matrix', title: 'Comparer des trajets', method: 'GET', path: '/v1/routes/matrix', text: '25 points par côté et 300 cases au plus. Sans `destinations`, les départs sont comparés entre eux.',
            params: [{ name: 'origins', type: 'positions', required: true, text: 'Départs, séparés par `;`.' }, { name: 'destinations', type: 'positions', text: 'Arrivées, séparées par `;`.' }, MODE],
            fields: [['durations[i][j]', 'Secondes du départ i à l’arrivée j ; `null` s’il n’y a pas de route'], ['distances[i][j]', 'Mètres, dans le même ordre']],
            example: { query: { origins: `${at(A)};${at(C)};${at(D)}`, destinations: at(B), mode: 'motorcycle' } },
            js: "const { data } = await oam.matrix({\n  origins: [\n    [12.6392, -8.0028],\n    [12.6335, -7.9925],\n    [12.6585, -7.9905],\n  ],\n  destinations: [[12.65, -7.98]],\n  mode: 'motorcycle',\n});\nconst times = data.durations.map(([seconds]) => seconds ?? Infinity);\nconst first = times.indexOf(Math.min(...times)); // le plus rapide",
            dart: 'final matrix = (await oam.matrix(\n  origins: const [\n    GeoPoint(12.6392, -8.0028),\n    GeoPoint(12.6335, -7.9925),\n    GeoPoint(12.6585, -7.9905),\n  ],\n  destinations: const [GeoPoint(12.65, -7.98)],\n  mode: TransportMode.motorcycle,\n)).data;',
          },
        ],
      },
      {
        slug: 'route-optimization', name: 'Route Optimization API', right: '`routing`',
        lead: 'Le meilleur ordre des arrêts, pour un livreur ou pour toute une équipe.',
        uses: ['Préparer la tournée du matin', 'Partager les colis entre plusieurs motos sans dépasser leur charge', 'Respecter les heures données aux clients'],
        notes: ['Le partage entre plusieurs véhicules cherche une très bonne solution en une à deux secondes. Ce n’est pas toujours la meilleure possible : au-delà de quelques arrêts, la trouver à coup sûr prendrait trop longtemps.'],
        endpoints: [
          {
            id: 'optimize', title: 'Ordonner les arrêts d’un livreur', method: 'POST', path: '/v1/routes/optimize', text: 'De 2 à 50 points. La même adresse existe en `GET`, avec `waypoints` séparés par `;`.',
            params: [],
            body: [{ name: 'waypoints', type: 'positions', required: true, text: 'Les arrêts, dans n’importe quel ordre.' }, MODE, { name: 'roundtrip', type: 'oui/non', text: 'Revenir au départ à la fin.' }, { name: 'source', type: 'texte', text: '`first` garde le premier point en premier.' }, { name: 'destination', type: 'texte', text: '`last` garde le dernier point en dernier.' }],
            fields: [['waypointOrder', 'Numéros de vos points, dans l’ordre à suivre'], ['route', 'Le trajet complet, prêt à dessiner']],
            example: { body: { waypoints: [A, B, C, D], mode: 'motorcycle', roundtrip: true } },
            js: "const { data } = await oam.optimize({\n  waypoints: [\n    [12.6392, -8.0028],\n    [12.65, -7.98],\n    [12.6335, -7.9925],\n    [12.6585, -7.9905],\n  ],\n  mode: 'motorcycle',\n  roundtrip: true,\n});",
            dart: 'final tour = (await oam.optimize(\n  const [\n    GeoPoint(12.6392, -8.0028),\n    GeoPoint(12.65, -7.98),\n    GeoPoint(12.6335, -7.9925),\n    GeoPoint(12.6585, -7.9905),\n  ],\n  mode: TransportMode.motorcycle,\n  roundtrip: true,\n)).data;',
          },
          {
            id: 'fleet', title: 'Partager les arrêts entre plusieurs livreurs', method: 'POST', path: '/v1/routes/optimize/fleet', text: '20 véhicules, 80 arrêts et 100 positions différentes au plus. Le service décide qui sert quel arrêt et dans quel ordre.',
            body: [
              { name: 'vehicles', type: 'liste', required: true, text: '`id` et `start`. En option : `end` (retour au départ par défaut), `openEnd`, `capacity`, `maxStops`, `availableFrom`, `availableUntil`.' },
              { name: 'stops', type: 'liste', required: true, text: '`id`, `latitude`, `longitude`. En option : `demand` (dans l’unité de `capacity`), `serviceSeconds`, `notBefore`, `notAfter`.' },
              MODE, { name: 'departureTime', type: 'date', text: 'Départ de tous les véhicules, maintenant par défaut.' },
              { name: 'balance', type: 'oui/non', text: '`true` donne des tournées de durée proche, même si le total est un peu plus long.' },
              { name: 'geometry', type: 'oui/non', text: '`false` enlève les lignes, pour une réponse plus rapide.' },
            ],
            fields: [['tours[].stops[]', 'Arrêts dans l’ordre, avec l’heure d’arrivée et de départ'], ['unassigned[].reason', '`UNREACHABLE` : pas de route. `CAPACITY` : trop lourd pour tous. `TIME` : impossible à l’heure voulue. `NO_ROOM` : véhicules pleins'], ['unusedVehicles', 'Véhicules dont on n’a pas eu besoin']],
            example: { body: { vehicles: [{ id: 'moussa', start: A, capacity: 10 }, { id: 'awa', start: D, capacity: 10 }], stops: [{ id: 'client-1', ...B, demand: 4 }, { id: 'client-2', ...C, demand: 3 }, { id: 'client-3', latitude: 12.6552, longitude: -7.9602, demand: 5, notBefore: '2026-12-21T09:30:00Z' }], mode: 'motorcycle', departureTime: '2026-12-21T09:00:00Z', geometry: false } },
            js: "const { data } = await oam.optimizeFleet({\n  vehicles: [\n    { id: 'moussa', start: [12.6392, -8.0028], capacity: 10 },\n    { id: 'awa', start: [12.6585, -7.9905], capacity: 10 },\n  ],\n  stops: [\n    { id: 'client-1', at: [12.65, -7.98], demand: 4 },\n    { id: 'client-2', at: [12.6335, -7.9925], demand: 3 },\n    { id: 'client-3', at: [12.6552, -7.9602], demand: 5, notBefore: '2026-12-21T09:30:00Z' },\n  ],\n  mode: 'motorcycle',\n  departureTime: '2026-12-21T09:00:00Z',\n  geometry: false,\n});",
            dart: "final day = (await oam.optimizeFleet(\n  vehicles: const [\n    FleetVehicle(id: 'moussa', start: GeoPoint(12.6392, -8.0028), capacity: 10),\n    FleetVehicle(id: 'awa', start: GeoPoint(12.6585, -7.9905), capacity: 10),\n  ],\n  stops: [\n    const FleetStop(id: 'client-1', at: GeoPoint(12.65, -7.98), demand: 4),\n    const FleetStop(id: 'client-2', at: GeoPoint(12.6335, -7.9925), demand: 3),\n    FleetStop(\n      id: 'client-3',\n      at: const GeoPoint(12.6552, -7.9602),\n      demand: 5,\n      notBefore: DateTime.utc(2026, 12, 21, 9, 30),\n    ),\n  ],\n  mode: TransportMode.motorcycle,\n  departureTime: DateTime.utc(2026, 12, 21, 9),\n)).data;",
          },
        ],
      },
      {
        slug: 'isochrone', name: 'Isochrone API', right: '`routing`',
        lead: 'Tout ce que l’on peut atteindre en 5, 10 ou 15 minutes.',
        uses: ['Dessiner une zone de livraison honnête', 'Voir quels quartiers sont loin d’un centre de santé'],
        notes: ['Le contour est une bonne approximation, mesurée autour du centre dans 16 directions. Un lac au milieu de la zone n’est pas découpé.'],
        endpoints: [
          {
            id: 'isochrone', title: 'Dessiner la zone atteignable', method: 'GET', path: '/v1/routes/isochrone', text: 'Un polygone GeoJSON par durée, du plus petit au plus grand.',
            params: [{ name: 'center', type: 'position', required: true, text: 'Point de départ.' }, { name: 'contours', type: 'liste', required: true, text: '1 à 5 durées en minutes, de 1 à 60, séparées par des virgules.' }, MODE],
            example: { query: { center: at(A), contours: '5,10', mode: 'motorcycle' } },
            js: "const { data } = await oam.isochrone({\n  center: [12.6392, -8.0028],\n  contours: [5, 10],\n  mode: 'motorcycle',\n});",
            dart: 'final zones = (await oam.isochrone(\n  const GeoPoint(12.6392, -8.0028),\n  minutes: [5, 10],\n  mode: TransportMode.motorcycle,\n)).data;',
          },
        ],
      },
      {
        slug: 'roads', name: 'Roads API', right: '`routing`',
        lead: 'Remettre des positions GPS sur les routes.',
        uses: ['Mesurer la distance vraiment parcourue', 'Nettoyer une trace qui tremble', 'Replacer un point tombé dans une cour'],
        endpoints: [
          {
            id: 'map-matching', title: 'Recaler une trace', method: 'POST', path: '/v1/routes/map-matching', text: 'De 2 à 100 points, dans l’ordre du parcours. Une forme courte existe en `GET`, avec `path` séparé par `;`.',
            body: [{ name: 'path', type: 'liste', required: true, text: '`latitude`, `longitude`, et si possible `timestamp` (secondes) et `accuracyMeters` : le résultat est meilleur.' }, MODE],
            fields: [['segments', 'Un morceau par partie continue : une coupure du GPS sépare la trace'], ['confidence', 'De 0 à 1']],
            example: { body: { path: [A, { latitude: 12.6399, longitude: -8.0012 }, { latitude: 12.6407, longitude: -7.9996 }], mode: 'driving' } },
            js: "const { data } = await oam.mapMatching({\n  path: [\n    { latitude: 12.6392, longitude: -8.0028 },\n    { latitude: 12.6399, longitude: -8.0012 },\n    { latitude: 12.6407, longitude: -7.9996 },\n  ],\n  mode: 'driving',\n});",
            dart: 'final track = (await oam.mapMatching(const [\n  TrackPoint(GeoPoint(12.6392, -8.0028)),\n  TrackPoint(GeoPoint(12.6399, -8.0012)),\n  TrackPoint(GeoPoint(12.6407, -7.9996)),\n])).data;',
          },
          {
            id: 'nearest', title: 'Trouver la route la plus proche', method: 'GET', path: '/v1/routes/nearest', text: 'Les points de route les plus proches d’une position.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'number', type: 'nombre', text: 'Nombre de points, de 1 à 10.' }, MODE],
            example: { query: { at: at(A), number: '2' } },
            js: 'const { data } = await oam.nearest([12.6392, -8.0028], { number: 2 });', dart: 'final roads = (await oam.nearest(\n  const GeoPoint(12.6392, -8.0028),\n  number: 2,\n)).data.points;',
          },
        ],
      },
    ],
  },
  {
    id: 'places', name: 'Places', text: 'Trouver un lieu ou une adresse',
    apis: [
      {
        slug: 'places', name: 'Places API', right: '`places` ; `geocode` pour les suggestions',
        lead: 'Les commerces, services et lieux publics, avec la recherche et les suggestions pendant la frappe.',
        uses: ['Une barre de recherche', 'Les pharmacies ouvertes autour de soi', 'Les stations-service sur le trajet'],
        notes: ['La recherche ignore les accents et accepte les fautes de frappe. Donnez toujours la position de la personne : au Mali, beaucoup d’endroits portent le même nom.', '`isOpenNow` vaut `null` quand l’horaire n’est pas connu. Cela ne veut pas dire fermé.'],
        endpoints: [
          {
            id: 'places', title: 'Lister des lieux', method: 'GET', path: '/v1/places', text: 'Tous les filtres se combinent. Avec `near`, le plus proche vient d’abord.',
            params: [
              COUNTRY, { name: 'area', type: 'texte', text: 'Zone administrative, avec toutes celles qu’elle contient.' }, { name: 'locality', type: 'texte', text: 'Identifiant d’une ville ou d’un quartier.' },
              { name: 'category', type: 'texte', text: 'Type de lieu, par exemple `pharmacie`. La liste est plus bas.' }, { name: 'q', type: 'texte', text: 'Texte cherché dans le nom.' },
              { name: 'near', type: 'position', text: 'Position de la personne.' }, { name: 'radius', type: 'nombre', text: 'Mètres autour de `near` : 5 000 par défaut, 50 000 au plus.' },
              { name: 'bbox', type: 'rectangle', text: '`ouest,sud,est,nord` : les lieux visibles à l’écran.' }, { name: 'openNow', type: 'oui/non', text: 'Seulement les lieux ouverts maintenant.' },
              { name: 'source', type: 'texte', text: '`osm`, `overture`, ou `custom` pour les lieux que vous avez ajoutés.' }, LIMIT, { name: 'cursor', type: 'texte', text: 'Valeur de `meta.nextCursor`, pour la page suivante.' },
            ],
            example: { query: { category: 'pharmacie', near: at(A), radius: '2000', limit: '2' } },
            js: "const { data, meta } = await oam.places({\n  category: 'pharmacie',\n  near: [12.6392, -8.0028],\n  radiusMeters: 2000,\n  limit: 2,\n});",
            dart: "final found = await oam.places(\n  category: 'pharmacie',\n  near: const GeoPoint(12.6392, -8.0028),\n  radiusMeters: 2000,\n);\nfinal next = found.meta.nextCursor;",
          },
          {
            id: 'search', title: 'Chercher des lieux et des adresses', method: 'GET', path: '/v1/places/search', text: 'La demande qui convient à une barre de recherche : lieux d’un côté, adresses de l’autre.',
            params: [{ name: 'q', type: 'texte', required: true, text: 'Ce que la personne a écrit.' }, { name: 'near', type: 'position', text: 'Position de la personne.' }, { name: 'radius', type: 'nombre', text: 'Mètres autour de `near`.' }, COUNTRY, { name: 'worldwide', type: 'oui/non', text: 'Chercher aussi des adresses hors du pays par défaut.' }, { name: 'limit', type: 'nombre', text: 'Pour chacune des deux listes : 20 par défaut, 100 au plus.' }],
            example: { query: { q: 'pharmacie hamdallaye', near: at(A), limit: '1' } },
            js: "const { data } = await oam.search({\n  q: 'pharmacie hamdallaye',\n  near: [12.6392, -8.0028],\n  limit: 1,\n});", dart: "final found = (await oam.search(\n  'pharmacie hamdallaye',\n  near: const GeoPoint(12.6392, -8.0028),\n)).data;",
          },
          {
            id: 'autocomplete', title: 'Suggérer pendant la frappe', method: 'GET', path: '/v1/places/autocomplete', text: 'À partir de 3 lettres. Attendez une courte pause entre deux touches avant de demander.',
            params: [{ name: 'q', type: 'texte', required: true, text: 'Le début du nom.' }, { name: 'at', type: 'position', text: 'Position de la personne.' }, COUNTRY, { name: 'lang', type: 'texte', text: LANG }, { name: 'worldwide', type: 'oui/non', text: 'Chercher aussi hors du pays par défaut.' }, LIMIT],
            fields: [['matchedSubstrings', 'Lettres trouvées, à mettre en gras']],
            example: { query: { q: 'badala', at: at(A), limit: '2' } },
            js: "const { data } = await oam.autocomplete({ q: 'badala', at: [12.6392, -8.0028], limit: 2 });", dart: "// Le champ prêt à poser fait tout cela pour vous.\nOamSearchField(\n  client: oam,\n  near: const GeoPoint(12.6392, -8.0028),\n  onSelected: (choice) => print(choice.point),\n)",
          },
          {
            id: 'place', title: 'Lire un lieu', method: 'GET', path: '/v1/places/{idOrSlug}', text: 'Le détail d’un lieu : téléphone, site, horaires, quartier.',
            params: [{ name: 'idOrSlug', type: 'texte', required: true, text: 'Identifiant donné par une autre réponse.' }],
            example: { path: { idOrSlug: '@place' } }, js: 'const { data } = await oam.place(id);', dart: 'final place = (await oam.place(id)).data;',
          },
          {
            id: 'categories', title: 'Lister les types de lieux', method: 'GET', path: '/v1/places/categories', text: 'Les valeurs acceptées par `category`.',
            example: {}, js: 'const { data } = await oam.categories();', dart: 'final categories = (await oam.categories()).data;',
          },
          {
            id: 'along-route', title: 'Chercher le long d’un trajet', method: 'POST', path: '/v1/places/along-route', text: 'Les lieux proches d’une ligne, dans l’ordre où on les croise.',
            body: [{ name: 'route', type: 'GeoJSON', required: true, text: 'Une `LineString` de 1 000 points au plus : la `geometry` d’un trajet.' }, { name: 'bufferMeters', type: 'nombre', text: 'Distance à la route, de 25 à 5 000 m. 300 par défaut.' }, { name: 'category', type: 'texte', text: 'Type de lieu.' }, { name: 'q', type: 'texte', text: 'Texte cherché dans le nom.' }, { name: 'openNow', type: 'oui/non', text: 'Ouverts maintenant.' }, LIMIT],
            example: { body: { route: { type: 'LineString', coordinates: [[-8.0028, 12.6392], [-7.9925, 12.6335], [-7.98, 12.65]] }, bufferMeters: 400, category: 'station-service', limit: 1 } },
            js: "const trip = await oam.directions({ from: [12.6392, -8.0028], to: [12.65, -7.98] });\nconst { data } = await oam.placesAlongRoute({\n  route: trip.data.routes[0].geometry,\n  bufferMeters: 400,\n  category: 'station-service',\n});",
            dart: "final stations = (await oam.placesAlongRoute(\n  route.points,\n  bufferMeters: 400,\n  category: 'station-service',\n)).data;",
          },
          {
            id: 'aggregate', title: 'Compter les lieux d’une zone', method: 'POST', path: '/v1/places/aggregate', text: 'Le nombre de lieux par type dans un cercle ou un polygone, sans les lister.',
            body: [{ name: 'center', type: 'position', text: 'Centre du cercle. Donnez `center` ou `polygon`.' }, { name: 'radiusMeters', type: 'nombre', text: '5 000 par défaut, 50 000 au plus.' }, { name: 'polygon', type: 'GeoJSON', text: 'Un `Polygon` de 1 000 points au plus.' }, { name: 'categories', type: 'liste', text: 'Seulement ces types.' }],
            example: { body: { center: A, radiusMeters: 1500 } },
            js: 'const { data } = await oam.aggregatePlaces({\n  center: { latitude: 12.6392, longitude: -8.0028 },\n  radiusMeters: 1500,\n});', dart: 'final count = (await oam.aggregatePlaces(\n  center: const GeoPoint(12.6392, -8.0028),\n  radiusMeters: 1500,\n)).data;',
          },
        ],
      },
      {
        slug: 'geocoding', name: 'Geocoding API', right: '`geocode`',
        lead: 'Passer d’une adresse à une position, et d’une position à une adresse que les gens comprennent.',
        uses: ['Placer un client sur la carte', 'Dire à un livreur où se trouve un point, avec un repère', 'Donner une adresse courte à un endroit qui n’en a pas'],
        endpoints: [
          {
            id: 'geocode', title: 'Trouver une position', method: 'GET', path: '/v1/places/geocode', text: 'Quartier, ville, rue, lieu ou Plus Code. Pour une adresse complète en plusieurs morceaux, prenez Address Validation API.',
            params: [{ name: 'q', type: 'texte', required: true, text: 'Le nom cherché.' }, COUNTRY, { name: 'lang', type: 'texte', text: LANG }, { name: 'at', type: 'position', text: 'Position de la personne : à nom égal, le plus proche passe d’abord.' }, { name: 'worldwide', type: 'oui/non', text: 'Chercher aussi hors du pays par défaut.' }, LIMIT],
            fields: [['location', '`null` pour une zone dont le centre n’est pas connu'], ['displayName', 'Nom avec ses alentours, pour distinguer deux rues du même nom']],
            example: { query: { q: 'Badalabougou', country: 'ml', limit: '1' } },
            js: "const { data } = await oam.geocode({ q: 'Badalabougou', country: 'ml', limit: 1 });", dart: "final found = (await oam.geocode('Badalabougou', country: 'ml')).data;",
          },
          {
            id: 'reverse', title: 'Décrire une position', method: 'GET', path: '/v1/places/geocode/reverse', text: 'Le quartier, la commune, le repère le plus connu et une adresse comme on la dirait.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'detail', type: 'texte', text: '`address` ajoute la rue et le numéro, s’ils existent.' }, { name: 'language', type: 'texte', text: 'Langue de `humanAddress` : `fr`, `en`, `ar`, `pt` ou `sw`.' }],
            fields: [['humanAddress', 'La phrase à montrer'], ['landmark', 'Le repère le plus connu à moins de 500 m, pas le plus proche'], ['plusCode.local', 'Code court, à écrire à côté du nom de la ville'], ['resolution', '`POLYGON` : dans un vrai contour. `VORONOI` : dans un contour estimé. `NEAREST` : quartier le plus proche']],
            example: { query: { at: at(A), language: 'fr' } },
            js: "const { data } = await oam.reverse([12.6392, -8.0028], { lang: 'fr' });", dart: "final here = (await oam.reverse(\n  const GeoPoint(12.6392, -8.0028),\n  lang: 'fr',\n)).data.humanAddress;",
          },
          {
            id: 'geocode-batch', title: 'Trouver cent positions d’un coup', method: 'POST', path: '/v1/places/geocode/batch', text: '100 recherches au plus. Une ligne en erreur n’arrête pas les autres.',
            body: [{ name: 'items', type: 'liste', required: true, text: 'Chaque élément a `q`, et en option `country`, `lang`, `at`, `limit`.' }],
            example: { body: { items: [{ q: 'Kayes', country: 'ml', limit: 1 }, { q: 'Sikasso', country: 'ml', limit: 1 }] } },
            js: "const { data } = await oam.geocodeBatch([\n  { q: 'Kayes', country: 'ml', limit: 1 },\n  { q: 'Sikasso', country: 'ml', limit: 1 },\n]);", dart: "final rows = (await oam.geocodeBatch(\n  ['Kayes', 'Sikasso'],\n  country: 'ml',\n)).data;",
          },
          {
            id: 'reverse-batch', title: 'Décrire cent positions d’un coup', method: 'POST', path: '/v1/places/geocode/reverse/batch', text: '100 positions au plus, avec les mêmes réponses que ci-dessus.',
            body: [{ name: 'points', type: 'positions', required: true, text: '`latitude`, `longitude`, et en option `detail`.' }],
            example: { body: { points: [A] } },
            js: 'const { data } = await oam.reverseBatch([{ latitude: 12.6392, longitude: -8.0028 }]);', dart: 'final rows = (await oam.reverseBatch(\n  const [GeoPoint(12.6392, -8.0028)],\n)).data;',
          },
          {
            id: 'plus-codes', title: 'Lire et écrire un Plus Code', method: 'GET', path: '/v1/places/plus-codes', text: 'Une adresse courte pour un endroit qui n’en a pas. Le code désigne un carré de 14 m, partout sur Terre. Envoyez `at` ou `code`.',
            params: [{ name: 'at', type: 'position', text: 'Position à changer en code.' }, { name: 'code', type: 'texte', text: 'Code à placer : `7C4HJXQW+MV`, ou `JXQW+MV` avec `near`.' }, { name: 'near', type: 'position', text: 'Point de référence du code court, par exemple le centre de la ville.' }, { name: 'length', type: 'nombre', text: '`11` désigne un carré de 3 m.' }],
            example: { query: { at: at(A), near: '12.65,-8' } },
            js: "const { data } = await oam.encodePlusCode([12.6392, -8.0028], { near: [12.65, -8] });\nconst back = await oam.decodePlusCode(data.shortCode ?? data.code, { near: [12.65, -8] });", dart: 'const town = GeoPoint(12.65, -8);\nfinal code = (await oam.encodePlusCode(\n  const GeoPoint(12.6392, -8.0028),\n  near: town,\n)).data;\nfinal back = await oam.decodePlusCode(code.shortCode!, near: town);',
          },
        ],
      },
      {
        slug: 'address-validation', name: 'Address Validation API', right: '`geocode`',
        lead: 'Vérifier une adresse écrite par un client, morceau par morceau, et en proposer une version propre.',
        uses: ['Corriger une adresse au moment de la commande', 'Trier une liste de clients avant une tournée'],
        notes: ['Les repères sont compris : « derrière la grande mosquée, Badalabougou ».', 'Un numéro de porte n’est sur aucune carte ici : il est gardé tel quel et marqué `NOT_CHECKED`.'],
        endpoints: [
          {
            id: 'validate', title: 'Vérifier une adresse', method: 'GET', path: '/v1/places/address-validation', text: 'Séparez les morceaux par des virgules, dans n’importe quel ordre.',
            params: [{ name: 'address', type: 'texte', required: true, text: 'L’adresse, comme le client l’a écrite.' }, COUNTRY, { name: 'near', type: 'position', text: 'Choisit entre deux endroits du même nom.' }],
            fields: [['verdict', '`CONFIRMED` : tout est trouvé. `TO_CONFIRM` : montrez `suggestedAddress` et demandez. `NOT_FOUND`'], ['parts[].status', '`CONFIRMED`, `CORRECTED` (autre écriture), `AMBIGUOUS` (plusieurs endroits), `NOT_FOUND`, `NOT_CHECKED`'], ['precision', 'Ce que désigne la position : une rue, un quartier…']],
            example: { query: { address: 'Rue 14, Badalabugu, Bamako', country: 'ml' } },
            js: "const { data } = await oam.validateAddress({\n  address: 'Rue 14, Badalabugu, Bamako',\n  country: 'ml',\n});\nif (data.verdict === 'TO_CONFIRM') {\n  console.log(`Vouliez-vous dire ${data.suggestedAddress} ?`);\n}",
            dart: "final checked = (await oam.validateAddress(\n  'Rue 14, Badalabugu, Bamako',\n  country: 'ml',\n)).data;",
          },
        ],
      },
    ],
  },
  {
    id: 'regions', name: 'Regions', text: 'Connaître le territoire',
    apis: [
      {
        slug: 'boundaries', name: 'Boundaries API', right: '`geocode`',
        lead: 'Les pays, les régions, les cercles, les communes, les villes et les quartiers.',
        uses: ['Remplir une liste « région, commune, quartier »', 'Découper une activité par zone', 'Dessiner le contour d’un quartier'],
        notes: ['Chaque pays a ses propres niveaux : région, cercle, commune au Mali. Leurs noms sont dans `levelLabels`.', 'Beaucoup de contours de quartiers sont estimés : `boundaryIsApproximate` le dit.'],
        endpoints: [
          { id: 'countries', title: 'Lister les pays', method: 'GET', path: '/v1/regions/countries', text: 'Les pays installés, et ceux qui sont en préparation.', example: {}, js: 'const { data } = await oam.countries();', dart: 'final countries = (await oam.countries()).data;' },
          { id: 'country', title: 'Lire un pays', method: 'GET', path: '/v1/regions/countries/{iso2}', text: 'Son centre, son fuseau horaire et le nom de ses niveaux administratifs.', params: [{ name: 'iso2', type: 'texte', required: true, text: 'Code en deux lettres.' }], example: { path: { iso2: 'ml' } }, js: "const { data } = await oam.country('ml');", dart: "final mali = (await oam.country('ml')).data;" },
          {
            id: 'areas', title: 'Lister les zones administratives', method: 'GET', path: '/v1/regions/countries/{iso2}/areas', text: 'Toutes les zones d’un niveau, ou celles que contient une autre zone.',
            params: [{ name: 'iso2', type: 'texte', required: true, text: 'Code du pays.' }, { name: 'level', type: 'nombre', text: 'De 1 (la plus grande) à 4.' }, { name: 'parent', type: 'texte', text: 'Identifiant de la zone qui les contient.' }, { name: 'q', type: 'texte', text: 'Texte cherché dans le nom.' }, LIMIT],
            example: { path: { iso2: 'ml' }, query: { level: '1', limit: '2' } }, js: "const { data } = await oam.areas('ml', { level: 1, limit: 2 });", dart: "final regions = (await oam.areas('ml', level: 1)).data;",
          },
          { id: 'area', title: 'Lire une zone', method: 'GET', path: '/v1/regions/areas/{idOrSlug}', text: 'La zone, et toutes celles qui la contiennent.', params: [{ name: 'idOrSlug', type: 'texte', required: true, text: 'Identifiant de la zone.' }], example: { path: { idOrSlug: '@area' } }, js: 'const { data } = await oam.area(id);', dart: 'final area = (await oam.area(id)).data;' },
          {
            id: 'localities', title: 'Lister les villes, villages et quartiers', method: 'GET', path: '/v1/regions/localities', text: 'Avec le contour de chacun si vous le demandez.',
            params: [COUNTRY, { name: 'area', type: 'texte', text: 'Zone administrative, avec celles qu’elle contient.' }, { name: 'kind', type: 'liste', text: '`CITY`, `TOWN`, `VILLAGE`, `HAMLET`, `SUBURB`, `QUARTER`, `NEIGHBOURHOOD`.' }, { name: 'q', type: 'texte', text: 'Texte cherché dans le nom.' }, { name: 'geometry', type: 'oui/non', text: 'Ajoute le contour. La réponse devient lourde.' }, LIMIT],
            example: { query: { country: 'ml', kind: 'CITY', limit: '2' } }, js: "const { data } = await oam.localities({ country: 'ml', kind: 'CITY', limit: 2 });", dart: "final cities = (await oam.localities(\n  country: 'ml',\n  kinds: ['CITY'],\n)).data;",
          },
        ],
      },
      {
        slug: 'geofencing', name: 'Geofencing API', right: '`geocode`',
        lead: 'Savoir dans quelle zone se trouve chaque point.',
        uses: ['Dire si un client est dans la zone de livraison', 'Savoir quand un véhicule entre dans un dépôt', 'Ranger des commandes par commune'],
        notes: ['Rien n’est gardé : vous envoyez les zones avec les points. Le service ne surveille donc pas les véhicules à votre place, c’est votre application qui demande.'],
        endpoints: [
          {
            id: 'geofence', title: 'Placer des points dans des zones', method: 'POST', path: '/v1/regions/geofence', text: '100 points et 50 zones au plus. Une zone est une zone administrative, un polygone ou un cercle.',
            body: [{ name: 'points', type: 'positions', required: true, text: '`latitude`, `longitude`, et un `id` en option.' }, { name: 'zones', type: 'liste', required: true, text: '`id`, puis `area` (identifiant d’une zone administrative), `polygon` (GeoJSON), ou `center` avec `radiusMeters` (5 000 par défaut, 50 000 au plus).' }],
            fields: [['inside', 'Zones qui contiennent le point'], ['nearest', 'S’il n’est dans aucune : la plus proche, et la distance jusqu’à son bord']],
            example: { body: { points: [{ id: 'client-1', ...A }, { id: 'client-2', ...B }], zones: [{ id: 'depot', center: A, radiusMeters: 500 }] } },
            js: "const { data } = await oam.geofence({\n  points: [\n    { id: 'client-1', latitude: 12.6392, longitude: -8.0028 },\n    { id: 'client-2', latitude: 12.65, longitude: -7.98 },\n  ],\n  zones: [{ id: 'depot', center: [12.6392, -8.0028], radiusMeters: 500 }],\n});",
            dart: "final found = (await oam.geofence(\n  points: const [GeoPoint(12.6392, -8.0028), GeoPoint(12.65, -7.98)],\n  zones: [\n    GeofenceZone.circle(\n      'depot',\n      const GeoPoint(12.6392, -8.0028),\n      radiusMeters: 500,\n    ),\n  ],\n)).data;",
          },
        ],
      },
      {
        slug: 'time-zone', name: 'Time Zone API', right: '`geocode`',
        lead: 'L’heure qu’il est à un endroit.',
        uses: ['Afficher une heure d’arrivée juste dans un autre pays', 'Ne pas appeler un client la nuit'],
        notes: ['Pour les pays installés, avec un fuseau par pays. L’est de la RD Congo reçoit donc l’heure de Kinshasa, avec une heure d’écart.'],
        endpoints: [
          {
            id: 'timezone', title: 'Trouver l’heure locale', method: 'GET', path: '/v1/regions/timezone', text: 'Maintenant, ou à un moment donné.',
            params: [{ name: 'at', type: 'position', required: true, text: '`latitude,longitude`.' }, { name: 'time', type: 'date', text: 'Date ISO 8601, maintenant par défaut.' }, { name: 'language', type: 'texte', text: 'Langue du nom : `fr`, `en`, `ar`, `pt` ou `sw`.' }],
            example: { query: { at: at(A), time: '2026-12-21T09:00:00Z', language: 'fr' } },
            js: "const { data } = await oam.timeZone([12.6392, -8.0028], {\n  time: '2026-12-21T09:00:00Z',\n  lang: 'fr',\n});", dart: "final zone = (await oam.timeZone(\n  const GeoPoint(12.6392, -8.0028),\n  lang: 'fr',\n)).data;",
          },
        ],
      },
    ],
  },
];

export const APIS = FAMILIES.flatMap(({ apis }) => apis);

/** Units of the minute limit taken by one request, when it is not 1. */
export const COSTS: Record<string, number> = { static: 5, matrix: 5, optimize: 5, isochrone: 5, aggregate: 5, validate: 5, geofence: 5, fleet: 25, 'geocode-batch': 25, 'reverse-batch': 25 };

/** Address of an example, without the server. */
export function exampleUrl({ path, example }: Endpoint, ids: Record<string, string> = {}): string {
  const filled = path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = example.path?.[name] ?? name;
    return value.startsWith('@') ? (ids[value.slice(1)] ?? value) : value;
  });
  const query = Object.entries(example.query ?? {}).map(([name, value]) => `${name}=${encodeURIComponent(value).replaceAll('%2C', ',').replaceAll('%3B', ';').replaceAll('%3A', ':')}`);
  return query.length > 0 ? `${filled}?${query.join('&')}` : filled;
}
