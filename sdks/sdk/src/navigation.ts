import { toLatLngObject, type OamClient } from './client';
import type {
  AvoidFeature,
  CoordinateInput,
  LatLng,
  Route,
  RouteManeuver,
  TransportMode,
} from './types';

/**
 * Client-side turn-by-turn engine.
 *
 * Pure TypeScript: no DOM, no Node API and no timer. Everything happens inside
 * `updatePosition()` or when a route request settles, so a trace replayed with
 * an injected clock always gives the same result.
 */

// ── Public contract ─────────────────────────────────────────────────────────

export type NavigationStatus =
  'idle' | 'starting' | 'navigating' | 'arrived' | 'stopped';

export type NavigationErrorCode =
  /** `start()` was called while a trip is already running. */
  | 'ALREADY_STARTED'
  /** A coordinate passed to the constructor, `start()` or `updatePosition()` is unusable. */
  | 'INVALID_POSITION'
  /** A fix implied an impossible speed and was ignored. */
  | 'GPS_JUMP'
  /** The API answered without a usable route. */
  | 'INVALID_ROUTE'
  /** The reroute request failed; the previous route is kept. See `cause`. */
  | 'REROUTE_FAILED';

export class NavigationError extends Error {
  readonly code: NavigationErrorCode;
  readonly cause?: unknown;

  constructor(code: NavigationErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'NavigationError';
    this.code = code;
    this.cause = cause;
  }
}

/** The only part of `OamClient` the session needs. */
export type NavigationRouteClient = Pick<OamClient, 'navigation'>;

export interface NavigationSessionOptions {
  destination: CoordinateInput;
  /** Intermediate stops, in order. Each leg is a separate `/v1/routes/navigation` call. */
  waypoints?: CoordinateInput[];
  mode?: TransportMode;
  lang?: string;
  avoid?: AvoidFeature[];
  /** Request a new route automatically once off route. Default `true`. */
  autoReroute?: boolean;
  /** Distance to the route beyond which a fix counts as off route. Default 45 m. */
  offRouteThresholdMeters?: number;
  /** How long the vehicle must stay off route before it is reported. Default 5000 ms. */
  offRouteWindowMs?: number;
  /** Minimum delay between two automatic reroutes, also after a failure. Default 10000 ms. */
  rerouteCooldownMs?: number;
  /** After this delay an unanswered reroute no longer blocks the next one. Default 20000 ms. */
  rerouteTimeoutMs?: number;
  /** Distance at which a stop counts as reached. Default 25 m. */
  arrivalRadiusMeters?: number;
  /** Distances of the three announcements. Default 200 / 50 / 15 m. */
  announcementDistances?: { far?: number; near?: number; now?: number };
  /** Fixes implying a higher speed are treated as GPS jumps. Default 60 m/s. */
  maxSpeedMps?: number;
  /** Clock in epoch milliseconds. Default `Date.now`. */
  now?: () => number;
}

export type AnnouncementStage = 'far' | 'near' | 'now';

export interface NavigationAnnouncement {
  stage: AnnouncementStage;
  maneuver: RouteManeuver;
  /** Real distance left to the manoeuvre, rounded to the metre. */
  distanceMeters: number;
  /**
   * What to say, without any distance (`voiceInstruction` from the API).
   * `null` when the API sentence would be wrong at this distance: before the
   * arrival ("you have arrived"), or when the route has no instruction text.
   */
  text: string | null;
}

export interface NavigationStop {
  /** Index in `waypoints`; equals `waypoints.length` for the destination. */
  index: number;
  isDestination: boolean;
  location: LatLng;
  distanceMeters: number;
  durationSeconds: number;
}

export interface NavigationState {
  status: NavigationStatus;
  /** Last accepted GPS position. */
  position: LatLng | null;
  /** Position projected on the route; stays at the last known point when off route. */
  snappedPosition: LatLng | null;
  distanceFromRouteMeters: number | null;
  isOffRoute: boolean;
  isRerouting: boolean;
  /** To the final destination, remaining waypoints included. */
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  /** Estimated arrival, epoch milliseconds. */
  etaMs: number | null;
  nextStop: NavigationStop | null;
  nextManeuver: RouteManeuver | null;
  distanceToNextManeuverMeters: number | null;
}

export interface NavigationEventMap {
  /** After every accepted fix and every route change. */
  progress: NavigationState;
  announcement: NavigationAnnouncement;
  /** The next manoeuvre changed. */
  maneuver: { maneuver: RouteManeuver | null; distanceMeters: number | null };
  /** Once per departure from the route. */
  offroute: NavigationState;
  rerouting: NavigationState;
  rerouted: { route: Route; state: NavigationState };
  waypoint: { index: number; location: LatLng };
  arrival: NavigationState;
  error: NavigationError;
}

// ── Internal model ──────────────────────────────────────────────────────────

interface Fix extends LatLng {
  heading: number | null;
  speed: number | null;
  at: number;
}

interface Step {
  maneuver: RouteManeuver;
  /** Distance from the start of the leg, in metres. */
  along: number;
  fired: Set<AnnouncementStage>;
}

/** One route between two consecutive stops, measured once. */
interface Leg {
  route: Route;
  points: LatLng[];
  /** Distance from the start of the leg to each point. */
  cumulative: number[];
  total: number;
  steps: Step[];
  /** Planned seconds elapsed at given distances, for the ETA. */
  timeline: Array<{ along: number; seconds: number }>;
}

interface Match {
  along: number;
  lateral: number;
  point: LatLng;
}

const STAGES: readonly AnnouncementStage[] = ['far', 'near', 'now'];

