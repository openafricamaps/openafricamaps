import {
  NavigationError,
  NavigationSession,
  type NavigationAnnouncement,
  type NavigationEventMap,
  type NavigationSessionOptions,
  type Route,
  type RouteManeuver,
} from '../../packages/sdk/src';

/**
 * Traces GPS simulées dans Bamako, à horloge injectée : aucun minuteur réel,
 * aucun réseau. Deux itinéraires sont des réponses enregistrées de
 * `GET /v1/routes/navigation` ; les autres sont des tracés géométriques qui isolent un
 * piège précis (boucle, aller-retour, arrêt intermédiaire).
 */

type Point = [lat: number, lng: number];

const START: Point = [12.6392, -8.0028];
const DESTINATION: Point = [12.65, -7.98];

/** Enregistré : Avenue Mamadou Konaté vers Rue Achkhabad, en moto. */
const PLANNED = recorded(
  3326,
  329,
  [
    [-8.002662, 12.639193],
    [-8.002668, 12.639078],
    [-8.002534, 12.639204],
    [-8.002569, 12.63935],
    [-8.00262, 12.639564],
    [-8.002597, 12.640452],
    [-8.002581, 12.64125],
    [-8.00256, 12.641513],
    [-8.002538, 12.642054],
    [-8.002514, 12.642648],
    [-8.002512, 12.642792],
    [-8.002511, 12.642851],
    [-8.002508, 12.643005],
    [-8.001955, 12.643308],
    [-8.001213, 12.643717],
    [-8.000607, 12.64405],
    [-8.000475, 12.644131],
    [-8.000348, 12.644208],
    [-8.000312, 12.64423],
    [-8.00012, 12.644345],
    [-7.999962, 12.644542],
    [-7.999759, 12.645059],
    [-7.999599, 12.645465],
    [-7.999549, 12.645593],
    [-7.998485, 12.645687],
    [-7.998105, 12.645697],
    [-7.997756, 12.645722],
    [-7.997339, 12.645752],
    [-7.996249, 12.645838],
    [-7.994989, 12.645938],
    [-7.994796, 12.645953],
    [-7.994757, 12.645958],
    [-7.994499, 12.645981],
    [-7.994416, 12.645989],
    [-7.994224, 12.646006],
    [-7.99394, 12.646031],
    [-7.993723, 12.646051],
    [-7.993207, 12.646099],
    [-7.992522, 12.646163],
    [-7.992235, 12.646189],
    [-7.99183, 12.646226],
    [-7.991539, 12.646253],
    [-7.990828, 12.646319],
    [-7.990144, 12.64642],
    [-7.989524, 12.646512],
    [-7.988834, 12.646614],
    [-7.988183, 12.64671],
    [-7.987478, 12.646815],
    [-7.986817, 12.646912],
    [-7.986143, 12.647012],
    [-7.98549, 12.647109],
    [-7.98478, 12.647214],
    [-7.984079, 12.647317],
    [-7.983403, 12.647417],
    [-7.98278, 12.647508],
    [-7.98275, 12.647513],
    [-7.982681, 12.647525],
    [-7.982532, 12.647546],
    [-7.981848, 12.647647],
    [-7.981155, 12.64775],
    [-7.980489, 12.647853],
    [-7.980663, 12.648931],
    [-7.980834, 12.650025],
    [-7.980174, 12.650117],
    [-7.98002, 12.650138],
  ],
  [
    ['depart', undefined, 0, 0, 12.639193, -8.002662, 'Démarrage'],
    ['turn', 'sharp left', 13, 10, 12.639078, -8.002668, 'tu tournes à gauche'],
    ['turn', 'right', 422, 40, 12.643005, -8.002508, 'tu tournes à droite'],
    ['turn', 'slight left', 299, 31, 12.644345, -8.00012, 'tu serres à gauche'],
    ['turn', 'right', 152, 18, 12.645593, -7.999549, 'tu tournes à droite'],
    [
      'turn',
      'straight',
      522,
      47,
      12.645958,
      -7.994757,
      'tu continues tout droit',
    ],
    ['turn', 'left', 1565, 144, 12.647853, -7.980489, 'tu tournes à gauche'],
    ['turn', 'right', 243, 26, 12.650025, -7.980834, 'tu tournes à droite'],
    [
      'arrive',
      'right',
      89,
      12,
      12.650138,
      -7.98002,
      'Tu arrives à destination',
    ],
  ],
);

