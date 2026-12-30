import { useEffect, useMemo, useState } from 'react';
import { Navigation, Plus, Share2 } from 'lucide-react';
import type { AvoidFeature, Route, TransportMode } from '@openafricamaps/sdk';
import { FoundRow } from '../components/FoundRow';
import { ManeuverIcon } from '../components/ManeuverIcon';
import { copy } from '../components/PointCard';
import { PrefillButton } from '../components/PrefillButton';
import { EXAMPLE_TRIP } from '../lib/examples';
import { StopList } from '../components/StopList';
import { Badge, Button, Chip, Failure, FallbackNotice, Field, Loading, ModePicker, Notice, Page, Section, Switch } from '../components/ui';
import { boundsOf, feature, parseCoordinates, toLngLat, type LatLng } from '../lib/geo';
import { distance, duration, time } from '../lib/format';
import { categoryLabel, maneuverText, MODES } from '../lib/labels';
import { dataLang, oam } from '../lib/oam';
import { openedPack } from '../lib/offline';
import { addressOf, go, useRoute } from '../lib/route';
import { fromPlace } from '../lib/search';
import { has, modesOf, service } from '../lib/service';
import { MAX_STOPS, newStop, travelMode, trip, tripOptions, type Stop } from '../lib/state';
import { thin } from '../lib/tables';
import { useAsync } from '../lib/useAsync';
import { showBounds, showPoint, useMapClick, useOverlay, usePins } from '../map/map';
import { tr } from '../lib/i18n';

const AVOID: Array<{ id: AvoidFeature; label: string }> = [
  { id: 'unpaved', label: tr('Dirt roads', 'Pistes') }, { id: 'highways', label: tr('Main roads', 'Grands axes') },
  { id: 'ferries', label: tr('Ferries', 'Bacs') }, { id: 'tolls', label: tr('Tolls', 'Péages') },
];
const ON_THE_WAY = ['station-service', 'pharmacie', 'restaurant-alimentation', 'garage-reparation', 'banque-transfert', 'boulangerie-patisserie'];
const MAX_ROUTE_POINTS = 1000;