/** Slack around a fix-to-fix move before it is called a jump. */
const JUMP_MARGIN_METERS = 50;
/** Consistent "impossible" fixes after which the new place is believed. */
const JUMP_CONFIRMATIONS = 3;
/** Consistent matches needed to pick up the route again after losing it. */
const REJOIN_CONFIRMATIONS = 3;
const SEARCH_MARGIN_METERS = 60;
const BACKTRACK_METERS = 50;
/** Weight of an along-route mismatch against a lateral one. */
const ALONG_WEIGHT = 0.25;
const MAX_HEADING_PENALTY_METERS = 40;
const HEADING_TOLERANCE_DEGREES = 60;
/** Below this speed the GPS heading is noise. */
const MIN_HEADING_SPEED_MPS = 1.5;
const MIN_COURSE_METERS = 10;
/** A manoeuvre passed between two fixes is still announced within this distance. */
const LATE_ANNOUNCEMENT_METERS = 30;
/** Going back this far before a manoeuvre makes it the next one again. */
const MANEUVER_RETREAT_METERS = 40;
const STATIONARY_SPEED_MPS = 0.5;
/** Inertia of the pace: the first minutes must not swing the ETA. */
const PACE_PRIOR_SECONDS = 120;
const PACE_MEMORY_SECONDS = 600;

// ── Session ─────────────────────────────────────────────────────────────────

/**
 * Follows a vehicle along a route returned by `client.navigation()`.
 *
 * ```ts
 * const session = new NavigationSession(client, { destination: [12.65, -7.98] });
 * session.on('announcement', (a) => speak(a));
 * await session.start([12.6392, -8.0028]);
 * session.updatePosition(latitude, longitude, heading, speed);
 * ```
 */
export class NavigationSession {
  private readonly stops: LatLng[];
  private readonly autoReroute: boolean;
  private readonly offRouteThreshold: number;
  private readonly offRouteWindowMs: number;
  private readonly cooldownMs: number;
  private readonly rerouteTimeoutMs: number;
  private readonly arrivalRadius: number;
  private readonly distances: Record<AnnouncementStage, number>;
  private readonly maxSpeed: number;
  private readonly now: () => number;
  private readonly listeners = new Map<string, Set<(payload: never) => void>>();

  private status: NavigationStatus = 'idle';
  /** Changes on start and stop: anything started under another epoch is void. */
  private epoch = 0;
  private outbox: Array<() => void> = [];

  private legs: Leg[] = [];
  private legIndex = 0;
  private stepIndex = 0;
  private along = 0;
  private maxAlong = 0;
  private lateral: number | null = null;

  private lastFix: Fix | null = null;
  private suspectFix: Fix | null = null;
  private suspectCount = 0;

  /** Distance and start time of the movement since the last fix matched to the route. */
  private travelled = 0;
  private matchedAt = 0;
  private missCount = 0;
  private candidate: { along: number; count: number } | null = null;

  /** False until the vehicle first reaches the route (it may start in a courtyard). */
  private joined = true;
  private joinOffset = 0;

  private offRoute = false;
  private offSince: number | null = null;
  private offCount = 0;

  private lastRequestId = 0;
  /** Answers to requests up to this one are ignored. */
  private settledRequestId = 0;
  private readonly pending = new Map<number, number>();
  private lastAttemptAt = Number.NEGATIVE_INFINITY;

  private movingSeconds = 0;
  private plannedSeconds = 0;

  constructor(
    private readonly client: NavigationRouteClient,
    private readonly options: NavigationSessionOptions,
  ) {
    this.stops = [...(options.waypoints ?? []), options.destination].map(
      requireCoordinate,
    );
    this.autoReroute = options.autoReroute ?? true;
    this.offRouteThreshold = options.offRouteThresholdMeters ?? 45;
    this.offRouteWindowMs = options.offRouteWindowMs ?? 5_000;
    this.cooldownMs = options.rerouteCooldownMs ?? 10_000;
    this.rerouteTimeoutMs = options.rerouteTimeoutMs ?? 20_000;
    this.arrivalRadius = options.arrivalRadiusMeters ?? 25;
    this.distances = {
      far: options.announcementDistances?.far ?? 200,
      near: options.announcementDistances?.near ?? 50,
      now: options.announcementDistances?.now ?? 15,
    };
    this.maxSpeed = options.maxSpeedMps ?? 60;
    this.now = options.now ?? (() => Date.now());
  }

  /** Subscribes to an event; returns the function that unsubscribes. */
  on<K extends keyof NavigationEventMap>(
    event: K,
    listener: (payload: NavigationEventMap[K]) => void,
  ): () => void {
    const set = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, set);
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  /** Current snapshot; a new object on every read. */
  get state(): NavigationState {
    return this.snapshot();
  }

  /** Route being followed, up to the next stop. */
  get route(): Route | null {
    return this.legs[this.legIndex]?.route ?? null;
  }

  /** Routes still to drive, the current one first. */
  get routes(): Route[] {
    return this.legs.slice(this.legIndex).map((leg) => leg.route);
  }

