/**
 * Stands in for the TypeScript session while its own tests run, and writes down
 * what goes in and what comes out. `record-navigation.mjs` uses it.
 */
import { appendFileSync } from 'node:fs';
import * as sdk from '../../sdk/src';

export * from '../../sdk/src';

const OUT = process.env.OAM_DRIVES as string;
const drives: Array<{ name: string; nested: boolean; drive: unknown }> = [];
const round = (value: number | null) =>
  value === null ? null : Math.round(value * 10) / 10;

export class NavigationSession extends sdk.NavigationSession {
  private readonly log: unknown[] = [];
  private readonly clock: () => number;
  private readonly entry: { name: string; nested: boolean; drive: unknown };
  private depth = 0;

  constructor(
    client: sdk.NavigationRouteClient,
    options: sdk.NavigationSessionOptions,
  ) {
    let requests = 0;
    let settled = (_op: unknown) => {};
    super(
      {
        navigation: (params) => {
          const id = requests++;
          return client.navigation(params).then(
            (answer) => {
              settled({ op: 'answer', id, data: answer?.data ?? null });
              return answer;
            },
            (error: unknown) => {
              settled({ op: 'answer', id, failed: true });
              throw error;
            },
          );
        },
      } as sdk.NavigationRouteClient,
      options,
    );
    this.clock = options.now ?? Date.now;
    settled = (op) => this.write(op as object);
    const { now: _, ...rest } = options;
    this.entry = {
      name: expect.getState().currentTestName ?? '',
      nested: false,
      drive: { options: rest, log: this.log },
    };
    drives.push(this.entry);

    const event = (name: string, ...details: unknown[]) =>
      this.log.push({ event: [name, ...details] });
    this.on('announcement', (a) =>
      event('announcement', a.stage, a.maneuver.type, a.distanceMeters, a.text),
    );
    this.on('maneuver', (m) =>
      event('maneuver', m.maneuver?.type ?? null, m.distanceMeters),
    );
    this.on('offroute', () => event('offroute'));
    this.on('rerouting', () => event('rerouting'));
    this.on('rerouted', ({ route }) => event('rerouted', route.distanceMeters));
    this.on('waypoint', ({ index }) => event('waypoint', index));
    this.on('arrival', () => event('arrival'));
    this.on('error', (e) => event('error', e.code));
  }

  private write(op: object) {
    if (this.depth > 0) this.entry.nested = true;
    this.log.push({ ...op, at: this.clock() });
  }

  /** Runs one call, then notes the state it leaves. */
  private call<T>(op: object, run: () => T): T {
    this.write(op);
    this.depth += 1;
    try {
      return run();
    } finally {
      this.depth -= 1;
      const s = super.state;
      this.log.push({
        state: [
          s.status,
          s.isOffRoute,
          s.isRerouting,
          round(s.remainingDistanceMeters),
          round(s.remainingDurationSeconds),
          round(s.distanceToNextManeuverMeters),
          s.nextManeuver?.type ?? null,
          s.nextStop?.index ?? null,
        ],
      });
    }
  }

  override start(
    origin: sdk.CoordinateInput,
    opts?: { routes?: sdk.Route[] },
  ): Promise<sdk.NavigationState> {
    const from = sdk.formatCoordinate(origin).split(',').map(Number);
    const started = this.call({ op: 'start', from, routes: opts?.routes }, () =>
      super.start(origin, opts),
    );
    started.catch(() => this.log.push({ event: ['start failed'] }));
    return started;
  }

  override updatePosition(
    lat: number,
    lng: number,
    heading?: number | null,
    speed?: number | null,
  ) {
    return this.call({ op: 'fix', fix: [lat, lng, heading, speed] }, () =>
      super.updatePosition(lat, lng, heading, speed),
    );
  }

  override reroute() {
    return this.call({ op: 'reroute' }, () => super.reroute());
  }

  override skipWaypoint() {
    return this.call({ op: 'skip' }, () => super.skipWaypoint());
  }

  override stop() {
    this.call({ op: 'stop' }, () => super.stop());
  }
}

afterAll(() => {
  for (const { name, nested, drive } of drives) {
    appendFileSync(OUT, `${JSON.stringify({ name, nested, drive })}\n`);
  }
});
