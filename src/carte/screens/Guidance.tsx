import { useEffect, useMemo, useRef, useState } from 'react';
import { Marker } from 'maplibre-gl';
import { LocateFixed, SkipForward, Split, Volume2, VolumeX, X } from 'lucide-react';
import { NavigationSession, type NavigationState, type Route } from '@openafricamaps/sdk';
import { ManeuverIcon } from '../components/ManeuverIcon';
import { Button, Chip, Failure, IconButton, Loading, Notice, Page } from '../components/ui';
import { along, feature, lineLength, shift, toLngLat, type LatLng } from '../lib/geo';
import { distance, duration, time } from '../lib/format';
import { maneuverText } from '../lib/labels';
import { errorText, oam, settings, useDataLang, type DataLanguage } from '../lib/oam';
import { go } from '../lib/route';
import { locate, travelMode, trip, tripOptions, type Stop } from '../lib/state';
import { theMap, useOverlay, usePins } from '../map/map';
import { tr } from '../lib/i18n';

type Source = 'gps' | 'simulation';
const TICK_MS = 400;
const SPEED_MPS: Record<string, number> = { walking: 1.4, cycling: 4.5, driving: 11, motorcycle: 10, tricycle: 8, truck: 9 };

export function Guidance() {
  const [source, setSource] = useState<Source | null>(null);
  const stops = trip.use().filter((stop) => stop.point);
  const back = () => go('/trajet');
  if (stops.length < 2) {
    return (
      <Page title="Navigation" back={back}>
        <Notice>{tr('First choose a start and a destination.', 'Choisissez d\'abord un départ et une arrivée.')}</Notice>
        <Button look="main" onClick={back}>{tr('Prepare a route', 'Préparer un trajet')}</Button>
      </Page>
    );
  }
  if (!source) {
    return (
      <Page title={tr(`To ${stops[stops.length - 1].name}`, `Vers ${stops[stops.length - 1].name}`)} back={back}>
        <Button look="main" onClick={() => setSource('gps')}><LocateFixed size={18} aria-hidden /> {tr('Leave from my position', 'Partir de ma position')}</Button>
        <Button onClick={() => setSource('simulation')}>{tr('Simulate the route', 'Simuler le trajet')}</Button>
        <p className="hint">{tr('The simulation moves a vehicle along the road, to try the navigation without moving.', 'La simulation fait avancer un véhicule sur la route, pour essayer la navigation sans bouger.')}</p>
      </Page>
    );
  }
  return <Drive key={source} source={source} stops={stops} onEnd={back} />;
}