  /**
   * Fetches the route(s) and starts guidance. Subscribe before calling it: the
   * first events fire as soon as the route is ready.
   *
   * Pass `routes` (one per leg, from `client.navigation()`) to reuse routes the
   * user has already seen. Rejects with the client error when the request
   * fails; the session is then `idle` again and `start()` can be retried.
   */
  async start(
    origin: CoordinateInput,
    opts?: { routes?: Route[] },
  ): Promise<NavigationState> {
    if (this.status === 'starting' || this.status === 'navigating') {
      throw new NavigationError(
        'ALREADY_STARTED',
        'This navigation session is already running.',
      );
    }
    const from = requireCoordinate(origin);
    if (opts?.routes && opts.routes.length !== this.stops.length) {
      throw new NavigationError(
        'INVALID_ROUTE',
        `Expected ${this.stops.length} route(s), one per leg, got ${opts.routes.length}.`,
      );
    }

    this.reset();
    const epoch = ++this.epoch;
    this.status = 'starting';
    const originFix: Fix = {
      ...from,
      heading: null,
      speed: null,
      at: this.now(),
    };
    this.lastFix = originFix;

    let legs: Leg[];
    try {
      legs = opts?.routes
        ? opts.routes.map(buildLeg)
        : await Promise.all(
            this.stops.map((stop, i) =>
              this.fetchLeg(i === 0 ? from : this.stops[i - 1], stop),
            ),
          );
    } catch (error) {
      if (epoch !== this.epoch) return this.snapshot();
      this.status = 'idle';
      throw error;
    }
    if (epoch !== this.epoch) return this.snapshot();

    this.legs = legs;
    this.status = 'navigating';
    this.enterLeg(originFix);
    this.advance(this.lastFix);
    this.flush();
    return this.snapshot();
  }

  /** Ends guidance. Pending route answers are ignored. */
  stop(): void {
    this.epoch += 1;
    this.outbox = [];
    this.cancelRequests();
    if (this.status !== 'arrived') this.status = 'stopped';
  }

  /**
   * Feeds one GPS fix. `heading` is in degrees clockwise from north and `speed`
   * in m/s, as in the W3C Geolocation API; both may be missing.
   *
   * Never throws on bad input: an unusable fix is reported through `error` and
   * ignored. Does nothing unless a trip is running.
   */
  updatePosition(
    lat: number,
    lng: number,
    heading?: number | null,
    speed?: number | null,
  ): NavigationState {
    if (this.status !== 'starting' && this.status !== 'navigating') {
      return this.snapshot();
    }
    if (!isCoordinate(lat, lng)) {
      this.report(
        new NavigationError(
          'INVALID_POSITION',
          `Ignored an invalid position (${String(lat)}, ${String(lng)}).`,
        ),
      );
      this.flush();
      return this.snapshot();
    }

    const fix: Fix = {
      latitude: lat,
      longitude: lng,
      // Some devices send -1 for "unknown".
      heading: isUsable(heading) ? heading % 360 : null,
      speed: isUsable(speed) ? speed : null,
      at: this.now(),
    };

    if (this.status === 'starting') {
      // The route is still loading: remember where the vehicle is by then.
      this.lastFix = fix;
      return this.snapshot();
    }

    const verdict = this.screen(fix);
    if (verdict === 'jump') {
      this.report(
        new NavigationError('GPS_JUMP', 'Ignored an impossible GPS jump.'),
      );
    } else {
      const previous = this.lastFix;
      this.lastFix = fix;
      if (previous) this.travelled += distance(previous, fix);
      // After a real relocation nothing links the vehicle to its old progress.
      if (verdict === 'relocated') this.missCount = REJOIN_CONFIRMATIONS;
      this.advance(fix, previous);
    }
    this.flush();
    return this.snapshot();
  }

  /**
   * Requests a new route now, ignoring the cooldown. Resolves once the answer
   * has been applied, ignored or reported through `error`; never rejects
   * because of the network.
   */
  async reroute(): Promise<void> {
    if (this.status !== 'navigating') return;
    const request = this.requestReroute();
    this.flush();
    await request;
  }

  /** Gives up the next waypoint and heads for the following stop. */
  skipWaypoint(): NavigationState {
    if (
      this.status === 'navigating' &&
      this.lastFix &&
      this.legIndex < this.legs.length - 1
    ) {
      this.cancelRequests();
      this.legIndex += 1;
      this.enterLeg(this.lastFix);
      // The next leg starts at the skipped stop: being away from it must
      // trigger a reroute, unlike a trip starting beside the road.
      this.joined = true;
      this.missCount = REJOIN_CONFIRMATIONS;
      this.lastAttemptAt = Number.NEGATIVE_INFINITY;
      this.queue('progress', () => this.snapshot());
      this.flush();
    }
    return this.snapshot();
  }

  // ── Position tracking ─────────────────────────────────────────────────────

  /** Rejects teleports, unless several fixes in a row agree on the new place. */
  private screen(fix: Fix): 'ok' | 'jump' | 'relocated' {
    if (!this.lastFix || this.isReachable(this.lastFix, fix)) {
      this.suspectFix = null;
      this.suspectCount = 0;
      return 'ok';
    }
    this.suspectCount =
      this.suspectFix && this.isReachable(this.suspectFix, fix)
        ? this.suspectCount + 1
        : 1;
    this.suspectFix = fix;
    if (this.suspectCount < JUMP_CONFIRMATIONS) return 'jump';
    this.suspectFix = null;
    this.suspectCount = 0;
    return 'relocated';
  }

  private isReachable(from: Fix, to: Fix): boolean {
    const seconds = Math.max(0, to.at - from.at) / 1000;
    return distance(from, to) <= JUMP_MARGIN_METERS + this.maxSpeed * seconds;
  }

  /** One accepted fix: match, off-route check, stops, announcements, reroute. */
  private advance(fix: Fix, previous: Fix | null = null): void {
    const course = courseOf(fix, previous);
    const before = this.along;
    const leg = this.legIndex;
    const wasFollowing = this.missCount === 0;
    const matched = this.matchPosition(fix, course, previous);

    if (matched && wasFollowing && leg === this.legIndex && previous) {
      this.learnPace(fix, previous, before);
    }
    this.trackOffRoute(fix, matched);
    this.checkStops(fix, matched);

    if (this.status === 'navigating') {
      if (matched && !this.offRoute) this.announce();
      if (this.offRoute && this.autoReroute && this.canReroute(fix.at)) {
        void this.requestReroute();
      }
    }
    this.queue('progress', () => this.snapshot());
  }

