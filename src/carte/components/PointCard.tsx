import { useMemo, useState } from 'react';
import { Copy, Navigation, Pencil, Plus, Share2, Star, Undo2 } from 'lucide-react';
import type { PlaceItem, ReverseGeocodeResult } from '@openafricamaps/sdk';
import { coordinateText, type LatLng } from '../lib/geo';
import { date, distance, duration, openingHours, time } from '../lib/format';
import { categoryLabel, DIRECTIONS, modeLabel } from '../lib/labels';
import { oam, settings } from '../lib/oam';
import { openedPack } from '../lib/offline';
import { go } from '../lib/route';
import { has, service } from '../lib/service';
import { FAVORITE_MARK, isMarkTag } from '../lib/marks';
import { addToTour, favorites, goTo, leaveFrom, position, sameSpot, travelMode } from '../lib/state';
import type { NamedPoint } from '../lib/tables';
import { useAsync } from '../lib/useAsync';
import { FavoriteForm } from './FavoriteForm';
import { Badge, Button, Failure, Loading, Section, toast } from './ui';

export async function copy(text: string, done = 'Copié'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(`Copie refusée par le navigateur : ${text}`);
  }
}

/** What can be done from any point of the map. */
export function PointActions({ target, placeId }: { target: NamedPoint; placeId?: string }) {
  const saved = favorites.use().find((item) => sameSpot(item, target));
  const [editing, setEditing] = useState(false);
  const keep = () => {
    favorites.set((list) => [{ ...FAVORITE_MARK, ...target, ...(placeId ? { placeId } : {}) }, ...list]);
    toast('Gardé sur la carte');
  };
  const current = service.use();
  const byRoad = has('routing', current);
  const { latitude, longitude } = target.location;
  const share = async () => {
    const path = placeId ? `/explorer/lieu/${encodeURIComponent(placeId)}` : `/explorer/point/${latitude},${longitude}`;
    const url = `${window.location.origin}${window.location.pathname}#${path}`;
    if (navigator.share) await navigator.share({ title: target.name, url }).catch(() => undefined);
    else await copy(url, 'Lien copié');
  };
  return (
    <div className="stack">
      {byRoad && <TimeFromMe to={target.location} />}
      {byRoad && <Button look="main" className="wide" onClick={() => { goTo(target); go('/trajet'); }}>
        <Navigation size={18} aria-hidden /> Y aller
      </Button>}
      <div className="chips">
        {byRoad && <button type="button" className="chip" onClick={() => { leaveFrom(target); go('/trajet'); }}>
          <Undo2 size={16} aria-hidden /> Partir d'ici
        </button>}
        {byRoad && has('routeOptimization', current) && <button type="button" className="chip" onClick={() => toast(addToTour(target) ? 'Ajouté à la tournée' : 'La tournée est pleine (50 arrêts).')}>
          <Plus size={16} aria-hidden /> Tournée
        </button>}
        <button type="button" className={saved ? 'chip chip-on' : 'chip'} aria-haspopup={saved && 'dialog'} onClick={() => (saved ? setEditing(true) : keep())}>
          {saved ? <><Pencil size={16} aria-hidden /> Modifier le favori</> : <><Star size={16} aria-hidden /> Garder</>}
        </button>
        <button type="button" className="chip" onClick={() => void share()}>
          <Share2 size={16} aria-hidden /> Partager
        </button>
      </div>
      {editing && saved && <FavoriteForm favorite={saved} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Only once the person has shown where they are: the position is never asked here. */
function TimeFromMe({ to }: { to: LatLng }) {
  const here = position.use()?.point;
  const { mode } = travelMode.use();
  const offline = openedPack.use();
  const eta = useAsync(
    here && !offline ? () => oam().eta({ from: here, to, mode }).then((answer) => answer.data) : null,
    [here, to.latitude, to.longitude, mode, offline],
  );
  // Without a road between the two there is nothing useful to say.
  if (!eta.data || eta.loading) return null;
  return (
    <p>
      <strong>{duration(eta.data.durationSeconds)}</strong> depuis votre position ({modeLabel(mode).toLowerCase()}, {distance(eta.data.distanceMeters)}), arrivée à {time(eta.data.arriveAt)}
    </p>
  );
}

export function PlaceFacts({ place }: { place: PlaceItem }) {
  const website = safeLink(place.contact.website);
  const tags = Object.entries(place.tags).filter(([key]) => !isMarkTag(key));
  return (
    <>
      <div className="row">
        <span className="hint">{categoryLabel(place.category?.slug, place.category?.name)}</span>
        {place.isOpenNow !== null && <Badge tone={place.isOpenNow ? 'good' : 'bad'}>{place.isOpenNow ? 'Ouvert' : 'Fermé'}</Badge>}
      </div>
      <dl className="facts">
        {place.address && (<><dt>Adresse</dt><dd>{place.address}</dd></>)}
        {place.geo.locality && (
          <><dt>Quartier</dt><dd>{[place.geo.locality.name, place.geo.area?.name].filter(Boolean).join(', ')}</dd></>
        )}
        {place.openingHours && (
          <><dt>Horaires</dt><dd>{openingHours(place.openingHours).map((line) => <div key={line}>{line}</div>)}</dd></>
        )}
        {place.contact.phone && (<><dt>Téléphone</dt><dd><a href={`tel:${place.contact.phone.replace(/[^\d+]/g, '')}`}>{place.contact.phone}</a></dd></>)}
        {website && (<><dt>Site</dt><dd><a href={website} target="_blank" rel="noreferrer">{new URL(website).hostname}</a></dd></>)}
        <dt>Mise à jour</dt><dd>{date(place.updatedAt)}</dd>
      </dl>
      {tags.length > 0 && (
        <details>
          <summary>Toutes les informations ({tags.length})</summary>
          <dl className="facts">
            {tags.map(([key, value]) => (
              <div key={key} style={{ display: 'contents' }}><dt>{key}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          {place.osm && <p className="hint"><a href={place.osm.url} target="_blank" rel="noreferrer">Voir ou corriger sur OpenStreetMap</a></p>}
        </details>
      )}
    </>
  );
}

/** The spoken-style address of a point, its areas, its code and the nearest road. */
export function Whereabouts({ point }: { point: LatLng }) {
  const offline = openedPack.use();
  return offline ? <OfflineWhereabouts point={point} /> : <OnlineWhereabouts point={point} />;
}

function OnlineWhereabouts({ point }: { point: LatLng }) {
  const { lang } = settings.use();
  const { mode } = travelMode.use();
  const address = useAsync(
    () => oam().reverse(point, { detail: 'address', lang }).then((answer) => answer.data),
    [point.latitude, point.longitude, lang],
  );
  const byRoad = has('routing', service.use());
  const road = useAsync(
    !byRoad ? null : () => oam().nearest(point, { number: 5, mode }).then(({ data }) => data.points.find((item) => item.name) ?? null),
    [point.latitude, point.longitude, mode, byRoad],
  );
  if (address.error) return <Failure text={address.error} retry={address.reload} />;
  if (!address.data) return <Loading text="Recherche de l'adresse" />;
  const { humanAddress, breadcrumb, plusCode, locality, address: street } = address.data;
  return (
    <Section title="Où c'est">
      <p>{humanAddress}</p>
      <dl className="facts">
        {street?.road && (<><dt>Rue</dt><dd>{[street.houseNumber, street.road].filter(Boolean).join(' ')}</dd></>)}
        <Landmark landmark={address.data.landmark} />
        {locality && (<><dt>Quartier</dt><dd>{locality.name}</dd></>)}
        <dt>Territoire</dt>
        <dd>{[address.data.country.name, ...breadcrumb.map((area) => area.name)].filter((name, i, all) => all.indexOf(name) === i).join(' › ')}</dd>
        {road.data && (<><dt>Route</dt><dd>{road.data.name}, à {distance(road.data.distanceMeters)}</dd></>)}
        <dt>Code Plus</dt><dd><CopyValue text={plusCode.global} /></dd>
        <dt>Position</dt><dd><CopyValue text={coordinateText(point)} /></dd>
      </dl>
    </Section>
  );
}

function Landmark({ landmark }: { landmark: ReverseGeocodeResult['landmark'] }) {
  if (!landmark) return null;
  const side = landmark.direction ? ` ${DIRECTIONS[landmark.direction]}` : '';
  return (
    <>
      <dt>Repère</dt>
      <dd>{landmark.distanceMeters < 10 ? landmark.name : `à ${distance(landmark.distanceMeters)}${side} de ${landmark.name}`}</dd>
    </>
  );
}

function OfflineWhereabouts({ point }: { point: LatLng }) {
  const search = openedPack.use()?.search;
  const [place, locality] = useMemo(() => {
    if (!search) return [];
    return [
      search.nearby(point, { radiusMeters: 500, limit: 1 })[0],
      search.nearby(point, { kind: 'locality', radiusMeters: 5000, limit: 1 })[0],
    ];
  }, [search, point]);
  return (
    <Section title="Où c'est">
      <dl className="facts">
        {place && (<><dt>Repère</dt><dd>{place.name}</dd></>)}
        {locality && (<><dt>Quartier</dt><dd>{locality.name}</dd></>)}
        <dt>Position</dt><dd><CopyValue text={coordinateText(point)} /></dd>
      </dl>
    </Section>
  );
}

export function CopyValue({ text }: { text: string }) {
  return (
    <button type="button" className="link" style={{ marginLeft: 0 }} onClick={() => void copy(text)}>
      {text} <Copy size={14} aria-label="Copier" />
    </button>
  );
}

function safeLink(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.includes('://') ? url : `https://${url}`);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