/** Enregistré : même destination, depuis 160 m après le virage manqué. */
const REROUTED = recorded(
  2911,
  289,
  [
    [-8.002445, 12.644824],
    [-8.002637, 12.644907],
    [-8.002657, 12.644935],
    [-8.002665, 12.64497],
    [-8.002659, 12.645006],
    [-8.002597, 12.645166],
    [-8.002102, 12.644995],
    [-8.00185, 12.645674],
    [-8.001661, 12.646185],
    [-8.001534, 12.646143],
    [-8.001091, 12.646005],
    [-8.000931, 12.645947],
    [-8.000844, 12.645917],
    [-8.000254, 12.645703],
    [-8.000177, 12.645676],
    [-7.999806, 12.645578],
    [-7.999725, 12.645575],
    [-7.999549, 12.645593],
    [-7.998485, 12.645687],
    [-7.998105, 12.645697],
    [-7.997756, 12.645722],
    [-7.997339, 12.645752],
    [-7.996249, 12.645838],
    [-7.994989, 12.645938],
    [-7.994796, 12.645953],
    [-7.994757, 12.645958],
    [-7.994499, 12.645981],
    [-7.994416, 12.645989],
    [-7.994224, 12.646006],
    [-7.99394, 12.646031],
    [-7.993723, 12.646051],
    [-7.993207, 12.646099],
    [-7.992522, 12.646163],
    [-7.992235, 12.646189],
    [-7.99183, 12.646226],
    [-7.991539, 12.646253],
    [-7.990828, 12.646319],
    [-7.990144, 12.64642],
    [-7.989524, 12.646512],
    [-7.988834, 12.646614],
    [-7.988183, 12.64671],
    [-7.987478, 12.646815],
    [-7.986817, 12.646912],
    [-7.986143, 12.647012],
    [-7.98549, 12.647109],
    [-7.98478, 12.647214],
    [-7.984079, 12.647317],
    [-7.983403, 12.647417],
    [-7.98278, 12.647508],
    [-7.98275, 12.647513],
    [-7.982681, 12.647525],
    [-7.982532, 12.647546],
    [-7.981848, 12.647647],
    [-7.981155, 12.64775],
    [-7.980489, 12.647853],
    [-7.980663, 12.648931],
    [-7.980834, 12.650025],
    [-7.980174, 12.650117],
    [-7.98002, 12.650138],
  ],
  [
    ['depart', undefined, 0, 0, 12.644824, -8.002445, 'Démarrage'],
    ['turn', 'right', 54, 12, 12.645166, -8.002597, 'tu tournes à droite'],
    ['turn', 'left', 57, 10, 12.644995, -8.002102, 'tu tournes à gauche'],
    ['turn', 'right', 140, 16, 12.646186, -8.00166, 'tu tournes à droite'],
    [
      'turn',
      'straight',
      241,
      25,
      12.645593,
      -7.999549,
      'tu continues tout droit',
    ],
    [
      'turn',
      'straight',
      522,
      47,
      12.645958,
      -7.994757,
      'tu continues tout droit',
    ],
    ['turn', 'left', 1565, 144, 12.647853, -7.980489, 'tu tournes à gauche'],
    ['turn', 'right', 243, 26, 12.650025, -7.980834, 'tu tournes à droite'],
    [
      'arrive',
      'right',
      89,
      12,
      12.650138,
      -7.98002,
      'Tu arrives à destination',
    ],
  ],
);

type ManeuverRow = [
  type: RouteManeuver['type'],
  modifier: RouteManeuver['modifier'],
  distanceMeters: number,
  durationSeconds: number,
  latitude: number,
  longitude: number,
  voice: string,
];

function recorded(
  distanceMeters: number,
  durationSeconds: number,
  coordinates: number[][],
  rows: ManeuverRow[],
): Route {
  return {
    distanceMeters,
    durationSeconds,
    geometry: {
      type: 'LineString',
      coordinates: coordinates as [number, number][],
    },
    legs: [
      {
        distanceMeters,
        durationSeconds,
        maneuvers: rows.map(
          ([type, modifier, meters, seconds, latitude, longitude, voice]) => ({
            type,
            modifier,
            streetName: null,
            distanceMeters: meters,
            durationSeconds: seconds,
            location: { latitude, longitude },
            importance: 'normal',
            instruction: `Dans ${meters} mètres, ${voice}`,
            voiceInstruction: voice,
          }),
        ),
      },
    ],
  };
}

// ── Tracés synthétiques, en mètres autour d'un point de Bamako ──────────────

const LAT0 = 12.64;
const LNG0 = -8;
const METERS = 111_195;

/** Mètres vers l'est et le nord depuis l'origine. */
function at(east: number, north: number): Point {
  const cos = Math.cos((LAT0 * Math.PI) / 180);
  return [LAT0 + north / METERS, LNG0 + east / (METERS * cos)];
}

function metersBetween(a: Point, b: Point): number {
  const cos = Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * METERS, (a[1] - b[1]) * METERS * cos);
}

/** Itinéraire à 10 m/s, une manœuvre par sommet listé dans `turns`. */
function route(vertices: Array<[number, number]>, turns: number[] = []): Route {
  const points = vertices.map(([x, y]) => at(x, y));
  const length = (from: number, to: number) =>
    points
      .slice(from + 1, to + 1)
      .reduce((sum, p, i) => sum + metersBetween(points[from + i], p), 0);
  const last = points.length - 1;
  const stops = [0, ...turns, last];
  const rows = stops.map((vertex, i): ManeuverRow => {
    const meters = i === 0 ? 0 : length(stops[i - 1], vertex);
    const type = i === 0 ? 'depart' : vertex === last ? 'arrive' : 'turn';
    return [
      type,
      type === 'turn' ? 'right' : undefined,
      Math.round(meters),
      Math.round(meters / 10),
      ...points[vertex],
      type === 'turn' ? `virage ${vertex}` : type,
    ];
  });
  return recorded(
    Math.round(length(0, last)),
    Math.round(length(0, last) / 10),
    points.map(([lat, lng]) => [lng, lat]),
    rows,
  );
}