  /**
   * Projects the fix on the route.
   *
   * The search is limited to what the vehicle can have driven since its last
   * matched position. That is what keeps the projection from jumping to a later
   * pass when the route crosses itself or comes back along the same street.
   */
  private matchPosition(
    fix: Fix,
    course: number | null,
    previous: Fix | null,
  ): boolean {
    const leg = this.legs[this.legIndex];
    const reach =
      Math.min(
        this.travelled * 3,
        (this.maxSpeed * Math.max(0, fix.at - this.matchedAt)) / 1000,
      ) + SEARCH_MARGIN_METERS;
    const expected = this.along + this.travelled;
    const local = this.match(
      leg,
      fix,
      course,
      this.along - BACKTRACK_METERS - this.travelled * 1.5,
      this.along + reach,
      expected,
    );
    this.lateral = local.lateral;

    if (this.missCount < 2) {
      if (local.lateral <= this.offRouteThreshold) {
        this.accept(local, fix);
        return true;
      }
      if (this.matchNextLeg(leg, fix, course, reach, expected)) return true;
    }

    // Lost for several fixes: any part of the route may be next, but a single
    // fix is not proof, the vehicle may only be crossing it.
    const anywhere = this.match(leg, fix, course, 0, leg.total, expected);
    const plausible =
      anywhere.lateral <= this.offRouteThreshold &&
      headingGap(leg, anywhere.along, course) <= HEADING_TOLERANCE_DEGREES;
    if (plausible) {
      const step = previous ? distance(previous, fix) : 0;
      const consistent =
        this.candidate !== null &&
        Math.abs(anywhere.along - this.candidate.along) <= step * 1.5 + 30;
      this.candidate = {
        along: anywhere.along,
        count: consistent && this.candidate ? this.candidate.count + 1 : 1,
      };
      if (this.candidate.count >= REJOIN_CONFIRMATIONS) {
        this.accept(anywhere, fix);
        this.maxAlong = anywhere.along;
        return true;
      }
    } else {
      this.candidate = null;
    }
    this.missCount += 1;
    return false;
  }

  /** A stop passed between two distant fixes: the vehicle is already on the next leg. */
  private matchNextLeg(
    leg: Leg,
    fix: Fix,
    course: number | null,
    reach: number,
    expected: number,
  ): boolean {
    const next = this.legs[this.legIndex + 1];
    const rest = leg.total - this.along;
    if (!next || rest > reach) return false;
    const match = this.match(
      next,
      fix,
      course,
      0,
      reach - rest,
      expected - leg.total,
    );
    if (match.lateral > this.offRouteThreshold) return false;
    this.completeStop(fix);
    this.accept(match, fix);
    return true;
  }

  private match(
    leg: Leg,
    fix: Fix,
    course: number | null,
    from: number,
    to: number,
    expected: number,
  ): Match {
    let best: Match | null = null;
    let bestScore = Infinity;
    let nearest: Match | null = null;
    for (let i = 0; i < leg.points.length - 1; i += 1) {
      const start = leg.cumulative[i];
      const end = leg.cumulative[i + 1];
      if (end < from || start > to) continue;
      const match = projectOnSegment(leg, i, fix, from, to);
      if (!nearest || match.lateral < nearest.lateral) nearest = match;
      if (match.lateral > this.offRouteThreshold) continue;
      const gap =
        course === null
          ? 0
          : angleBetween(course, bearing(leg.points[i], leg.points[i + 1]));
      const excess = Math.max(0, gap - HEADING_TOLERANCE_DEGREES);
      const score =
        match.lateral +
        ALONG_WEIGHT * Math.abs(match.along - expected) +
        (MAX_HEADING_PENALTY_METERS * excess) /
          (180 - HEADING_TOLERANCE_DEGREES);
      if (score < bestScore) {
        bestScore = score;
        best = match;
      }
    }
    return (
      best ??
      nearest ?? {
        along: this.along,
        lateral: distance(leg.points[0], fix),
        point: leg.points[0],
      }
    );
  }

  private accept(match: Match, fix: Fix): void {
    this.along = match.along;
    this.maxAlong = Math.max(this.maxAlong, match.along);
    this.lateral = match.lateral;
    this.travelled = 0;
    this.matchedAt = fix.at;
    this.missCount = 0;
    this.candidate = null;
    this.joined = true;
  }

  /** Off route = too far from the line, or clearly driving back along it, for long enough. */
  private trackOffRoute(fix: Fix, matched: boolean): void {
    let isOff: boolean;
    if (matched) {
      isOff = this.maxAlong - this.along > 2 * this.offRouteThreshold;
    } else {
      const lateral = this.lateral ?? 0;
      if (!this.joined) this.joinOffset = Math.min(this.joinOffset, lateral);
      const limit =
        this.offRouteThreshold + (this.joined ? 0 : this.joinOffset);
      isOff = lateral > limit;
      // Close to the line but not confirmed yet: no verdict either way.
      if (!isOff && this.offRoute) return;
    }

    if (!isOff) {
      // Back on the planned route: a reroute still in flight is now useless.
      if (this.offRoute) this.cancelRequests();
      this.offRoute = false;
      this.offSince = null;
      this.offCount = 0;
      return;
    }
    this.offSince ??= fix.at;
    this.offCount += 1;
    if (
      !this.offRoute &&
      this.offCount >= 2 &&
      fix.at - this.offSince >= this.offRouteWindowMs
    ) {
      this.offRoute = true;
      this.queue('offroute', () => this.snapshot());
    }
  }

