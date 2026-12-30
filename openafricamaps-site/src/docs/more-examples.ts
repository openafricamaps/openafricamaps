/**
 * The examples of `apis.ts` in the other languages, by endpoint. React Native
 * takes the JavaScript one, unless it has its own here: `native`.
 */
export interface MoreExamples { native?: string; kotlin: string; swift: string; php: string }

export const EXAMPLES: Record<string, MoreExamples> = {
  // ── Maps ────────────────────────────────────────────────────────────────
  styles: {
    kotlin: 'val styles = oam.mapStyles().data',
    swift: 'let styles = try await oam.mapStyles().data',
    php: '$styles = Oam::mapStyles()->data;',
  },
  style: {
    native: `import { OamMap } from '@openafricamaps/react-native';

<OamMap
  client={oam}
  center={[12.6392, -8.0028]}
  theme="light"
  lang="en"
/>`,
    kotlin: `OamMap(
    client = oam,
    center = GeoPoint(12.6392, -8.0028),
    theme = OamMapTheme.LIGHT,
    lang = "en",
)`,
    swift: `import OpenAfricaMapsUI

OamMap(
  client: oam,
  center: LatLng(12.6392, -8.0028),
  theme: .light,
  lang: "en"
)`,
    php: `// In a Blade page:
// <x-oam-map :center="[12.6392, -8.0028]" theme="light" lang="en" />
$url = Oam::styleUrl('light', lang: 'en');`,
  },
  metadata: {
    kotlin: 'val map = oam.mapMetadata().data',
    swift: 'let map = try await oam.mapMetadata().data',
    php: '$map = Oam::mapMetadata()->data;',
  },
  tiles: {
    kotlin: 'val template = oam.mapMetadata().data.basemap.tiles // contains {z}, {x} and {y}',
    swift: 'let template = try await oam.mapMetadata().data.basemap.tiles // contains {z}, {x} and {y}',
    php: "$template = Oam::mapMetadata()->data->basemap['tiles']; // contains {z}, {x} and {y}",
  },
  archive: {
    kotlin: 'val url = oam.pmtilesUrl()',
    swift: 'let url = oam.pmtilesUrl()',
    php: '$url = Oam::pmtilesUrl();',
  },
  static: {
    native: `<Image
  style={{ width: 600, height: 320 }}
  source={{
    uri: oam.staticMapUrl({
      center: [12.6392, -8.0028],
      zoom: 14,
      size: '600x320',
      format: 'webp',
      scale: 2,
      markers: ['12.6392,-8.0028,#C4502A,A'],
    }),
  }}
/>`,
    kotlin: `val url = oam.staticMapUrl(
    center = GeoPoint(12.6392, -8.0028),
    zoom = 14.0,
    size = "600x320",
    format = StaticMapFormat.WEBP,
    scale = 2,
    markers = listOf("12.6392,-8.0028,#C4502A,A"),
)`,
    swift: `let url = oam.staticMapUrl(
  center: LatLng(12.6392, -8.0028),
  zoom: 14,
  size: "600x320",
  format: .webp,
  scale: 2,
  markers: ["12.6392,-8.0028,#C4502A,A"]
)`,
    php: `$url = Oam::staticMapUrl(
    center: [12.6392, -8.0028],
    zoom: 14,
    size: '600x320',
    format: 'webp',
    scale: 2,
    markers: ['12.6392,-8.0028,#C4502A,A'],
);`,
  },
  packs: {
    kotlin: 'val packs = oam.offlinePacks().data',
    swift: 'let packs = try await oam.offlinePacks().data',
    php: '$packs = Oam::offlinePacks()->data;',
  },
  'pack-map': {
    native: `import { OfflineMaps } from '@openafricamaps/react-native/offline';

const area = await new OfflineMaps(oam).download(pack, { lang: 'en' });

<OamMap client={oam} center={area.center} mapStyle={area.style()} />;`,
    kotlin: `val area = OfflineMaps(oam, context.noBackupFilesDir).download(pack, lang = "en")
val style = area.style()

// In the interface:
OamMap(client = oam, center = area.pack.bbox.center, style = style)`,
    swift: `import OpenAfricaMapsOffline

let area = try await OfflineMaps(client: oam, directory: folder).download(pack, lang: "en")
let style = try area.style()

// In the interface:
OamMap(client: oam, center: area.pack.bbox.center, style: style)`,
    php: "$url = Oam::offlinePackDownloadUrl('bamako');",
  },
  'pack-search': {
    native: `await area.search('hopital gab', { near: position });
await area.nearby(position, { category: 'pharmacie' });`,
    kotlin: `val found = area.search("hopital gab", near = position)
val pharmacies = area.nearby(position, category = "pharmacie")`,
    swift: `let found = try area.search("hopital gab", near: position)
let pharmacies = try area.nearby(position, category: "pharmacie")`,
    php: "$url = Oam::offlinePackSearchUrl('bamako');",
  },

  // ── Routes ──────────────────────────────────────────────────────────────
  directions: {
    kotlin: `val trip = oam.directions(
    from = GeoPoint(12.6392, -8.0028),
    to = GeoPoint(12.65, -7.98),
    mode = TransportMode.MOTORCYCLE,
)
val line = trip.data.routes.first().points`,
    swift: `let trip = try await oam.directions(
  from: LatLng(12.6392, -8.0028),
  to: LatLng(12.65, -7.98),
  mode: .motorcycle
)
let line = trip.data.routes[0].geometry.points`,
    php: `$trip = Oam::directions(
    from: [12.6392, -8.0028],
    to: [12.65, -7.98],
    mode: TransportMode::Motorcycle,
);
$seconds = $trip->data->routes[0]->durationSeconds;`,
  },
  waypoints: {
    kotlin: `val trip = oam.directions(
    from = GeoPoint(12.6392, -8.0028),
    via = listOf(GeoPoint(12.6335, -7.9925)),
    to = GeoPoint(12.65, -7.98),
    mode = TransportMode.MOTORCYCLE,
)`,
    swift: `let trip = try await oam.directions(
  from: LatLng(12.6392, -8.0028),
  to: LatLng(12.65, -7.98),
  via: [LatLng(12.6335, -7.9925)],
  mode: .motorcycle
)`,
    php: `$trip = Oam::directions(
    from: [12.6392, -8.0028],
    via: [[12.6335, -7.9925]],
    to: [12.65, -7.98],
    mode: TransportMode::Motorcycle,
);`,
  },
  eta: {
    kotlin: `val eta = oam.eta(
    from = GeoPoint(12.6392, -8.0028),
    to = GeoPoint(12.65, -7.98),
    mode = TransportMode.MOTORCYCLE,
    departAt = Instant.parse("2026-12-21T09:00:00Z"),
).data`,
    swift: `let eta = try await oam.eta(
  from: LatLng(12.6392, -8.0028),
  to: LatLng(12.65, -7.98),
  mode: .motorcycle,
  departAt: ISO8601DateFormatter().date(from: "2026-12-21T09:00:00Z")
).data`,
    php: `$eta = Oam::eta(
    from: [12.6392, -8.0028],
    to: [12.65, -7.98],
    mode: TransportMode::Motorcycle,
    departAt: '2026-12-21T09:00:00Z', // or a Carbon date
)->data;`,
  },
  navigation: {
    kotlin: `val trip = oam.navigation(
    from = GeoPoint(12.6392, -8.0028),
    to = GeoPoint(12.65, -7.98),
    mode = TransportMode.MOTORCYCLE,
    lang = "en",
)`,
    swift: `let trip = try await oam.navigation(
  from: LatLng(12.6392, -8.0028),
  to: LatLng(12.65, -7.98),
  mode: .motorcycle,
  lang: "en"
)`,
    php: `$trip = Oam::navigation(
    from: [12.6392, -8.0028],
    to: [12.65, -7.98],
    mode: TransportMode::Motorcycle,
    lang: 'en',
);`,
  },
  matrix: {
    kotlin: `val matrix = oam.matrix(
    origins = listOf(
        GeoPoint(12.6392, -8.0028),
        GeoPoint(12.6335, -7.9925),
        GeoPoint(12.6585, -7.9905),
    ),
    destinations = listOf(GeoPoint(12.65, -7.98)),
    mode = TransportMode.MOTORCYCLE,
).data
val times = matrix.durations.map { it.first() ?: Double.MAX_VALUE }
val first = times.indexOf(times.min()) // the fastest`,
    swift: `let matrix = try await oam.matrix(
  origins: [
    LatLng(12.6392, -8.0028),
    LatLng(12.6335, -7.9925),
    LatLng(12.6585, -7.9905),
  ],
  destinations: [LatLng(12.65, -7.98)],
  mode: .motorcycle
).data
let times = matrix.durations.map { $0[0] ?? .infinity }
let first = times.firstIndex(of: times.min()!) // the fastest`,
    php: `$matrix = Oam::matrix(
    origins: [
        [12.6392, -8.0028],
        [12.6335, -7.9925],
        [12.6585, -7.9905],
    ],
    destinations: [[12.65, -7.98]],
    mode: TransportMode::Motorcycle,
)->data;
$first = collect($matrix->durations)->map(fn ($row) => $row[0] ?? INF)->sort()->keys()->first(); // the fastest`,
  },
  optimize: {
    kotlin: `val tour = oam.optimize(
    waypoints = listOf(
        GeoPoint(12.6392, -8.0028),
        GeoPoint(12.65, -7.98),
        GeoPoint(12.6335, -7.9925),
        GeoPoint(12.6585, -7.9905),
    ),
    mode = TransportMode.MOTORCYCLE,
    roundtrip = true,
).data`,
    swift: `let tour = try await oam.optimize(
  waypoints: [
    LatLng(12.6392, -8.0028),
    LatLng(12.65, -7.98),
    LatLng(12.6335, -7.9925),
    LatLng(12.6585, -7.9905),
  ],
  mode: .motorcycle,
  roundtrip: true
).data`,
    php: `$tour = Oam::optimize(
    waypoints: [
        [12.6392, -8.0028],
        [12.65, -7.98],
        [12.6335, -7.9925],
        [12.6585, -7.9905],
    ],
    mode: TransportMode::Motorcycle,
    roundtrip: true,
)->data;`,
  },
  fleet: {
    kotlin: `val day = oam.optimizeFleet(
    vehicles = listOf(
        FleetVehicle("moussa", start = GeoPoint(12.6392, -8.0028), capacity = 10.0),
        FleetVehicle("awa", start = GeoPoint(12.6585, -7.9905), capacity = 10.0),
    ),
    stops = listOf(
        FleetStop("customer-1", at = GeoPoint(12.65, -7.98), demand = 4.0),
        FleetStop("customer-2", at = GeoPoint(12.6335, -7.9925), demand = 3.0),
        FleetStop(
            "customer-3",
            at = GeoPoint(12.6552, -7.9602),
            demand = 5.0,
            notBefore = Instant.parse("2026-12-21T09:30:00Z"),
        ),
    ),
    mode = TransportMode.MOTORCYCLE,
    departureTime = Instant.parse("2026-12-21T09:00:00Z"),
    geometry = false,
).data`,
    swift: `let date = ISO8601DateFormatter()

let day = try await oam.optimizeFleet(
  vehicles: [
    FleetVehicle(id: "moussa", start: LatLng(12.6392, -8.0028), capacity: 10),
    FleetVehicle(id: "awa", start: LatLng(12.6585, -7.9905), capacity: 10),
  ],
  stops: [
    FleetStop(id: "customer-1", at: LatLng(12.65, -7.98), demand: 4),
    FleetStop(id: "customer-2", at: LatLng(12.6335, -7.9925), demand: 3),
    FleetStop(
      id: "customer-3", at: LatLng(12.6552, -7.9602), demand: 5,
      notBefore: date.date(from: "2026-12-21T09:30:00Z")),
  ],
  mode: .motorcycle,
  departureTime: date.date(from: "2026-12-21T09:00:00Z"),
  geometry: false
).data`,
    php: `$day = Oam::optimizeFleet(
    vehicles: [
        ['id' => 'moussa', 'start' => [12.6392, -8.0028], 'capacity' => 10],
        ['id' => 'awa', 'start' => [12.6585, -7.9905], 'capacity' => 10],
    ],
    stops: [
        ['id' => 'customer-1', 'at' => [12.65, -7.98], 'demand' => 4],
        ['id' => 'customer-2', 'at' => [12.6335, -7.9925], 'demand' => 3],
        ['id' => 'customer-3', 'at' => [12.6552, -7.9602], 'demand' => 5, 'notBefore' => '2026-12-21T09:30:00Z'],
    ],
    mode: TransportMode::Motorcycle,
    departureTime: '2026-12-21T09:00:00Z',
    geometry: false,
)->data;`,
  },
  isochrone: {
    kotlin: `val zones = oam.isochrone(
    center = GeoPoint(12.6392, -8.0028),
    contours = listOf(5, 10),
    mode = TransportMode.MOTORCYCLE,
).data`,
    swift: `let zones = try await oam.isochrone(
  center: LatLng(12.6392, -8.0028),
  contours: [5, 10],
  mode: .motorcycle
).data`,
    php: `$zones = Oam::isochrone(
    center: [12.6392, -8.0028],
    contours: [5, 10],
    mode: TransportMode::Motorcycle,
)->data;`,
  },
  'map-matching': {
    kotlin: `val track = oam.mapMatching(
    path = listOf(
        TrackPoint(GeoPoint(12.6392, -8.0028)),
        TrackPoint(GeoPoint(12.6399, -8.0012)),
        TrackPoint(GeoPoint(12.6407, -7.9996)),
    ),
    mode = TransportMode.DRIVING,
).data`,
    swift: `let track = try await oam.mapMatching(
  path: [
    TrackPoint(LatLng(12.6392, -8.0028)),
    TrackPoint(LatLng(12.6399, -8.0012)),
    TrackPoint(LatLng(12.6407, -7.9996)),
  ],
  mode: .driving
).data`,
    php: `$track = Oam::mapMatching(
    path: [
        [12.6392, -8.0028],
        [12.6399, -8.0012],
        [12.6407, -7.9996],
    ],
    mode: TransportMode::Driving,
)->data;`,
  },
  nearest: {
    kotlin: 'val roads = oam.nearest(GeoPoint(12.6392, -8.0028), number = 2).data.points',
    swift: 'let roads = try await oam.nearest(LatLng(12.6392, -8.0028), number: 2).data.points',
    php: '$roads = Oam::nearest([12.6392, -8.0028], number: 2)->data->points;',
  },

  // ── Places ──────────────────────────────────────────────────────────────
  places: {
    kotlin: `val found = oam.places(
    category = "pharmacie",
    near = GeoPoint(12.6392, -8.0028),
    radiusMeters = 2000,
    limit = 2,
)
val next = found.meta.nextCursor`,
    swift: `let found = try await oam.places(
  category: "pharmacie",
  near: LatLng(12.6392, -8.0028),
  radiusMeters: 2000,
  limit: 2
)
let next = found.meta.nextCursor`,
    php: `$found = Oam::places(
    category: 'pharmacie',
    near: [12.6392, -8.0028],
    radiusMeters: 2000,
    limit: 2,
);
$next = $found->meta->nextCursor;`,
  },
  search: {
    kotlin: `val found = oam.search(
    "pharmacie hamdallaye",
    near = GeoPoint(12.6392, -8.0028),
    limit = 1,
).data`,
    swift: `let found = try await oam.search(
  q: "pharmacie hamdallaye",
  near: LatLng(12.6392, -8.0028),
  limit: 1
).data`,
    php: `$found = Oam::search(
    'pharmacie hamdallaye',
    near: [12.6392, -8.0028],
    limit: 1,
)->data;`,
  },
  autocomplete: {
    native: `// The ready-made field does all this for you.
<OamSearchField
  client={oam}
  near={[12.6392, -8.0028]}
  onSelect={(choice) => console.log(choice.point)}
/>`,
    kotlin: `// The ready-made field does all this for you.
OamSearchField(
    client = oam,
    near = GeoPoint(12.6392, -8.0028),
    onSelected = { println(it.point) },
)`,
    swift: `// The ready-made field does all this for you.
OamSearchField(client: oam, near: LatLng(12.6392, -8.0028)) { choice in
  print(choice.position)
}`,
    php: "$found = Oam::autocomplete('badala', at: [12.6392, -8.0028], limit: 2)->data;",
  },
  place: {
    kotlin: 'val place = oam.place(id).data',
    swift: 'let place = try await oam.place(id).data',
    php: '$place = Oam::place($id)->data;',
  },
  categories: {
    kotlin: 'val categories = oam.categories().data',
    swift: 'let categories = try await oam.categories().data',
    php: '$categories = Oam::categories()->data;',
  },
  'along-route': {
    kotlin: `val trip = oam.directions(GeoPoint(12.6392, -8.0028), GeoPoint(12.65, -7.98))
val stations = oam.placesAlongRoute(
    route = trip.data.routes.first().points,
    bufferMeters = 400,
    category = "station-service",
).data`,
    swift: `let trip = try await oam.directions(from: LatLng(12.6392, -8.0028), to: LatLng(12.65, -7.98))
let stations = try await oam.placesAlongRoute(
  route: trip.data.routes[0].geometry,
  bufferMeters: 400,
  category: "station-service"
).data`,
    php: `$trip = Oam::directions([12.6392, -8.0028], [12.65, -7.98]);
$stations = Oam::placesAlongRoute(
    route: $trip->data->routes[0],
    bufferMeters: 400,
    category: 'station-service',
)->data;`,
  },
  aggregate: {
    kotlin: `val count = oam.aggregatePlaces(
    center = GeoPoint(12.6392, -8.0028),
    radiusMeters = 1500,
).data`,
    swift: `let count = try await oam.aggregatePlaces(
  center: LatLng(12.6392, -8.0028),
  radiusMeters: 1500
).data`,
    php: `$count = Oam::aggregatePlaces(
    center: [12.6392, -8.0028],
    radiusMeters: 1500,
)->data;`,
  },
  geocode: {
    kotlin: 'val found = oam.geocode("Badalabougou", country = "ml", limit = 1).data',
    swift: 'let found = try await oam.geocode(q: "Badalabougou", country: "ml", limit: 1).data',
    php: "$found = Oam::geocode('Badalabougou', country: 'ml', limit: 1)->data;",
  },
  reverse: {
    kotlin: `val here = oam.reverse(
    GeoPoint(12.6392, -8.0028),
    lang = "en",
).data.humanAddress`,
    swift: `let here = try await oam.reverse(
  LatLng(12.6392, -8.0028),
  lang: "en"
).data.humanAddress`,
    php: "$here = Oam::reverse([12.6392, -8.0028], lang: 'en')->data->humanAddress;",
  },
  'geocode-batch': {
    kotlin: `val rows = oam.geocodeBatch(
    listOf(
        GeocodeQuery("Kayes", country = "ml", limit = 1),
        GeocodeQuery("Sikasso", country = "ml", limit = 1),
    ),
).data`,
    swift: `let rows = try await oam.geocodeBatch([
  GeocodeQuery(q: "Kayes", country: "ml", limit: 1),
  GeocodeQuery(q: "Sikasso", country: "ml", limit: 1),
]).data`,
    php: `$rows = Oam::geocodeBatch([
    ['q' => 'Kayes', 'country' => 'ml', 'limit' => 1],
    ['q' => 'Sikasso', 'country' => 'ml', 'limit' => 1],
])->data;`,
  },
  'reverse-batch': {
    kotlin: 'val rows = oam.reverseBatch(listOf(GeoPoint(12.6392, -8.0028))).data',
    swift: 'let rows = try await oam.reverseBatch([LatLng(12.6392, -8.0028)]).data',
    php: '$rows = Oam::reverseBatch([[12.6392, -8.0028]])->data;',
  },
  'plus-codes': {
    kotlin: `val town = GeoPoint(12.65, -8.0)
val code = oam.encodePlusCode(GeoPoint(12.6392, -8.0028), near = town).data
val back = oam.decodePlusCode(code.shortCode ?: code.code, near = town).data`,
    swift: `let town = LatLng(12.65, -8)
let code = try await oam.encodePlusCode(LatLng(12.6392, -8.0028), near: town).data
let back = try await oam.decodePlusCode(code.shortCode ?? code.code, near: town).data`,
    php: `$town = [12.65, -8.0];
$code = Oam::encodePlusCode([12.6392, -8.0028], near: $town)->data;
$back = Oam::decodePlusCode($code->shortCode ?? $code->code, near: $town)->data;`,
  },
  validate: {
    kotlin: `val checked = oam.validateAddress(
    "Rue 14, Badalabugu, Bamako",
    country = "ml",
).data
if (checked.verdict == "TO_CONFIRM") {
    println("Did you mean \${checked.suggestedAddress}?")
}`,
    swift: `let checked = try await oam.validateAddress(
  address: "Rue 14, Badalabugu, Bamako",
  country: "ml"
).data
if checked.verdict == .toConfirm, let suggestedAddress = checked.suggestedAddress {
  print("Did you mean \\(suggestedAddress)?")
}`,
    php: `$checked = Oam::validateAddress(
    'Rue 14, Badalabugu, Bamako',
    country: 'ml',
)->data;
if ($checked->verdict === 'TO_CONFIRM') {
    echo "Did you mean {$checked->suggestedAddress}?";
}`,
  },

  // ── Regions ─────────────────────────────────────────────────────────────
  countries: {
    kotlin: 'val countries = oam.countries().data',
    swift: 'let countries = try await oam.countries().data',
    php: '$countries = Oam::countries()->data;',
  },
  country: {
    kotlin: 'val mali = oam.country("ml").data',
    swift: 'let mali = try await oam.country("ml").data',
    php: "$mali = Oam::country('ml')->data;",
  },
  areas: {
    kotlin: 'val regions = oam.areas("ml", level = 1, limit = 2).data',
    swift: 'let regions = try await oam.areas("ml", level: 1, limit: 2).data',
    php: "$regions = Oam::areas('ml', level: 1, limit: 2)->data;",
  },
  area: {
    kotlin: 'val area = oam.area(id).data',
    swift: 'let area = try await oam.area(id).data',
    php: '$area = Oam::area($id)->data;',
  },
  localities: {
    kotlin: 'val cities = oam.localities(country = "ml", kind = "CITY", limit = 2).data',
    swift: 'let cities = try await oam.localities(country: "ml", kind: "CITY", limit: 2).data',
    php: "$cities = Oam::localities(country: 'ml', kind: 'CITY', limit: 2)->data;",
  },
  geofence: {
    kotlin: `val found = oam.geofence(
    points = listOf(
        GeofencePoint(GeoPoint(12.6392, -8.0028), id = "customer-1"),
        GeofencePoint(GeoPoint(12.65, -7.98), id = "customer-2"),
    ),
    zones = listOf(
        GeofenceZone.Circle("depot", center = GeoPoint(12.6392, -8.0028), radiusMeters = 500),
    ),
).data`,
    swift: `let found = try await oam.geofence(
  points: [
    GeofencePoint(LatLng(12.6392, -8.0028), id: "customer-1"),
    GeofencePoint(LatLng(12.65, -7.98), id: "customer-2"),
  ],
  zones: [.circle(id: "depot", center: LatLng(12.6392, -8.0028), radiusMeters: 500)]
).data`,
    php: `$found = Oam::geofence(
    points: [
        ['id' => 'customer-1', 'latitude' => 12.6392, 'longitude' => -8.0028],
        ['id' => 'customer-2', 'latitude' => 12.65, 'longitude' => -7.98],
    ],
    zones: [['id' => 'depot', 'center' => [12.6392, -8.0028], 'radiusMeters' => 500]],
)->data;`,
  },
  timezone: {
    kotlin: `val zone = oam.timeZone(
    GeoPoint(12.6392, -8.0028),
    time = Instant.parse("2026-12-21T09:00:00Z"),
    lang = "en",
).data`,
    swift: `let zone = try await oam.timeZone(
  LatLng(12.6392, -8.0028),
  time: ISO8601DateFormatter().date(from: "2026-12-21T09:00:00Z"),
  lang: "en"
).data`,
    php: `$zone = Oam::timeZone(
    [12.6392, -8.0028],
    time: '2026-12-21T09:00:00Z',
    lang: 'en',
)->data;`,
  },
};