function Drive({ source, stops, onEnd }: { source: Source; stops: Stop[]; onEnd: () => void }) {
  const { mode } = travelMode.use();
  const { avoid } = tripOptions.use();
  const { voice } = settings.use();
  const lang = useDataLang();
  const [state, setState] = useState<NavigationState | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [following, setFollowing] = useState(true);
  const [speed, setSpeed] = useState(1);
  const session = useRef<NavigationSession | null>(null);
  const simulator = useRef<Simulator | null>(null);
  const follow = useRef(true);
  const speaks = useRef(voice);
  speaks.current = voice;

  useEffect(() => {
    const simulated = source === 'simulation';
    const car = simulated ? new Simulator(SPEED_MPS[mode] ?? 10) : null;
    simulator.current = car;
    const current = new NavigationSession(oam(), {
      destination: stops[stops.length - 1].point!,
      waypoints: stops.slice(1, -1).map((stop) => stop.point!),
      mode,
      lang,
      avoid,
      ...(car ? { now: () => car.clock } : {}),
    });
    session.current = current;
    const vehicle = new Vehicle(() => follow.current);
    let watch: number | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    // Long enough to be read, then gone unless another message took its place.
    const announce = (text: string) => {
      setMessage(text);
      setTimeout(() => setMessage((shown) => (shown === text ? null : shown)), 4000);
    };

    current.on('progress', (next) => setState(next));
    current.on('announcement', ({ text }) => text && speaks.current && speak(text, lang));
    current.on('rerouting', () => setMessage(tr('Computing the route again', 'Nouveau calcul du trajet')));
    current.on('rerouted', ({ route, state: next }) => {
      announce(tr('You left the route: a new one has been computed.', 'Vous avez quitté le trajet : un nouveau a été calculé.'));
      setRoutes([...current.routes]);
      setState(next);
      car?.take(route);
    });
    current.on('waypoint', ({ index }) => {
      announce(tr(`Stop reached: ${stops[index + 1]?.name ?? ''}`, `Étape atteinte : ${stops[index + 1]?.name ?? ''}`));
      setRoutes([...current.routes]);
      if (current.route) car?.take(current.route);
    });
    current.on('arrival', (next) => {
      setState(next);
      if (timer) clearInterval(timer);
    });
    current.on('error', (error) => {
      if (error.code === 'REROUTE_FAILED') setMessage(tr('No network: the planned route is kept.', 'Pas de réseau : le trajet prévu est gardé.'));
    });

    const feed = (point: LatLng, heading: number | null, metersPerSecond: number | null) => {
      const next = current.updatePosition(point.latitude, point.longitude, heading, metersPerSecond);
      vehicle.move(next.snappedPosition && !next.isOffRoute ? next.snappedPosition : point, heading);
      setState(next);
    };

    const start = async () => {
      try {
        const origin = car ? stops[0].point! : await locate();
        if (stopped) return;
        await current.start(origin);
        if (stopped || !current.route) return;
        setRoutes([...current.routes]);
        setState(current.state);
        vehicle.move(origin, null);
        if (car) {
          car.take(current.route);
          timer = setInterval(() => {
            const { point, heading, metersPerSecond } = car.tick();
            feed(point, heading, metersPerSecond);
          }, TICK_MS);
        } else {
          watch = navigator.geolocation.watchPosition(
            ({ coords }) => feed({ latitude: coords.latitude, longitude: coords.longitude }, coords.heading, coords.speed),
            () => setMessage(tr('GPS signal lost. The navigation will resume as soon as it is back.', 'Signal GPS perdu. La navigation reprendra dès son retour.')),
            { enableHighAccuracy: true, maximumAge: 1000 },
          );
        }
      } catch (error) {
        if (!stopped) setFailure(errorText(error));
      }
    };
    void start();
    const release = keepScreenOn();
    const map = theMap();
    const onDrag = () => {
      follow.current = false;
      setFollowing(false);
    };
    map?.on('dragstart', onDrag);
    return () => {
      stopped = true;
      current.stop();
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      if (timer) clearInterval(timer);
      window.speechSynthesis?.cancel();
      release();
      vehicle.remove();
      map?.off('dragstart', onDrag);
      map?.easeTo({ pitch: 0, bearing: 0, duration: 300 });
    };
    // One session per start: the options are read when it begins.
     
  }, [source]);

  useOverlay(
    'guidance',
    useMemo(
      () => routes.map((route, index) => feature(route.geometry, { color: index === 0 ? 'primary' : 'muted', width: index === 0 ? 7 : 5 })),
      [routes],
    ),
  );
  usePins(stops.slice(1).map((stop, index) => ({ id: stop.id, point: stop.point!, text: String(index + 2), title: stop.name, tone: 'ink' as const })));

  if (failure) return <Page title="Navigation" back={onEnd}><Failure text={failure} /></Page>;
  if (!state) return <Page title="Navigation" back={onEnd}><Loading text={source === 'gps' ? tr('Looking for your position', 'Recherche de votre position') : tr('Computing the route', 'Calcul du trajet')} /></Page>;
  if (state.status === 'arrived') {
    return (
      <Page title={tr('You have arrived', 'Vous êtes arrivé')}>
        <p>{stops[stops.length - 1].name}</p>
        <Button look="main" onClick={onEnd}>{tr('Finish', 'Terminer')}</Button>
      </Page>
    );
  }

  const turn = state.nextManeuver;
  const lanes = turn?.intersections?.at(0)?.lanes;
  return (
    <div className="guide">
      <div className="guide-turn">
        {turn && <ManeuverIcon maneuver={turn} size={44} />}
        <div className="grow">
          <div className="big">{distance(state.distanceToNextManeuverMeters ?? 0)}</div>
          <div>{turn ? maneuverText(turn) : tr('Follow the road', 'Suivez la route')}</div>
          {turn?.secondary && (
            <div className="row" style={{ opacity: 0.8 }}>{tr('then', 'puis')} <ManeuverIcon maneuver={turn.secondary} size={18} /></div>
          )}
        </div>
      </div>
      {lanes && (
        <div className="lanes" aria-label={tr('Lanes', 'Voies')}>
          {lanes.map((lane, index) => <span key={index} className={lane.valid ? 'good' : ''}>{lane.indications.map((name) => LANES[name] ?? '↑').join('')}</span>)}
        </div>
      )}
      {message && <Notice tone="warn">{message}</Notice>}
      {state.isOffRoute && !message && <Notice tone="warn">{tr('You have left the route.', 'Vous avez quitté le trajet.')}</Notice>}
      <div className="row" aria-live="off">
        <span className="big">{duration(state.remainingDurationSeconds)}</span>
        <span className="hint">
          {distance(state.remainingDistanceMeters)}
          {source === 'gps' && state.etaMs && tr(` · arrival ${time(state.etaMs)}`, ` · arrivée ${time(state.etaMs)}`)}
        </span>
      </div>
      <div className="row">
        <Button look="danger" onClick={onEnd}><X size={18} aria-hidden /> {tr('Stop', 'Arrêter')}</Button>
        <IconButton label={voice ? tr('Turn the voice off', 'Couper la voix') : tr('Turn the voice on', 'Activer la voix')} onClick={() => settings.set((s) => ({ ...s, voice: !voice }))}>
          {voice ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </IconButton>
        {!following && (
          <Button onClick={() => { follow.current = true; setFollowing(true); }}><LocateFixed size={18} aria-hidden /> {tr('Recenter', 'Recentrer')}</Button>
        )}
        {state.nextStop && !state.nextStop.isDestination && (
          <Button onClick={() => {
            const next = session.current;
            if (!next) return;
            setState(next.skipWaypoint());
            setRoutes([...next.routes]);
            if (next.route) simulator.current?.take(next.route);
          }}>
            <SkipForward size={18} aria-hidden /> {tr('Skip the stop', 'Sauter l\'étape')}
          </Button>
        )}
      </div>
      {source === 'simulation' && (
        <div className="row">
          <span className="hint">Simulation</span>
          {[1, 4, 10].map((factor) => (
            <Chip key={factor} on={speed === factor} onClick={() => { setSpeed(factor); if (simulator.current) simulator.current.factor = factor; }}>×{factor}</Chip>
          ))}
          <Chip on={false} onClick={() => simulator.current?.leaveRoad()}><Split size={16} aria-hidden /> {tr('Take a wrong road', 'Se tromper de route')}</Chip>
        </div>
      )}
    </div>
  );
}

const LANES: Record<string, string> = {
  left: '←', 'slight left': '↖', 'sharp left': '↙', right: '→', 'slight right': '↗', 'sharp right': '↘', straight: '↑', uturn: '↶', none: '↑',
};

/** A vehicle that follows a route, with its own clock so that it can go faster than time. */
class Simulator {
  factor = 1;
  clock = Date.now();
  private line: Route['geometry']['coordinates'] = [];
  private driven = 0;
  private drift: number | null = null;

  constructor(private readonly speed: number) {}

  take(route: Route): void {
    this.line = route.geometry.coordinates;
    this.driven = 0;
    this.drift = null;
  }

  leaveRoad(): void {
    this.drift ??= 0;
  }

  tick(): { point: LatLng; heading: number; metersPerSecond: number } {
    const seconds = (TICK_MS / 1000) * this.factor;
    this.clock += seconds * 1000;
    this.driven = Math.min(this.driven + this.speed * seconds, lineLength(this.line));
    const { point, heading } = along(this.line, this.driven);
    if (this.drift !== null) this.drift = Math.min(150, this.drift + this.speed * seconds);
    const side = ((heading + 90) * Math.PI) / 180;
    const away = this.drift ?? 0;
    return { point: away ? shift(point, Math.sin(side) * away, Math.cos(side) * away) : point, heading, metersPerSecond: this.speed };
  }
}

/** The arrow on the map, and the camera behind it. */
class Vehicle {
  private readonly marker: Marker;
  private heading = 0;
  private shown = false;

  constructor(private readonly isFollowed: () => boolean) {
    const element = document.createElement('div');
    element.className = 'vehicle';
    element.innerHTML =
      '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 1 19 20 11 16 3 20Z" fill="#241C19" stroke="#fff" stroke-width="1.5"/></svg>';
    this.marker = new Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map' });
  }

  move(point: LatLng, heading: number | null): void {
    const map = theMap();
    if (!map) return;
    if (heading !== null) this.heading = heading;
    this.marker.setLngLat(toLngLat(point)).setRotation(this.heading);
    if (!this.shown) this.marker.addTo(map);
    this.shown = true;
    if (this.isFollowed()) {
      map.easeTo({ center: toLngLat(point), bearing: this.heading, pitch: 45, zoom: 16.5, duration: TICK_MS, easing: (t) => t });
    }
  }

  remove(): void {
    this.marker.remove();
  }
}

const VOICES: Record<DataLanguage, string> = { fr: 'fr-FR', en: 'en-GB', pt: 'pt-PT', ar: 'ar', sw: 'sw' };

function speak(text: string, lang: DataLanguage): void {
  if (!window.speechSynthesis) return;
  const words = new SpeechSynthesisUtterance(text);
  words.lang = VOICES[lang];
  window.speechSynthesis.speak(words);
}

function keepScreenOn(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const ask = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then(
      (granted) => {
        if (over) void granted.release();
        else lock = granted;
      },
      () => undefined,
    );
  };
  ask();
  document.addEventListener('visibilitychange', ask);
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}