  private learnPace(fix: Fix, previous: Fix, before: number): void {
    const seconds = Math.max(0, fix.at - previous.at) / 1000;
    if (seconds === 0) return;
    const speed = fix.speed ?? distance(previous, fix) / seconds;
    // A delivery stop says nothing about how fast the vehicle drives.
    if (speed < STATIONARY_SPEED_MPS) return;
    const leg = this.legs[this.legIndex];
    const decay = Math.exp(-seconds / PACE_MEMORY_SECONDS);
    this.movingSeconds = this.movingSeconds * decay + seconds;
    this.plannedSeconds = Math.max(
      0,
      this.plannedSeconds * decay +
        secondsAt(leg, this.along) -
        secondsAt(leg, before),
    );
  }

  /** Actual over planned driving time: above 1 when slower than the API expected. */
  private pace(): number {
    const ratio =
      (this.movingSeconds + PACE_PRIOR_SECONDS) /
      (this.plannedSeconds + PACE_PRIOR_SECONDS);
    return Math.min(2, Math.max(0.5, ratio));
  }

  // ── Stops ─────────────────────────────────────────────────────────────────

  private checkStops(fix: Fix, matched: boolean): void {
    let onRoute = matched;
    while (this.status === 'navigating') {
      const remaining = this.legs[this.legIndex].total - this.along;
      const direct = distance(fix, this.stops[this.legIndex]);
      // Passing close to the stop on another carriageway, with a long way left
      // on the route, is not an arrival.
      const reached =
        (onRoute && remaining <= this.arrivalRadius) ||
        (direct <= this.arrivalRadius &&
          (!onRoute || remaining <= 4 * this.arrivalRadius));
      if (!reached) return;
      this.completeStop(fix);
      if (this.status !== 'navigating') return;
      const first = this.match(
        this.legs[this.legIndex],
        fix,
        null,
        0,
        SEARCH_MARGIN_METERS,
        0,
      );
      onRoute = first.lateral <= this.offRouteThreshold;
      if (onRoute) this.accept(first, fix);
    }
  }

  /** Marks the current stop as reached, then moves to the next leg or ends the trip. */
  private completeStop(fix: Fix): void {
    const leg = this.legs[this.legIndex];
    const arrive = leg.steps[leg.steps.length - 1];
    if (arrive?.maneuver.type === 'arrive' && !arrive.fired.has('now')) {
      this.queueAnnouncement(arrive, 'now', 0);
    }
    this.cancelRequests();
    this.offRoute = false;

    if (this.legIndex === this.legs.length - 1) {
      this.along = leg.total;
      this.stepIndex = leg.steps.length;
      this.status = 'arrived';
      this.queue('arrival', () => this.snapshot());
      return;
    }
    const index = this.legIndex;
    this.queue('waypoint', () => ({
      index,
      location: { ...this.stops[index] },
    }));
    this.legIndex += 1;
    this.enterLeg(fix);
  }

  /** Resets the progress on the current leg, for a vehicle located at `fix`. */
  private enterLeg(fix: Fix): void {
    const leg = this.legs[this.legIndex];
    const start = this.match(leg, fix, null, 0, SEARCH_MARGIN_METERS, 0);
    this.along = 0;
    this.maxAlong = 0;
    this.stepIndex = 0;
    this.lateral = start.lateral;
    this.joined = start.lateral <= this.offRouteThreshold;
    this.joinOffset = start.lateral;
    this.travelled = this.lastFix ? distance(fix, this.lastFix) : 0;
    this.matchedAt = fix.at;
    this.missCount = 0;
    this.candidate = null;
    this.offRoute = false;
    this.offSince = null;
    this.offCount = 0;
  }

  // ── Manoeuvres and announcements ──────────────────────────────────────────

  private announce(): void {
    const { steps } = this.legs[this.legIndex];
    const previousIndex = this.stepIndex;
    let index = this.stepIndex;
    while (
      index > 0 &&
      steps[index - 1].along - this.along > MANEUVER_RETREAT_METERS
    ) {
      index -= 1;
    }
    let missed: Step | null = null;
    while (
      index < steps.length &&
      steps[index].maneuver.type !== 'arrive' &&
      steps[index].along <= this.along
    ) {
      const step = steps[index];
      const isRecent = this.along - step.along <= LATE_ANNOUNCEMENT_METERS;
      missed = isRecent && !step.fired.has('now') ? step : null;
      index += 1;
    }
    this.stepIndex = index;

    const next = steps[index];
    const left = next ? next.along - this.along : null;
    if (index !== previousIndex) {
      this.queue('maneuver', () => ({
        maneuver: next?.maneuver ?? null,
        distanceMeters: left === null ? null : Math.round(left),
      }));
    }

    const stage = next && left !== null ? this.stageAt(next, left) : null;
    // Two manoeuvres at once: only the one still ahead is worth saying.
    if (missed && stage !== 'now') this.queueAnnouncement(missed, 'now', 0);
    if (next && left !== null && stage && !next.fired.has(stage)) {
      this.queueAnnouncement(next, stage, left);
    }
  }

  private stageAt(step: Step, left: number): AnnouncementStage | null {
    // The arrival itself is announced when the stop is reached.
    if (left <= this.distances.now && step.maneuver.type !== 'arrive') {
      return 'now';
    }
    if (left <= this.distances.near) return 'near';
    return left <= this.distances.far ? 'far' : null;
  }

