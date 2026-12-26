import { useMemo, useState } from 'react';
import { Copy, Navigation, Pencil, Plus, Share2, Star, Undo2 } from 'lucide-react';
import type { PlaceItem, ReverseGeocodeResult } from '@openafricamaps/sdk';
import { coordinateText, type LatLng } from '../lib/geo';
import { date, distance, duration, openingHours, time } from '../lib/format';
import { categoryLabel, DIRECTIONS, modeLabel } from '../lib/labels';
import { oam, useDataLang } from '../lib/oam';
import { openedPack } from '../lib/offline';
import { go } from '../lib/route';
import { has, service } from '../lib/service';
import { FAVORITE_MARK, isMarkTag } from '../lib/marks';
import { addToTour, favorites, goTo, leaveFrom, position, sameSpot, travelMode } from '../lib/state';
import type { NamedPoint } from '../lib/tables';
import { useAsync } from '../lib/useAsync';
import { FavoriteForm } from './FavoriteForm';
import { Badge, Button, Failure, Loading, Section, toast } from './ui';
import { tr } from '../lib/i18n';

export async function copy(text: string, done = tr('Copied', 'Copié')): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(tr(`The browser refused the copy: ${text}`, `Copie refusée par le navigateur : ${text}`));
  }
}

/** What can be done from any point of the map. */
export function PointActions({ target, placeId }: { target: NamedPoint; placeId?: string }) {
  const saved = favorites.use().find((item) => sameSpot(item, target));
  const [editing, setEditing] = useState(false);
  const keep = () => {
    favorites.set((list) => [{ ...FAVORITE_MARK, ...target, ...(placeId ? { placeId } : {}) }, ...list]);
    toast(tr('Kept on the map', 'Gardé sur la carte'));
  };
  const current = service.use();
  const byRoad = has('routing', current);
  const { latitude, longitude } = target.location;
  const share = async () => {
    const path = placeId ? `/explorer/lieu/${encodeURIComponent(placeId)}` : `/explorer/point/${latitude},${longitude}`;
    const url = `${window.location.origin}${window.location.pathname}#${path}`;
    if (navigator.share) await navigator.share({ title: target.name, url }).catch(() => undefined);
    else await copy(url, tr('Link copied', 'Lien copié'));
  };
  return (
    <div className="stack">
      {byRoad && <TimeFromMe to={target.location} />}
      {byRoad && <Button look="main" className="wide" onClick={() => { goTo(target); go('/trajet'); }}>
        <Navigation size={18} aria-hidden /> {tr('Go there', 'Y aller')}
      </Button>}
      <div className="chips">
        {byRoad && <button type="button" className="chip" onClick={() => { leaveFrom(target); go('/trajet'); }}>
          <Undo2 size={16} aria-hidden /> {tr('Leave from here', 'Partir d\'ici')}
        </button>}
        {byRoad && has('routeOptimization', current) && <button type="button" className="chip" onClick={() => toast(addToTour(target) ? tr('Added to the round', 'Ajouté à la tournée') : tr('The round is full (50 stops).', 'La tournée est pleine (50 arrêts).'))}>
          <Plus size={16} aria-hidden /> {tr('Round', 'Tournée')}
        </button>}
        <button type="button" className={saved ? 'chip chip-on' : 'chip'} aria-haspopup={saved && 'dialog'} onClick={() => (saved ? setEditing(true) : keep())}>
          {saved ? <><Pencil size={16} aria-hidden /> {tr('Edit the favorite', 'Modifier le favori')}</> : <><Star size={16} aria-hidden /> {tr('Keep', 'Garder')}</>}
        </button>
        <button type="button" className="chip" onClick={() => void share()}>
          <Share2 size={16} aria-hidden /> {tr('Share', 'Partager')}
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
      <strong>{duration(eta.data.durationSeconds)}</strong> {tr('from your position (', 'depuis votre position (')}{modeLabel(mode).toLowerCase()}, {distance(eta.data.distanceMeters)}{tr('), arriving at', '), arrivée à')} {time(eta.data.arriveAt)}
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
        {place.isOpenNow !== null && <Badge tone={place.isOpenNow ? 'good' : 'bad'}>{place.isOpenNow ? tr('Open', 'Ouvert') : tr('Closed', 'Fermé')}</Badge>}
      </div>
      <dl className="facts">
        {place.address && (<><dt>{tr('Address', 'Adresse')}</dt><dd>{place.address}</dd></>)}
        {place.geo.locality && (
          <><dt>{tr('Neighborhood', 'Quartier')}</dt><dd>{[place.geo.locality.name, place.geo.area?.name].filter(Boolean).join(', ')}</dd></>
        )}
        {place.openingHours && (
          <><dt>{tr('Hours', 'Horaires')}</dt><dd>{openingHours(place.openingHours).map((line) => <div key={line}>{line}</div>)}</dd></>
        )}
        {place.contact.phone && (<><dt>{tr('Phone', 'Téléphone')}</dt><dd><a href={`tel:${place.contact.phone.replace(/[^\d+]/g, '')}`}>{place.contact.phone}</a></dd></>)}
        {website && (<><dt>{tr('Website', 'Site')}</dt><dd><a href={website} target="_blank" rel="noreferrer">{new URL(website).hostname}</a></dd></>)}
        <dt>{tr('Updated', 'Mise à jour')}</dt><dd>{date(place.updatedAt)}</dd>
      </dl>
      {tags.length > 0 && (
        <details>
          <summary>{tr('All the details (', 'Toutes les informations (')}{tags.length})</summary>
          <dl className="facts">
            {tags.map(([key, value]) => (
              <div key={key} style={{ display: 'contents' }}><dt>{key}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          {place.osm && <p className="hint"><a href={place.osm.url} target="_blank" rel="noreferrer">{tr('See or correct on OpenStreetMap', 'Voir ou corriger sur OpenStreetMap')}</a></p>}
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
  const lang = useDataLang();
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
  if (!address.data) return <Loading text={tr('Looking for the address', 'Recherche de l\'adresse')} />;
  const { humanAddress, breadcrumb, plusCode, locality, address: street } = address.data;
  return (
    <Section title={tr('Where it is', 'Où c\'est')}>
      <p>{humanAddress}</p>
      <dl className="facts">
        {street?.road && (<><dt>{tr('Street', 'Rue')}</dt><dd>{[street.houseNumber, street.road].filter(Boolean).join(' ')}</dd></>)}
        <Landmark landmark={address.data.landmark} />
        {locality && (<><dt>{tr('Neighborhood', 'Quartier')}</dt><dd>{locality.name}</dd></>)}
        <dt>{tr('Territory', 'Territoire')}</dt>
        <dd>{[address.data.country.name, ...breadcrumb.map((area) => area.name)].filter((name, i, all) => all.indexOf(name) === i).join(' › ')}</dd>
        {road.data && (<><dt>{tr('Road', 'Route')}</dt><dd>{road.data.name}{tr(', ', ', à ')}{distance(road.data.distanceMeters)}</dd></>)}
        <dt>{tr('Plus Code', 'Code Plus')}</dt><dd><CopyValue text={plusCode.global} /></dd>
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
      <dt>{tr('Landmark', 'Repère')}</dt>
      <dd>{landmark.distanceMeters < 10 ? landmark.name : tr(`${distance(landmark.distanceMeters)}${side} of ${landmark.name}`, `à ${distance(landmark.distanceMeters)}${side} de ${landmark.name}`)}</dd>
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
    <Section title={tr('Where it is', 'Où c\'est')}>
      <dl className="facts">
        {place && (<><dt>{tr('Landmark', 'Repère')}</dt><dd>{place.name}</dd></>)}
        {locality && (<><dt>{tr('Neighborhood', 'Quartier')}</dt><dd>{locality.name}</dd></>)}
        <dt>Position</dt><dd><CopyValue text={coordinateText(point)} /></dd>
      </dl>
    </Section>
  );
}

export function CopyValue({ text }: { text: string }) {
  return (
    <button type="button" className="link" style={{ marginLeft: 0 }} onClick={() => void copy(text)}>
      {text} <Copy size={14} aria-label={tr('Copy', 'Copier')} />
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