// ── Banc de simulation ──────────────────────────────────────────────────────

interface Pending {
  from: Point;
  to: Point;
  resolve: (route: Route) => Promise<void>;
  reject: (error: Error) => Promise<void>;
}

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

/** Point à `meters` du début d'une ligne. */
function along(line: Point[], meters: number): Point {
  let left = meters;
  for (let i = 0; i < line.length - 1; i += 1) {
    const length = metersBetween(line[i], line[i + 1]);
    if (left <= length) {
      const t = length > 0 ? left / length : 0;
      return [
        line[i][0] + t * (line[i + 1][0] - line[i][0]),
        line[i][1] + t * (line[i + 1][1] - line[i][1]),
      ];
    }
    left -= length;
  }
  return line[line.length - 1];
}

function lineOf(source: Route): Point[] {
  return source.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
}

class Rig {
  clock = 1_750_000_000_000;
  readonly requests: Pending[] = [];
  readonly announcements: NavigationAnnouncement[] = [];
  readonly events: string[] = [];
  readonly errors: NavigationError[] = [];
  readonly session: NavigationSession;
  position: Point = START;

  constructor(options: Partial<NavigationSessionOptions> = {}) {
    this.session = new NavigationSession(
      {
        navigation: ({ from, to }) =>
          new Promise((resolve, reject) => {
            const point = (p: unknown): Point => {
              const { latitude, longitude } = p as {
                latitude: number;
                longitude: number;
              };
              return [latitude, longitude];
            };
            this.requests.push({
              from: point(from),
              to: point(to),
              resolve: (found) => {
                resolve({
                  data: { engine: 'osrm', routes: [found] },
                  meta: {},
                  attribution: [],
                });
                return settle();
              },
              reject: (error) => {
                reject(error);
                return settle();
              },
            });
          }),
      },
      { destination: DESTINATION, now: () => this.clock, ...options },
    );
    const track = (name: keyof NavigationEventMap) =>
      this.session.on(name, () => this.events.push(name));
    (['offroute', 'rerouting', 'rerouted'] as const).forEach(track);
    (['waypoint', 'arrival'] as const).forEach(track);
    this.session.on('announcement', (a) => this.announcements.push(a));
    this.session.on('error', (e) => this.errors.push(e));
  }

  async start(routes: Route[], from: Point = lineOf(routes[0])[0]) {
    this.position = from;
    await this.session.start(from, { routes });
  }

  /** Un point GPS, `seconds` après le précédent. */
  fix(
    position: Point,
    seconds = 1,
    heading: number | null = null,
    speed: number | null = null,
  ) {
    this.clock += seconds * 1000;
    this.position = position;
    return this.session.updatePosition(...position, heading, speed);
  }

  /** Roule le long d'une ligne ; s'arrête si `until` devient vrai. */
  async drive(
    line: Point[],
    opts: {
      speed?: number;
      every?: number;
      from?: number;
      to?: number;
      until?: () => boolean;
      withHeading?: boolean;
      onFix?: (meters: number) => void;
    } = {},
  ) {
    const speed = opts.speed ?? 10;
    const every = opts.every ?? 1;
    const total = line
      .slice(1)
      .reduce((sum, p, i) => sum + metersBetween(line[i], p), 0);
    const end = Math.min(opts.to ?? total, total);
    let meters = opts.from ?? 0;
    while (meters < end) {
      meters = Math.min(end, meters + speed * every);
      const position = along(line, meters);
      const back = along(line, Math.max(0, meters - 1));
      const cos = Math.cos((LAT0 * Math.PI) / 180);
      const heading =
        (Math.atan2((position[1] - back[1]) * cos, position[0] - back[0]) *
          180) /
        Math.PI;
      this.fix(
        position,
        every,
        opts.withHeading ? (heading + 360) % 360 : null,
        opts.withHeading ? speed : null,
      );
      await settle();
      opts.onFix?.(meters);
      if (opts.until?.()) return;
    }
  }

  said(stage?: string) {
    return this.announcements
      .filter((a) => !stage || a.stage === stage)
      .map((a) => a.maneuver.voiceInstruction);
  }
}

const offline = new TypeError('fetch failed');
/** 1 km vers l'est, tout droit. */
const STRAIGHT: Array<[number, number]> = [
  [0, 0],
  [1000, 0],
];