  private queueAnnouncement(
    step: Step,
    stage: AnnouncementStage,
    left: number,
  ): void {
    // Reaching a stage makes the earlier ones obsolete.
    for (const earlier of STAGES) {
      step.fired.add(earlier);
      if (earlier === stage) break;
    }
    const { maneuver } = step;
    const premature = maneuver.type === 'arrive' && stage !== 'now';
    this.queue('announcement', () => ({
      stage,
      maneuver,
      distanceMeters: Math.max(0, Math.round(left)),
      text: premature ? null : (maneuver.voiceInstruction ?? null),
    }));
  }

  // ── Rerouting ─────────────────────────────────────────────────────────────

  private canReroute(at: number): boolean {
    if (at - this.lastAttemptAt < this.cooldownMs) return false;
    // One request at a time, but a lost one must not block the trip.
    return [...this.pending.values()].every(
      (sentAt) => at - sentAt >= this.rerouteTimeoutMs,
    );
  }

  private async requestReroute(): Promise<void> {
    const from = this.lastFix;
    if (!from) return;
    const epoch = this.epoch;
    const id = ++this.lastRequestId;
    this.pending.set(id, this.now());
    this.lastAttemptAt = this.now();
    this.queue('rerouting', () => this.snapshot());

    let leg: Leg | null = null;
    let failure: unknown;
    try {
      leg = await this.fetchLeg(
        { latitude: from.latitude, longitude: from.longitude },
        this.stops[this.legIndex],
      );
    } catch (error) {
      failure = error;
    }

    // Stopped, back on route, stop reached, or a newer answer already applied.
    if (epoch !== this.epoch || id <= this.settledRequestId) return;
    this.pending.delete(id);
    this.lastAttemptAt = this.now();

    if (!leg) {
      this.report(
        new NavigationError(
          'REROUTE_FAILED',
          'Rerouting failed; the previous route is kept.',
          failure,
        ),
      );
    } else {
      this.applyReroute(leg, id, from);
    }
    this.flush();
  }

  private applyReroute(leg: Leg, id: number, from: Fix): void {
    this.settledRequestId = id;
    for (const other of [...this.pending.keys()]) {
      if (other < id) this.pending.delete(other);
    }
    // "Head out on…" makes no sense while already driving.
    const first = leg.steps[0];
    if (first?.maneuver.type === 'depart') {
      STAGES.forEach((stage) => first.fired.add(stage));
    }
    this.legs[this.legIndex] = leg;
    this.enterLeg(from);
    this.queue('rerouted', () => ({
      route: leg.route,
      state: this.snapshot(),
    }));
    // The vehicle kept moving while the request was in flight.
    if (this.lastFix) this.advance(this.lastFix, from);
    // Following the new route: a newer answer would only replace it for nothing.
    if (this.missCount === 0) this.cancelRequests();
  }

  private cancelRequests(): void {
    this.settledRequestId = this.lastRequestId;
    this.pending.clear();
  }

  private async fetchLeg(from: LatLng, to: LatLng): Promise<Leg> {
    const response = await this.client.navigation({
      from,
      to,
      mode: this.options.mode,
      lang: this.options.lang,
      avoid: this.options.avoid,
    });
    const route = response?.data?.routes?.[0];
    if (!route) {
      throw new NavigationError('INVALID_ROUTE', 'The API returned no route.');
    }
    return buildLeg(route);
  }

  // ── State and events ──────────────────────────────────────────────────────

  private reset(): void {
    this.cancelRequests();
    this.legs = [];
    this.legIndex = 0;
    this.stepIndex = 0;
    this.along = 0;
    this.maxAlong = 0;
    this.lateral = null;
    this.suspectFix = null;
    this.suspectCount = 0;
    this.offRoute = false;
    this.lastAttemptAt = Number.NEGATIVE_INFINITY;
    this.movingSeconds = 0;
    this.plannedSeconds = 0;
  }

  private snapshot(): NavigationState {
    const leg = this.legs[this.legIndex];
    const position = this.lastFix && {
      latitude: this.lastFix.latitude,
      longitude: this.lastFix.longitude,
    };
    if (!leg) {
      return {
        status: this.status,
        position,
        snappedPosition: null,
        distanceFromRouteMeters: null,
        isOffRoute: false,
        isRerouting: false,
        remainingDistanceMeters: 0,
        remainingDurationSeconds: 0,
        etaMs: null,
        nextStop: null,
        nextManeuver: null,
        distanceToNextManeuverMeters: null,
      };
    }

    const pace = this.pace();
    const stopMeters = leg.total - this.along;
    const stopSeconds =
      (secondsAt(leg, leg.total) - secondsAt(leg, this.along)) * pace;
    let meters = stopMeters;
    let seconds = stopSeconds;
    for (const later of this.legs.slice(this.legIndex + 1)) {
      meters += later.total;
      seconds += secondsAt(later, later.total) * pace;
    }
    const arrived = this.status === 'arrived';
    const step = arrived ? undefined : leg.steps[this.stepIndex];
    return {
      status: this.status,
      position,
      snappedPosition: pointAt(leg, this.along),
      distanceFromRouteMeters: this.lateral,
      isOffRoute: this.offRoute,
      isRerouting: this.pending.size > 0,
      remainingDistanceMeters: meters,
      remainingDurationSeconds: seconds,
      etaMs: this.now() + seconds * 1000,
      nextStop: arrived
        ? null
        : {
            index: this.legIndex,
            isDestination: this.legIndex === this.legs.length - 1,
            location: { ...this.stops[this.legIndex] },
            distanceMeters: stopMeters,
            durationSeconds: stopSeconds,
          },
      nextManeuver: step?.maneuver ?? null,
      distanceToNextManeuverMeters: step
        ? Math.max(0, step.along - this.along)
        : null,
    };
  }

