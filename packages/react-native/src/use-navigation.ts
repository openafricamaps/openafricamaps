import {
  NavigationSession,
  type CoordinateInput,
  type NavigationEventMap,
  type NavigationRouteClient,
  type NavigationSessionOptions,
  type NavigationState,
  type Route,
} from '@openafricamaps/sdk';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface NavigationTrip extends NavigationSessionOptions {
  from: CoordinateInput;
  /** Routes the user has already seen, one per leg, instead of new requests. */
  routes?: Route[];
}

type Handler<K extends keyof NavigationEventMap> = (
  payload: NavigationEventMap[K],
) => void;

/** The events of `NavigationSession`. They may change at every render. */
export interface NavigationHandlers {
  /** `text` never contains a distance: add it yourself. */
  onAnnouncement?: Handler<'announcement'>;
  onManeuver?: Handler<'maneuver'>;
  onOffRoute?: Handler<'offroute'>;
  onRerouted?: Handler<'rerouted'>;
  onWaypoint?: Handler<'waypoint'>;
  onArrival?: Handler<'arrival'>;
  onError?: Handler<'error'>;
}

export interface Navigation {
  /** Null until `start()` and after `stop()`. */
  state: NavigationState | null;
  /** Route to draw, up to the next stop. */
  route: Route | null;
  /**
   * Fetches the route and starts guidance, instead of the trip under way if
   * any. Rejects with the error of the client when the request fails.
   */
  start: (trip: NavigationTrip) => Promise<void>;
  stop: () => void;
  /** One GPS position: `heading` in degrees, `speed` in m/s, both optional. */
  updatePosition: (
    latitude: number,
    longitude: number,
    heading?: number | null,
    speed?: number | null,
  ) => void;
  reroute: () => Promise<void>;
  /** Gives up the next waypoint. */
  skipWaypoint: () => void;
}

interface Shown {
  state: NavigationState | null;
  route: Route | null;
}

const NOTHING: Shown = { state: null, route: null };

/**
 * Turn-by-turn guidance for a screen: a `NavigationSession` that renders again
 * at every change and stops when the screen closes.
 */
export function useNavigation(
  client: NavigationRouteClient,
  handlers: NavigationHandlers = {},
): Navigation {
  const [shown, setShown] = useState(NOTHING);
  const session = useRef<NavigationSession | null>(null);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  const close = useCallback(() => {
    session.current?.stop();
    session.current = null;
  }, []);
  useEffect(() => close, [close]);

  const start = useCallback(
    async ({ from, routes, ...options }: NavigationTrip) => {
      const next = new NavigationSession(client, options);
      close();
      session.current = next;
      const show = () => {
        // Events of a trip that was replaced or stopped change nothing.
        if (session.current !== next) return;
        setShown({ state: next.state, route: next.route });
      };
      const on = subscriber(next, show);
      on('progress');
      on('rerouting');
      on('announcement', (event) => latest.current.onAnnouncement?.(event));
      on('maneuver', (event) => latest.current.onManeuver?.(event));
      on('offroute', (event) => latest.current.onOffRoute?.(event));
      on('rerouted', (event) => latest.current.onRerouted?.(event));
      on('waypoint', (event) => latest.current.onWaypoint?.(event));
      on('arrival', (event) => latest.current.onArrival?.(event));
      on('error', (event) => latest.current.onError?.(event));
      try {
        const started = next.start(from, { routes });
        show();
        await started;
      } catch (error) {
        if (session.current === next) {
          session.current = null;
          setShown(NOTHING);
        }
        throw error;
      }
    },
    [client, close],
  );

  const stop = useCallback(() => {
    close();
    setShown(NOTHING);
  }, [close]);

  const updatePosition = useCallback<Navigation['updatePosition']>(
    (latitude, longitude, heading, speed) => {
      session.current?.updatePosition(latitude, longitude, heading, speed);
    },
    [],
  );
  const reroute = useCallback(async () => {
    await session.current?.reroute();
  }, []);
  const skipWaypoint = useCallback(() => {
    session.current?.skipWaypoint();
  }, []);

  return { ...shown, start, stop, updatePosition, reroute, skipWaypoint };
}

/** Shows the new state, then calls the handler: it may start another trip. */
function subscriber(session: NavigationSession, show: () => void) {
  return <K extends keyof NavigationEventMap>(
    event: K,
    handler?: Handler<K>,
  ) => {
    session.on(event, (payload) => {
      show();
      handler?.(payload);
    });
  };
}