export function Trip() {
  const stops = trip.use();
  const { mode } = travelMode.use();
  const guided = has('navigation', service.use());
  const { avoid, departure } = tripOptions.use();
  const offline = openedPack.use();
  const [chosen, setChosen] = useState(0);
  useSharedTrip();

  const points = stops.flatMap((stop) => (stop.point ? [stop.point] : []));
  const complete = points.length === stops.length;
  const key = JSON.stringify([points, mode, avoid, departure]);

  const answer = useAsync(
    complete && !offline ? () => computeTrip(points, mode, avoid, departure) : null,
    [complete, key, offline],
  );
  const routes = complete ? (answer.data?.routes ?? []) : [];
  const route = routes[chosen] ?? routes[0];

  useEffect(() => {
    setChosen(0);
    if (answer.data) showBounds(boundsOf(answer.data.routes.map((item) => item.geometry)));
  }, [answer.data]);

  const setStops = (next: Stop[]) => trip.set(next);
  const place = (point: LatLng) => {
    const free = stops.findIndex((stop) => !stop.point);
    const index = free === -1 ? stops.length - 1 : free;
    trip.set(stops.map((stop, i) => (i === index ? { ...stop, point, name: tr('Point on the map', 'Point sur la carte') } : stop)));
    void nameStop(stops[index].id, point);
  };
  useMapClick(place);
  usePins(
    stops.flatMap((stop, index) =>
      stop.point ? [{ id: stop.id, point: stop.point, text: String(index + 1), title: stop.name, tone: 'ink' as const }] : [],
    ),
    (id, point) => {
      trip.set((all) => all.map((stop) => (stop.id === id ? { ...stop, point, name: tr('Point on the map', 'Point sur la carte') } : stop)));
      void nameStop(id, point);
    },
  );
  useOverlay(
    'routes',
    useMemo(
      () => [
        ...routes.flatMap((item, index) =>
          item === route ? [] : [feature(item.geometry, { color: 'muted', width: 5, opacity: 0.7, id: String(index) })],
        ),
        ...(route ? [feature(route.geometry, { color: 'primary', width: 6 })] : []),
      ],
       
      [answer.data, route, complete],
    ),
    (index) => setChosen(Number(index)),
  );

  const share = () => {
    const path = stops.map((stop) => `${stop.point!.latitude.toFixed(6)},${stop.point!.longitude.toFixed(6)}`).join(';');
    void copy(`${window.location.origin}${addressOf(`/trajet#par=${path}&mode=${mode}`)}`, tr('Link of the route copied', 'Lien du trajet copié'));
  };

  return (
    <Page title={tr('Route', 'Trajet')}>
      <ModePicker value={mode} onChange={(next) => travelMode.set({ mode: next })} />
      <StopList stops={stops} onChange={setStops} />
      <div className="row">
        <Button disabled={stops.length >= MAX_STOPS} onClick={() => setStops([...stops.slice(0, -1), newStop(), ...stops.slice(-1)])}>
          <Plus size={18} aria-hidden /> {tr('Stop', 'Étape')}
        </Button>
        {points.length > 0 && <Button look="plain" onClick={() => setStops([newStop(), newStop()])}>{tr('Clear all', 'Tout effacer')}</Button>}
        {points.length === 0 && <PrefillButton onClick={() => setStops(EXAMPLE_TRIP.map(({ name, point }) => newStop(name, point)))} />}
      </div>
      <details>
        <summary>Options{avoid.length + (departure ? 1 : 0) > 0 && ` (${avoid.length + (departure ? 1 : 0)})`}</summary>
        <div className="stack">
          <div className="field">
            <span className="field-label" id="avoid">{tr('Avoid', 'Éviter')}</span>
            <div className="chips" role="group" aria-labelledby="avoid">
              {AVOID.map(({ id, label }) => (
                <Chip
                  key={id} on={avoid.includes(id)}
                  onClick={() => tripOptions.set((o) => ({ ...o, avoid: avoid.includes(id) ? avoid.filter((item) => item !== id) : [...avoid, id] }))}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>
          <Field label={tr('Leave at', 'Partir à')} hint={tr('Leave it empty to go now.', 'Laissez vide pour partir maintenant.')}>
            <input type="datetime-local" value={departure} onChange={(event) => tripOptions.set((o) => ({ ...o, departure: event.target.value }))} />
          </Field>
        </div>
      </details>

      {offline && <Notice tone="warn">{tr('Routes need the service. The downloaded map lets you search and find your way.', 'Les trajets ont besoin du service. La carte téléchargée permet de chercher et de se repérer.')}</Notice>}
      {!complete && !offline && <p className="hint">{tr('Look for a place, or tap the map to put the start, then the destination.', 'Cherchez un lieu, ou touchez la carte pour placer le départ puis l\'arrivée.')}</p>}
      {answer.error && <Failure text={answer.error} retry={answer.reload} />}
      {answer.loading && <Loading text={tr('Computing the route', 'Calcul du trajet')} />}
      {answer.data && route && !answer.loading && (
        <>
          <FallbackNotice fallback={answer.data.fallback} />
          <div className="stack">
            {routes.map((item, index) => (
              <button key={index} type="button" className="option" aria-pressed={item === route} onClick={() => setChosen(index)}>
                <span className="grow">
                  <span className="big">{duration(item.durationSeconds)}</span>{' '}
                  <span className="hint">{distance(item.distanceMeters)}</span>
                  <span className="subtitle">{mainStreets(item) || modeName(mode)}</span>
                </span>
                {index === 0 && answer.data?.arriveAt && <span className="hint">{tr('Arrival', 'Arrivée')} {time(answer.data.arriveAt)}</span>}
              </button>
            ))}
          </div>
          <div className="row">
            {guided && <Button look="main" className="grow" onClick={() => go('/navigation')}><Navigation size={18} aria-hidden /> {tr('Start', 'Démarrer')}</Button>}
            <Button onClick={share}><Share2 size={18} aria-hidden /> {tr('Link', 'Lien')}</Button>
          </div>
          <OnTheWay route={route} />
          <Steps route={route} stops={stops} />
        </>
      )}
    </Page>
  );
}

async function computeTrip(points: LatLng[], mode: TransportMode, avoid: AvoidFeature[], departure: string) {
  const [from, to] = [points[0], points[points.length - 1]];
  const via = points.slice(1, -1);
  const departAt = departure ? new Date(departure).toISOString() : undefined;
  const [directions, eta] = await Promise.all([
    oam().directions({ from, to, via, mode, avoid, alternatives: via.length === 0, departureTime: departAt }),
    via.length === 0 ? oam().eta({ from, to, mode, avoid, departAt }) : null,
  ]);
  const { routes } = directions.data;
  const start = departAt ? Date.parse(departAt) : Date.now();
  return {
    routes,
    fallback: directions.meta.modeFallback,
    arriveAt: eta?.data.arriveAt ?? start + (routes[0]?.durationSeconds ?? 0) * 1000,
  };
}

async function nameStop(id: string, point: LatLng): Promise<void> {
  try {
    const { data } = await oam().reverse(point, { lang: dataLang() });
    trip.set((stops) => stops.map((stop) => (stop.id === id && stop.point === point ? { ...stop, name: data.humanAddress } : stop)));
  } catch {
    // The trip only needs the position: the generic name stays.
  }
}

/** Opens a trip from a shared link: "/carte/trajet#par=lat,lng;lat,lng&mode=driving". */
function useSharedTrip(): void {
  const { detail } = useRoute();
  const query = new URLSearchParams(detail);
  const path = query.get('par');
  const mode = MODES.find((item) => item.id === query.get('mode'))?.id;
  useEffect(() => {
    if (!path) return;
    const points = path.split(';').flatMap((text) => parseCoordinates(text) ?? []);
    if (points.length < 2) return;
    const stops = points.slice(0, MAX_STOPS).map((point) => newStop(tr('Point on the map', 'Point sur la carte'), point));
    trip.set(stops);
    if (mode && modesOf(service.get()).some((item) => item.id === mode)) travelMode.set({ mode });
    stops.forEach((stop) => void nameStop(stop.id, stop.point!));
    go('/trajet', { replace: true });
  }, [path, mode]);
}

const modeName = (mode: TransportMode) => MODES.find((item) => item.id === mode)?.label;

function mainStreets(route: Route): string {
  const lengths = new Map<string, number>();
  for (const leg of route.legs) {
    leg.maneuvers.forEach((maneuver, index) => {
      const next = leg.maneuvers[index + 1];
      if (maneuver.streetName && next) lengths.set(maneuver.streetName, (lengths.get(maneuver.streetName) ?? 0) + next.distanceMeters);
    });
  }
  const names = [...lengths].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name);
  return names.length ? tr(`Via ${names.join(', ')}`, `Par ${names.join(', ')}`) : '';
}

function Steps({ route, stops }: { route: Route; stops: Stop[] }) {
  return (
    <details className="section">
      <summary>{tr('Steps of the route', 'Étapes du trajet')}</summary>
      {route.legs.map((leg, legIndex) => (
        <div key={legIndex}>
          {route.legs.length > 1 && <h3>{tr('To', 'Vers')} {stops[legIndex + 1]?.name}</h3>}
          <ol className="steps">
            {leg.maneuvers.map((maneuver, index) => (
              <li key={index}>
                <ManeuverIcon maneuver={maneuver} />
                <button type="button" className="link" style={{ margin: 0, textAlign: 'left', textDecoration: 'none' }} onClick={() => showPoint(maneuver.location, 17)}>
                  {maneuverText(maneuver)}
                </button>
                {/* The service gives the distance driven to reach the manoeuvre. */}
                <span className="hint">{maneuver.distanceMeters > 0 && distance(maneuver.distanceMeters)}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </details>
  );
}

function OnTheWay({ route }: { route: Route }) {
  const [category, setCategory] = useState<string | null>(null);
  const [openNow, setOpenNow] = useState(false);
  const places = useAsync(
    category
      ? () =>
          oam()
            .placesAlongRoute({ coordinates: thin(route.geometry.coordinates, MAX_ROUTE_POINTS), category, bufferMeters: 300, openNow: openNow || undefined, limit: 20 })
            .then((answer) => answer.data)
      : null,
    [category, route, openNow],
  );
  useOverlay(
    'on-the-way',
    useMemo(
      () => (places.data ?? []).map((place) => feature({ type: 'Point', coordinates: toLngLat(place.location) }, { color: 'ink', radius: 6, label: place.name })),
      [places.data],
    ),
  );
  const addStop = (name: string, point: LatLng) => trip.set((stops) => [...stops.slice(0, -1), newStop(name, point), ...stops.slice(-1)]);
  return (
    <Section title={tr('On the way', 'Sur le chemin')}>
      <div className="chips">
        {ON_THE_WAY.map((slug) => (
          <Chip key={slug} on={slug === category} onClick={() => setCategory(slug === category ? null : slug)}>{categoryLabel(slug)}</Chip>
        ))}
      </div>
      {category && <Switch checked={openNow} onChange={setOpenNow}>{tr('Open now', 'Ouvert maintenant')}</Switch>}
      {places.error && <Failure text={places.error} retry={places.reload} />}
      {places.loading && <Loading />}
      {category && places.data && !places.loading && (
        places.data.length === 0 ? (
          <Notice>{tr('Nothing within 300 m of this route.', 'Rien à moins de 300 m de ce trajet.')}</Notice>
        ) : (
          <>
            <p className="hint">{tr('Tap a place to add it to the route.', 'Touchez un lieu pour l\'ajouter au trajet.')}</p>
            <ul className="list">
              {places.data.map((item) => {
                const found = fromPlace(item);
                return (
                  <FoundRow
                    key={item.id} title={found.title} subtitle={found.subtitle} category={found.category} meters={item.distanceMeters}
                    aside={item.isOpenNow !== null && <Badge tone={item.isOpenNow ? 'good' : 'neutral'}>{item.isOpenNow ? tr('Open', 'Ouvert') : tr('Closed', 'Fermé')}</Badge>}
                    onClick={() => addStop(item.name, item.location)}
                  />
                );
              })}
            </ul>
          </>
        )
      )}
    </Section>
  );
}