  private report(error: NavigationError): void {
    this.queue('error', () => error);
  }

  private queue<K extends keyof NavigationEventMap>(
    event: K,
    payload: () => NavigationEventMap[K],
  ): void {
    const listeners = this.listeners.get(event);
    if (!listeners || listeners.size === 0) return;
    let value: NavigationEventMap[K] | undefined;
    for (const listener of listeners) {
      this.outbox.push(() => {
        value ??= payload();
        (listener as (payload: NavigationEventMap[K]) => void)(value);
      });
    }
  }

  /**
   * Delivers the queued events once the session is consistent again, so that a
   * listener can safely call back into it. `stop()` drops what is left. A
   * listener that throws does not deprive the others; its error is rethrown.
   */
  private flush(): void {
    const epoch = this.epoch;
    const events = this.outbox;
    this.outbox = [];
    let failed = false;
    let failure: unknown;
    for (const deliver of events) {
      if (epoch !== this.epoch) break;
      try {
        deliver();
      } catch (error) {
        if (!failed) failure = error;
        failed = true;
      }
    }
    if (failed) throw failure;
  }
}

// ── Route measurement ───────────────────────────────────────────────────────

function buildLeg(route: Route): Leg {
  if ((route.legs?.length ?? 0) > 1) {
    throw new NavigationError(
      'INVALID_ROUTE',
      'Multi-leg routes are not supported: pass one route per leg.',
    );
  }
  const points = (route.geometry?.coordinates ?? []).map(
    ([longitude, latitude]) => ({
      latitude,
      longitude,
    }),
  );
  if (
    points.length < 2 ||
    !points.every((p) => isCoordinate(p.latitude, p.longitude))
  ) {
    throw new NavigationError(
      'INVALID_ROUTE',
      'The route geometry is unusable.',
    );
  }
  const cumulative = [0];
  for (let i = 1; i < points.length; i += 1) {
    cumulative.push(cumulative[i - 1] + distance(points[i - 1], points[i]));
  }
  const leg: Leg = {
    route,
    points,
    cumulative,
    total: cumulative[cumulative.length - 1],
    steps: [],
    timeline: [],
  };
  const maneuvers = route.legs?.[0]?.maneuvers ?? [];
  const positions = placeManeuvers(leg, maneuvers);
  leg.timeline = buildTimeline(leg, maneuvers, positions);
  maneuvers.forEach((maneuver, i) => {
    const along = positions[i];
    if (along !== null) leg.steps.push({ maneuver, along, fired: new Set() });
  });
  return leg;
}

/**
 * Finds where each manoeuvre sits on the line (`null` = not on it).
 *
 * `maneuver.distanceMeters` cannot simply be added up: the API trims both ends
 * of the geometry and absorbs micro-manoeuvres. The location alone is not
 * enough either when the route goes twice through the same junction. So every
 * pass near the location is a candidate, and the ordered combination whose gaps
 * best fit the announced distances wins.
 */
function placeManeuvers(
  leg: Leg,
  maneuvers: RouteManeuver[],
): Array<number | null> {
  interface Option {
    along: number;
    cost: number;
    from: Option | null;
    index: number;
  }
  let previous: Option[] = [{ along: 0, cost: 0, from: null, index: -1 }];
  let announced = 0;

  maneuvers.forEach((maneuver, index) => {
    announced += Math.max(0, maneuver.distanceMeters || 0);
    const places =
      maneuver.type === 'depart' && index === 0
        ? [0]
        : maneuver.type === 'arrive'
          ? [leg.total]
          : passesNear(leg, maneuver.location);
    const options: Option[] = [];
    for (const along of places) {
      let best: Option | null = null;
      for (const from of previous) {
        if (from.along > along + 1) continue;
        const cost = from.cost + Math.abs(along - from.along - announced);
        if (!best || cost < best.cost) best = { along, cost, from, index };
      }
      if (best) options.push(best);
    }
    // Cut off with the trimmed ends: skip it, its distance goes to the next one.
    if (options.length === 0) return;
    previous = options;
    announced = 0;
  });

  const positions: Array<number | null> = maneuvers.map(() => null);
  let option: Option | null = previous.reduce((a, b) =>
    b.cost < a.cost ? b : a,
  );
  while (option && option.index >= 0) {
    positions[option.index] = option.along;
    option = option.from;
  }
  return positions;
}

/** Distances along the leg at which the line passes through `location`. */
function passesNear(leg: Leg, location: LatLng | undefined): number[] {
  if (!location || !isCoordinate(location.latitude, location.longitude)) {
    return [];
  }
  // Manoeuvres normally sit on a vertex; the wider search is for approximate ones.
  for (const tolerance of [5, 30]) {
    const margin = tolerance / 100_000;
    const found: number[] = [];
    let current: Match | null = null;
    for (let i = 0; i < leg.points.length - 1; i += 1) {
      const a = leg.points[i];
      const b = leg.points[i + 1];
      const nearby =
        location.latitude >= Math.min(a.latitude, b.latitude) - margin &&
        location.latitude <= Math.max(a.latitude, b.latitude) + margin;
      const match = nearby
        ? projectOnSegment(leg, i, location, 0, leg.total)
        : null;
      if (match && match.lateral <= tolerance) {
        // A U-turn passes twice on consecutive segments: two distinct passes.
        if (current && match.along - current.along > 2 * tolerance) {
          found.push(current.along);
          current = match;
        } else if (!current || match.lateral < current.lateral) {
          current = match;
        }
      } else if (current) {
        found.push(current.along);
        current = null;
      }
    }
    if (current) found.push(current.along);
    // Clamped to an end = beyond the line, i.e. trimmed off by the API.
    const inside =
      tolerance === 5
        ? found
        : found.filter((along) => along > 0 && along < leg.total);
    if (inside.length > 0) return inside;
  }
  return [];
}