describe('NavigationSession — trajet nominal', () => {
  it('suit un itinéraire réel de bout en bout, chaque annonce une seule fois', async () => {
    const rig = new Rig();
    const starting = rig.session.start(START);
    expect(rig.session.state.status).toBe('starting');
    expect(rig.requests).toHaveLength(1);
    await rig.requests[0].resolve(PLANNED);
    const initial = await starting;

    expect(initial.status).toBe('navigating');
    // Géométrie mesurée et distance de l'API concordent à moins de 1 %.
    expect(
      Math.abs(initial.remainingDistanceMeters - PLANNED.distanceMeters),
    ).toBeLessThan(33);
    expect(initial.remainingDurationSeconds).toBeCloseTo(329, 0);
    expect(initial.etaMs).toBeCloseTo(rig.clock + 329_000, -3);

    const next: Array<RouteManeuver | null> = [];
    rig.session.on('maneuver', (e) => next.push(e.maneuver));
    const remaining: number[] = [];
    await rig.drive(lineOf(PLANNED), {
      withHeading: true,
      onFix: () => remaining.push(rig.session.state.remainingDistanceMeters),
    });

    expect(rig.events).toEqual(['arrival']);
    expect(rig.requests).toHaveLength(1);
    expect(rig.session.state).toMatchObject({
      status: 'arrived',
      remainingDistanceMeters: 0,
      remainingDurationSeconds: 0,
      nextManeuver: null,
      nextStop: null,
    });
    for (let i = 1; i < remaining.length; i += 1) {
      expect(remaining[i]).toBeLessThanOrEqual(remaining[i - 1] + 0.01);
    }

    // Toutes les manœuvres sont dites, dans l'ordre, sans doublon.
    const maneuvers = PLANNED.legs[0].maneuvers;
    const now = rig.announcements.filter((a) => a.stage === 'now');
    // Le départ est tu : un virage serré suit à 13 m, lui seul compte.
    expect(now.map((a) => a.maneuver)).toEqual(maneuvers.slice(1));
    const keys = rig.announcements.map(
      (a) => `${maneuvers.indexOf(a.maneuver)}/${a.stage}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(next.filter(Boolean)).toEqual(maneuvers.slice(2));

    const left = rig.announcements.filter(
      (a) => a.maneuver === maneuvers[6] && a.stage !== 'now',
    );
    expect(left.map((a) => a.stage)).toEqual(['far', 'near']);
    expect(left[0].distanceMeters).toBeGreaterThan(185);
    expect(left[0].distanceMeters).toBeLessThanOrEqual(200);
    expect(left[1].distanceMeters).toBeGreaterThan(35);
    expect(left[1].distanceMeters).toBeLessThanOrEqual(50);
    expect(left[0].text).toBe('tu tournes à gauche');
  });

  it("ne dit pas « tu arrives » avant l'arrivée", async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    await rig.drive(lineOf(route(STRAIGHT)));
    const arrivals = rig.announcements.filter(
      (a) => a.maneuver.type === 'arrive',
    );
    expect(arrivals.map((a) => [a.stage, a.text])).toEqual([
      ['far', null],
      ['near', null],
      ['now', 'arrive'],
    ]);
  });

  it("allonge l'ETA quand le véhicule roule moins vite que prévu", async () => {
    const plan = route([
      [0, 0],
      [6000, 0],
    ]);
    const slow = new Rig();
    await slow.start([plan]);
    await slow.drive(lineOf(plan), { speed: 5, to: 3000 });
    const expected = new Rig();
    await expected.start([plan]);
    await expected.drive(lineOf(plan), { speed: 10, to: 3000 });
    expect(expected.session.state.remainingDurationSeconds).toBeCloseTo(
      300,
      -1,
    );
    expect(slow.session.state.remainingDurationSeconds).toBeGreaterThan(450);
    expect(slow.session.state.remainingDurationSeconds).toBeLessThanOrEqual(
      600,
    );
  });

  it('saute les annonces périmées quand les points GPS sont espacés', async () => {
    const plan = route(
      [
        [0, 0],
        [500, 0],
        [500, -500],
      ],
      [1],
    );
    const rig = new Rig();
    await rig.start([plan]);
    rig.announcements.length = 0;
    rig.fix(at(250, 0), 25);
    rig.fix(at(460, 0), 21); // 40 m avant : 200 m n'a plus de sens
    rig.fix(at(500, -20), 6); // 20 m après : encore utile
    expect(rig.announcements.map((a) => a.stage)).toEqual(['near', 'now']);

    const late = new Rig();
    await late.start([plan]);
    late.announcements.length = 0;
    late.fix(at(250, 0), 25);
    late.fix(at(500, -120), 37); // 120 m après : trop tard pour le dire
    expect(late.announcements).toEqual([]);
    expect(late.session.state.nextManeuver?.type).toBe('arrive');
  });
});

describe('NavigationSession — déviation et recalcul', () => {
  /** Tout droit sur l'avenue au lieu de tourner à droite. */
  const missedTurn: Point[] = [
    [12.643005, -8.002508],
    [12.6447, -8.0024],
    [12.6462, -8.0023],
  ];

  async function deviate(rig: Rig) {
    await rig.start([PLANNED]);
    await rig.drive(lineOf(PLANNED), { to: 440, withHeading: true });
    expect(rig.session.state.isOffRoute).toBe(false);
    await rig.drive(missedTurn, {
      withHeading: true,
      until: () => rig.requests.length > 0,
    });
  }

  it('détecte la sortie, recalcule une fois, puis reprend le guidage', async () => {
    const rig = new Rig({ mode: 'motorcycle' });
    await deviate(rig);
    expect(rig.events).toEqual(['offroute', 'rerouting']);
    expect(rig.session.state).toMatchObject({
      isOffRoute: true,
      isRerouting: true,
    });
    const [request] = rig.requests;
    expect(request.from).toEqual(rig.position);
    expect(request.to).toEqual(DESTINATION);
    expect(metersBetween(request.from, missedTurn[0])).toBeGreaterThan(45);

    rig.announcements.length = 0;
    await request.resolve(REROUTED);
    expect(rig.session.route).toBe(REROUTED);
    expect(rig.session.state).toMatchObject({
      isOffRoute: false,
      isRerouting: false,
    });
    expect(rig.said()).not.toContain('Démarrage');

    await rig.drive(lineOf(REROUTED), { withHeading: true });
    expect(rig.events).toEqual([
      'offroute',
      'rerouting',
      'rerouted',
      'arrival',
    ]);
    expect(rig.said('now')).toEqual(
      REROUTED.legs[0].maneuvers.slice(1).map((m) => m.voiceInstruction),
    );
    expect(rig.requests).toHaveLength(1);
    expect(rig.errors).toEqual([]);
  });

  it('ignore un point GPS isolé hors de la route', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    await rig.drive(lineOf(route(STRAIGHT)), { to: 300 });
    const before = rig.session.state.remainingDistanceMeters;
    const noisy = rig.fix(at(310, 90));
    expect(noisy.isOffRoute).toBe(false);
    expect(noisy.remainingDistanceMeters).toBe(before);
    // Un second écart isolé, longtemps après, ne s'ajoute pas au premier.
    rig.fix(at(320, 0));
    await rig.drive(lineOf(route(STRAIGHT)), { from: 320, to: 500 });
    rig.fix(at(510, -90));
    rig.fix(at(520, 0));
    expect(rig.events).toEqual([]);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(480, -1);
  });

  it('respecte la fenêtre et le seuil configurés', async () => {
    const rig = new Rig({
      offRouteWindowMs: 12_000,
      offRouteThresholdMeters: 20,
    });
    await rig.start([route(STRAIGHT)]);
    await rig.drive([at(0, 0), at(100, 0)]);
    await rig.drive([at(100, 30), at(210, 30)]);
    expect(rig.events).toEqual([]);
    await rig.drive([at(210, 30), at(240, 30)]);
    expect(rig.events).toEqual(['offroute', 'rerouting']);
  });

  it("garde l'ancien itinéraire si le recalcul échoue et réessaie après le délai", async () => {
    const rig = new Rig();
    await deviate(rig);
    const sentAt = rig.clock;
    await rig.requests[0].reject(offline);
    expect(rig.errors).toHaveLength(1);
    expect(rig.errors[0]).toMatchObject({
      code: 'REROUTE_FAILED',
      cause: offline,
    });
    expect(rig.session.route).toBe(PLANNED);
    expect(rig.session.state).toMatchObject({
      status: 'navigating',
      isOffRoute: true,
      isRerouting: false,
    });

    await rig.drive([rig.position, [12.6475, -8.0022]], {
      until: () => rig.requests.length > 1,
    });
    expect(rig.clock - sentAt).toBe(10_000);
    expect(rig.events.filter((e) => e === 'offroute')).toHaveLength(1);
    await rig.requests[1].resolve(REROUTED);
    expect(rig.session.route).toBe(REROUTED);
  });

  it('traite une réponse sans itinéraire ou illisible comme un échec', async () => {
    const rig = new Rig();
    await deviate(rig);
    await rig.requests[0].resolve(undefined as unknown as Route);
    await rig.drive([rig.position, [12.6475, -8.0022]], {
      until: () => rig.requests.length > 1,
    });
    await rig.requests[1].resolve(recorded(0, 0, [[-8, 12.6]], []));
    expect(rig.errors.map((e) => [e.code, (e.cause as Error).message])).toEqual(
      [
        ['REROUTE_FAILED', 'The API returned no route.'],
        ['REROUTE_FAILED', 'The route geometry is unusable.'],
      ],
    );
    expect(rig.session.route).toBe(PLANNED);
  });

  it("reprend l'ancien itinéraire hors connexion, et ignore la réponse tardive", async () => {
    const plan = route([
      [0, 0],
      [3000, 0],
    ]);
    const rig = new Rig();
    await rig.start([plan]);
    // Détour par une rue parallèle à 100 m, puis retour 900 m plus loin.
    await rig.drive([at(0, 0), at(300, 0), at(300, 100), at(1200, 100)]);
    expect(rig.session.state.isOffRoute).toBe(true);
    expect(rig.requests.length).toBeGreaterThan(0);
    await rig.drive([at(1200, 100), at(1200, 0), at(1300, 0)]);
    expect(rig.session.state).toMatchObject({
      isOffRoute: false,
      isRerouting: false,
    });
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(1700, -1);
    for (const request of rig.requests) await request.resolve(REROUTED);
    expect(rig.session.route).toBe(plan);
    expect(rig.events).not.toContain('rerouted');
  });

  it('ignore une réponse lente arrivée après une plus récente', async () => {
    const rig = new Rig();
    await rig.start([PLANNED]);
    void rig.session.reroute();
    void rig.session.reroute();
    const newer = route(STRAIGHT);
    await rig.requests[1].resolve(newer);
    await rig.requests[0].resolve(REROUTED);
    expect(rig.session.route).toBe(newer);
    expect(rig.events.filter((e) => e === 'rerouted')).toHaveLength(1);
  });

  it("n'attend pas indéfiniment une réponse perdue, sans doubler les requêtes avant", async () => {
    const rig = new Rig();
    await deviate(rig);
    const sentAt = rig.clock;
    await rig.drive([rig.position, [12.65, -8.002]], {
      until: () => rig.requests.length > 1,
    });
    expect(rig.clock - sentAt).toBe(20_000);
    // La première réponse, encore la plus récente connue, reste utilisable.
    await rig.requests[0].resolve(REROUTED);
    expect(rig.session.route).toBe(REROUTED);
  });

  it('ignore une réponse arrivée après stop()', async () => {
    const rig = new Rig();
    await deviate(rig);
    rig.session.stop();
    rig.events.length = 0;
    await rig.requests[0].resolve(REROUTED);
    expect(rig.session.route).toBe(PLANNED);
    expect(rig.fix([12.64, -8])).toMatchObject({
      status: 'stopped',
      isRerouting: false,
    });
    expect(rig.events).toEqual([]);

    const failing = new Rig();
    await deviate(failing);
    failing.session.stop();
    await failing.requests[0].reject(offline);
    expect(failing.errors).toEqual([]);
  });

  it('ne recalcule pas seul quand autoReroute est désactivé', async () => {
    const rig = new Rig({ autoReroute: false });
    await rig.start([PLANNED]);
    await rig.drive(lineOf(PLANNED), { to: 440 });
    await rig.drive(missedTurn);
    expect(rig.events).toEqual(['offroute']);
    void rig.session.reroute();
    await rig.requests[0].resolve(REROUTED);
    expect(rig.events).toEqual(['offroute', 'rerouting', 'rerouted']);
  });

  it('recalcule quand le véhicule fait demi-tour sur la route elle-même', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    await rig.drive([at(0, 0), at(600, 0)], { withHeading: true });
    await rig.drive([at(600, 0), at(400, 0)], { withHeading: true });
    expect(rig.events).toEqual(['offroute', 'rerouting']);
  });

  it('ne recalcule pas en boucle pour un départ loin de la route', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)], at(0, 90));
    for (let i = 0; i < 60; i += 1) rig.fix(at((i % 3) - 1, 90 + (i % 2)));
    expect(rig.events).toEqual([]);
    // Il sort de la cour plus loin et rejoint la route.
    await rig.drive([at(0, 90), at(200, 90), at(200, 0), at(400, 0)]);
    expect(rig.events).toEqual([]);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(600, -1);
  });

  it('recalcule si un départ hors route part dans une autre direction', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)], at(0, 90));
    await rig.drive([at(0, 90), at(0, 300)]);
    expect(rig.events).toEqual(['offroute', 'rerouting']);
  });
});

describe('NavigationSession — projection sur un tracé ambigu', () => {
  it('ne saute pas au second passage quand la route se croise', async () => {
    // Traverse le carrefour (300, 0), fait une boucle, y revient et tourne.
    const loop = route(
      [
        [0, 0],
        [300, 0],
        [600, 0],
        [600, -300],
        [300, -300],
        [300, 0],
        [300, 400],
      ],
      [2, 3, 4, 5],
    );
    const rig = new Rig();
    await rig.start([loop]);
    const line = lineOf(loop);
    await rig.drive(line, {
      onFix: (meters) => {
        if (rig.session.state.status !== 'navigating') return;
        const covered = 1900 - rig.session.state.remainingDistanceMeters;
        expect(Math.abs(covered - meters)).toBeLessThan(15);
      },
    });
    expect(rig.events).toEqual(['arrival']);
    // Le virage du carrefour est annoncé au second passage, pas au premier.
    expect(rig.said('now')).toEqual([
      'depart',
      'virage 2',
      'virage 3',
      'virage 4',
      'virage 5',
      'arrive',
    ]);
  });

  it.each([true, false])(
    'suit un aller-retour dans la même rue (cap GPS fourni : %s)',
    async (withHeading) => {
      const thereAndBack = route(
        [
          [0, 0],
          [300, 0],
          [0, 0],
          [0, 300],
        ],
        [1, 2],
      );
      const rig = new Rig();
      await rig.start([thereAndBack]);
      await rig.drive(lineOf(thereAndBack), {
        withHeading,
        onFix: (meters) => {
          if (rig.session.state.status !== 'navigating') return;
          const covered = 900 - rig.session.state.remainingDistanceMeters;
          expect(Math.abs(covered - meters)).toBeLessThan(25);
        },
      });
      expect(rig.events).toEqual(['arrival']);
      expect(rig.said('now')).toEqual([
        'depart',
        'virage 1',
        'virage 2',
        'arrive',
      ]);
    },
  );

  it("n'arrive pas en passant près de la destination avec du chemin restant", async () => {
    // La route longe la destination puis fait le tour pour y accéder.
    const around = route([
      [0, 0],
      [600, 0],
      [600, 20],
      [300, 20],
    ]);
    const rig = new Rig({ destination: at(300, 20) });
    await rig.start([around]);
    await rig.drive(lineOf(around), { to: 500, withHeading: true });
    expect(rig.events).toEqual([]);
    await rig.drive(lineOf(around), { from: 500, withHeading: true });
    expect(rig.events).toEqual(['arrival']);
  });
});

describe('NavigationSession — signal GPS dégradé', () => {
  it('écarte les sauts, puis accepte un vrai changement de lieu', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    await rig.drive([at(0, 0), at(200, 0)]);
    const before = rig.session.state;
    const after = rig.fix(at(200, 5000));
    expect(rig.errors.map((e) => e.code)).toEqual(['GPS_JUMP']);
    expect(after.position).toEqual(before.position);
    rig.fix(at(220, 0));
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(780, 0);

    // Trois points cohérents au nouvel endroit : ce n'est plus un saut.
    for (let i = 0; i < 12; i += 1) rig.fix(at(200 + i * 10, 5000));
    expect(rig.errors).toHaveLength(3);
    expect(rig.events).toEqual(['offroute', 'rerouting']);
  });

  it('reste stable à l’arrêt : ni recalcul, ni annonce répétée, ni ETA infinie', async () => {
    const plan = route(
      [
        [0, 0],
        [500, 0],
        [500, -500],
      ],
      [1],
    );
    const rig = new Rig();
    await rig.start([plan]);
    await rig.drive(lineOf(plan), { to: 460, withHeading: true });
    const said = rig.announcements.length;
    const { remainingDurationSeconds } = rig.session.state;
    for (let i = 0; i < 1200; i += 1) {
      // Dispersion d'une dizaine de mètres et cap aléatoire.
      const jitter = at(460 + 8 * Math.sin(i * 2.1), 9 * Math.cos(i * 1.3));
      rig.fix(jitter, 1, (i * 77) % 360, 0);
    }
    expect(rig.events).toEqual([]);
    expect(rig.announcements).toHaveLength(said);
    expect(
      Math.abs(
        rig.session.state.remainingDurationSeconds - remainingDurationSeconds,
      ),
    ).toBeLessThan(3);
    expect(rig.session.state.etaMs).toBeCloseTo(
      rig.clock + rig.session.state.remainingDurationSeconds * 1000,
      0,
    );
  });

  it('ignore les coordonnées invalides sans lever d’exception', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    await rig.drive([at(0, 0), at(100, 0)]);
    const before = rig.session.state.remainingDistanceMeters;
    const bad = [
      [NaN, -8],
      [12.6, Infinity],
      [91, -8],
      [12.6, 181],
      [undefined, null],
    ] as unknown as Point[];
    for (const position of bad) rig.session.updatePosition(...position);
    expect(rig.errors.map((e) => e.code)).toEqual(
      bad.map(() => 'INVALID_POSITION'),
    );
    expect(rig.session.state.remainingDistanceMeters).toBe(before);
    // Cap et vitesse inconnus : -1 sur iOS, null dans les navigateurs.
    rig.fix(at(110, 0), 1, -1, -1);
    rig.fix(at(120, 0), 1, NaN, null);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(880, 0);
    expect(rig.errors).toHaveLength(bad.length);
  });

  it('supporte plusieurs points au même instant et une horloge qui recule', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    rig.fix(at(10, 0), 0);
    rig.fix(at(20, 0), 0);
    rig.fix(at(30, 0), -60);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(970, 0);
    expect(rig.errors).toEqual([]);
  });
});

describe('NavigationSession — étapes intermédiaires', () => {
  const A = at(1000, 0);
  const B = at(1000, 1000);
  const legs = () => [
    route(STRAIGHT),
    route([
      [1000, 0],
      [1000, 1000],
    ]),
  ];
  const trip = () => new Rig({ waypoints: [A], destination: B });

  it('demande un itinéraire par étape et les enchaîne', async () => {
    const rig = trip();
    const starting = rig.session.start(at(0, 0));
    expect(rig.requests.map((r) => [r.from, r.to])).toEqual([
      [at(0, 0), A],
      [A, B],
    ]);
    const [first, second] = legs();
    await rig.requests[1].resolve(second);
    await rig.requests[0].resolve(first);
    const state = await starting;
    expect(state.remainingDistanceMeters).toBeCloseTo(2000, 0);
    expect(state.nextStop).toMatchObject({ index: 0, isDestination: false });

    await rig.drive([at(0, 0), A], { withHeading: true });
    expect(rig.events).toEqual(['waypoint']);
    expect(rig.session.routes).toEqual([second]);
    expect(rig.session.state.nextStop).toMatchObject({
      index: 1,
      isDestination: true,
    });
    await rig.drive([A, B], { withHeading: true });
    expect(rig.events).toEqual(['waypoint', 'arrival']);
  });

  it('ne repasse pas par une étape déjà faite après un recalcul', async () => {
    const rig = trip();
    await rig.start(legs());
    await rig.drive([at(0, 0), A, at(1000, 300), at(1400, 300)], {
      until: () => rig.requests.length > 0,
    });
    expect(rig.events).toEqual(['waypoint', 'offroute', 'rerouting']);
    expect(rig.requests.map((r) => r.to)).toEqual([B]);
  });

  it('recalcule vers la prochaine étape et conserve la suite', async () => {
    const rig = trip();
    const [first, second] = legs();
    await rig.start([first, second]);
    await rig.drive([at(0, 0), at(300, 0), at(300, 200)], {
      until: () => rig.requests.length > 0,
    });
    expect(rig.requests[0].to).toEqual(A);
    const north = (rig.position[0] - LAT0) * METERS;
    const detour = route([
      [300, north],
      [1000, north],
      [1000, 0],
    ]);
    await rig.requests[0].resolve(detour);
    expect(rig.session.routes).toEqual([detour, second]);
  });

  it('reconnaît une étape franchie entre deux points GPS éloignés', async () => {
    const rig = trip();
    await rig.start(legs());
    await rig.drive([at(0, 0), at(900, 0)]);
    rig.fix(at(1000, 150), 25);
    expect(rig.events).toEqual(['waypoint']);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(850, 0);
  });

  it('abandonne une étape sur demande et vise la suivante', async () => {
    const rig = trip();
    await rig.start(legs());
    await rig.drive([at(0, 0), at(400, 0)]);
    expect(rig.session.skipWaypoint().nextStop).toMatchObject({
      isDestination: true,
    });
    await rig.drive([at(400, 0), at(400, 100)]);
    expect(rig.requests.map((r) => r.to)).toEqual([B]);
    expect(rig.events).not.toContain('waypoint');
    // Sur la dernière étape, il n'y a plus rien à abandonner.
    expect(rig.session.skipWaypoint().nextStop?.isDestination).toBe(true);
  });
});

describe('NavigationSession — cycle de vie', () => {
  it('signale un départ impossible et permet de réessayer', async () => {
    const rig = new Rig();
    const failing = rig.session.start(START);
    await rig.requests[0].reject(offline);
    await expect(failing).rejects.toBe(offline);
    expect(rig.session.state.status).toBe('idle');

    const retry = rig.session.start(START);
    await expect(rig.session.start(START)).rejects.toMatchObject({
      code: 'ALREADY_STARTED',
    });
    await rig.requests[1].resolve(PLANNED);
    expect((await retry).status).toBe('navigating');
  });

  it('ignore la réponse initiale après stop(), et prend en compte les points reçus avant', async () => {
    const stopped = new Rig();
    const first = stopped.session.start(START);
    stopped.session.stop();
    await stopped.requests[0].resolve(PLANNED);
    expect((await first).status).toBe('stopped');
    expect(stopped.session.route).toBeNull();

    const rig = new Rig();
    const second = rig.session.start(at(0, 0));
    rig.fix(at(120, 0), 12);
    await rig.requests[0].resolve(route(STRAIGHT));
    expect((await second).remainingDistanceMeters).toBeCloseTo(880, 0);
  });

  it('arrive aussitôt quand le départ est la destination', async () => {
    const here = at(0, 0);
    const rig = new Rig({ destination: here });
    const [lat, lng] = here;
    await rig.start([
      recorded(
        0,
        0,
        [
          [lng, lat],
          [lng, lat],
        ],
        [],
      ),
    ]);
    expect(rig.events).toEqual(['arrival']);
    expect(rig.session.state.remainingDurationSeconds).toBe(0);
  });

  it("reconnaît l'arrivée par une autre rue que celle de l'itinéraire", async () => {
    const rig = new Rig({ destination: at(1000, 90), autoReroute: false });
    await rig.start([route(STRAIGHT)]);
    await rig.drive([at(0, 0), at(500, 0), at(500, 90), at(1000, 90)]);
    expect(rig.events).toEqual(['offroute', 'arrival']);
  });

  it('isole un abonné défaillant et respecte stop() depuis un abonné', async () => {
    const rig = new Rig();
    await rig.start([route(STRAIGHT)]);
    const seen: string[] = [];
    rig.session.on('progress', () => {
      throw new Error('abonné défaillant');
    });
    const off = rig.session.on('progress', () => seen.push('progress'));
    expect(() => rig.fix(at(10, 0))).toThrow('abonné défaillant');
    expect(seen).toEqual(['progress']);
    expect(rig.session.state.remainingDistanceMeters).toBeCloseTo(990, 0);
    off();
    expect(() => rig.fix(at(20, 0))).toThrow();
    expect(seen).toHaveLength(1);

    const stopping = new Rig();
    await stopping.start([route(STRAIGHT)]);
    await stopping.drive([at(0, 0), at(790, 0)]);
    let progress = 0;
    stopping.session.on('announcement', () => stopping.session.stop());
    stopping.session.on('progress', () => (progress += 1));
    stopping.fix(at(805, 0));
    expect(stopping.session.state.status).toBe('stopped');
    expect(progress).toBe(0);
  });

  it('refuse une configuration inutilisable dès la construction', async () => {
    expect(() => new Rig({ destination: 'Badalabougou' })).toThrow(
      NavigationError,
    );
    expect(() => new Rig({ waypoints: [[12.6, 200]] })).toThrow(
      NavigationError,
    );
    const rig = new Rig();
    await expect(
      rig.session.start(START, { routes: [PLANNED, PLANNED] }),
    ).rejects.toMatchObject({ code: 'INVALID_ROUTE' });
    const [leg] = PLANNED.legs;
    await expect(
      rig.session.start(START, {
        routes: [{ ...PLANNED, legs: [leg, leg] }],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ROUTE' });
    expect(rig.session.state.status).toBe('idle');
  });
});