/**
 * Planned time along the leg. Step durations give the shape (a paved avenue is
 * faster than a dirt street), the route duration gives the total: the API
 * rounds each step up to 10 s, so their sum overshoots.
 */
function buildTimeline(
  leg: Leg,
  maneuvers: RouteManeuver[],
  positions: Array<number | null>,
): Leg['timeline'] {
  const duration = Math.max(0, leg.route.durationSeconds || 0);
  const linear = (meters: number) =>
    leg.total > 0 ? (meters / leg.total) * duration : 0;
  const timeline = [{ along: 0, seconds: 0 }];
  const push = (along: number, weight: number) => {
    const last = timeline[timeline.length - 1];
    const length = along - last.along;
    if (length <= 0) return;
    const seconds = weight > 0 ? weight : linear(length);
    timeline.push({ along, seconds: last.seconds + seconds });
  };

  let carried = 0;
  maneuvers.forEach((maneuver, i) => {
    carried += Math.max(0, maneuver.durationSeconds || 0);
    const along = positions[i];
    if (along === null) return;
    push(along, carried);
    carried = 0;
  });
  push(leg.total, 0);

  const sum = timeline[timeline.length - 1].seconds;
  const scale = sum > 0 ? duration / sum : 0;
  return timeline.map(({ along, seconds }) => ({
    along,
    seconds: seconds * scale,
  }));
}

function secondsAt(leg: Leg, along: number): number {
  const { timeline } = leg;
  for (let i = 1; i < timeline.length; i += 1) {
    const a = timeline[i - 1];
    const b = timeline[i];
    if (along <= b.along) {
      const ratio = (along - a.along) / (b.along - a.along);
      return a.seconds + Math.max(0, ratio) * (b.seconds - a.seconds);
    }
  }
  return timeline[timeline.length - 1].seconds;
}

function segmentAt(leg: Leg, along: number): number {
  let i = 0;
  while (i < leg.points.length - 2 && leg.cumulative[i + 1] < along) i += 1;
  return i;
}

function pointAt(leg: Leg, along: number): LatLng {
  const i = segmentAt(leg, along);
  const length = leg.cumulative[i + 1] - leg.cumulative[i];
  const t = length > 0 ? clamp((along - leg.cumulative[i]) / length, 0, 1) : 0;
  return interpolate(leg.points[i], leg.points[i + 1], t);
}

function headingGap(leg: Leg, along: number, course: number | null): number {
  if (course === null) return 0;
  const i = segmentAt(leg, along);
  return angleBetween(course, bearing(leg.points[i], leg.points[i + 1]));
}

// ── Geometry ────────────────────────────────────────────────────────────────

const METERS_PER_DEGREE = 111_195;

/** Local plane in metres: exact enough at the scale of a street. */
function offset(from: LatLng, to: LatLng): { x: number; y: number } {
  const midLat = ((from.latitude + to.latitude) / 2) * (Math.PI / 180);
  return {
    x: (to.longitude - from.longitude) * METERS_PER_DEGREE * Math.cos(midLat),
    y: (to.latitude - from.latitude) * METERS_PER_DEGREE,
  };
}

function distance(a: LatLng, b: LatLng): number {
  const { x, y } = offset(a, b);
  return Math.hypot(x, y);
}

function bearing(a: LatLng, b: LatLng): number {
  const { x, y } = offset(a, b);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

function angleBetween(a: number, b: number): number {
  const gap = Math.abs(a - b) % 360;
  return gap > 180 ? 360 - gap : gap;
}

function interpolate(a: LatLng, b: LatLng, t: number): LatLng {
  return {
    latitude: a.latitude + t * (b.latitude - a.latitude),
    longitude: a.longitude + t * (b.longitude - a.longitude),
  };
}

/** Closest point of segment `i`, restricted to the part between `from` and `to`. */
function projectOnSegment(
  leg: Leg,
  i: number,
  position: LatLng,
  from: number,
  to: number,
): Match {
  const a = leg.points[i];
  const b = leg.points[i + 1];
  const start = leg.cumulative[i];
  const length = leg.cumulative[i + 1] - start;
  let t = 0;
  if (length > 0) {
    const segment = offset(a, b);
    const target = offset(a, position);
    t = (target.x * segment.x + target.y * segment.y) / (length * length);
    const low = clamp((from - start) / length, 0, 1);
    const high = clamp((to - start) / length, 0, 1);
    t = clamp(t, low, high);
  }
  const point = interpolate(a, b, t);
  return {
    along: start + t * length,
    lateral: distance(point, position),
    point,
  };
}

/** Direction of travel: the GPS heading when it is reliable, else the last move. */
function courseOf(fix: Fix, previous: Fix | null): number | null {
  if (
    fix.heading !== null &&
    (fix.speed === null || fix.speed >= MIN_HEADING_SPEED_MPS)
  ) {
    return fix.heading;
  }
  if (previous && distance(previous, fix) >= MIN_COURSE_METERS) {
    return bearing(previous, fix);
  }
  return null;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function isUsable(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function requireCoordinate(input: CoordinateInput): LatLng {
  const point = toLatLngObject(input);
  if (!isCoordinate(point.latitude, point.longitude)) {
    throw new NavigationError(
      'INVALID_POSITION',
      `Invalid coordinate: ${JSON.stringify(input)}.`,
    );
  }
  return point;
}
