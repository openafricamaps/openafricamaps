import { useMemo, useState } from 'react';
import type { PlaceItem } from '@openafricamaps/sdk';
import { FoundRow } from '../components/FoundRow';
import { PlaceFacts, PointActions, Whereabouts } from '../components/PointCard';
import { SearchField } from '../components/SearchField';
import { Badge, Button, Chip, Failure, Loading, Notice, Page, Section } from '../components/ui';
import { boundsOfPoints, feature, meters, parseCoordinates, toLngLat, type LatLng } from '../lib/geo';
import { number, plural } from '../lib/format';
import { categoryIcon, categoryLabel } from '../lib/labels';
import { addressScope, countryFilter, errorText, oam } from '../lib/oam';
import { openedPack } from '../lib/offline';
import { go, useRoute } from '../lib/route';
import { mainGroup, nearestFirst } from '../lib/nearest';
import { fromAddress, fromOffline, fromPlace, LOOKUP_LIMIT, type Found } from '../lib/search';
import { byGroup, type Mark } from '../lib/marks';
import { sharedPlaces } from '../lib/shared-places';
import { favorites, position, sameSpot } from '../lib/state';
import { useAsync } from '../lib/useAsync';
import type { NamedPoint } from '../lib/tables';
import { isVisible, mapCenter, mapBounds, showBounds, showPoint, useMapClick, useOverlay, usePins } from '../map/map';
import { tr } from '../lib/i18n';

interface Results {
  title: string;
  items: Array<Found & { open?: boolean | null; meters?: number }>;
  total?: number;
  /** Asks for the next page; absent on the last one. */
  more?: () => Promise<Results>;
}

export function Explorer() {
  const { parts } = useRoute();
  const [results, setResults] = useState<Results | null>(null);
  const [name, setName] = useState('');
  const [, view, value] = parts;

  const open = (found: Found) => {
    setName(found.title);
    if (found.placeId && !openedPack.get()) go(`/explorer/lieu/${encodeURIComponent(found.placeId)}`);
    else go(`/explorer/point/${found.point.latitude},${found.point.longitude}`);
  };
  useMapClick((point) => {
    setName('');
    go(`/explorer/point/${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`);
  });
  useOverlay(
    'results',
    useMemo(
      () =>
        (results?.items ?? []).map((item, index) =>
          feature({ type: 'Point', coordinates: toLngLat(item.point) }, { id: String(index), label: item.title }),
        ),
      [results],
    ),
    (index) => results?.items[Number(index)] && open(results.items[Number(index)]),
  );

  const back = () => go('/explorer');
  if (view === 'lieu' && value) return <Place key={value} id={value} back={back} />;
  const point = view === 'point' && value ? parseCoordinates(value) : null;
  if (point) return <Point key={value} point={point} name={name} back={back} />;
  return <Finder results={results} setResults={setResults} open={open} />;
}

function Finder({ results, setResults, open }: { results: Results | null; setResults: (results: Results | null) => void; open: (found: Found) => void }) {
  const [category, setCategory] = useState<string | null>(null);
  const [openNow, setOpenNow] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offline = openedPack.use();
  const saved = favorites.use();
  const shared = sharedPlaces.use();
  const categories = useAsync(offline ? null : () => oam().categories().then((answer) => answer.data), [offline]);

  const run = async (load: () => Promise<Results>, keepView = false) => {
    setBusy(true);
    setError(null);
    try {
      const found = await load();
      setResults(found);
      if (!keepView && found.items.length) showBounds(boundsOfPoints(mainGroup(found.items.map((item) => item.point), mapCenter())));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const byCategory = (slug: string | null, onlyOpen: boolean, area?: 'view') => {
    setCategory(slug);
    setOpenNow(onlyOpen);
    setText('');
    if (!slug && !onlyOpen && !area) return setResults(null);
    void run(() => findPlaces({ category: slug, openNow: onlyOpen, inView: area === 'view' }), area === 'view');
  };
  const byText = (query: string) => {
    setText(query);
    setCategory(null);
    void run(() => findText(query));
  };

  return (
    <Page title={tr('Explore', 'Explorer')}>
      <SearchField
        label={tr('Search', 'Rechercher')} placeholder={tr('Neighborhood, street, pharmacy…', 'Quartier, rue, pharmacie…')} value={text} onPick={open} onSubmit={byText}
        onClear={() => { setText(''); setResults(null); }}
      />
      <div className="chips chips-slide">
        {!offline && <Chip on={openNow} onClick={() => byCategory(category, !openNow)}>{tr('Open now', 'Ouvert maintenant')}</Chip>}
        {(offline ? OFFLINE_CATEGORIES : (categories.data ?? []).map((item) => item.slug)).map((slug) => {
          const Icon = categoryIcon(slug);
          return (
            <Chip key={slug} on={slug === category} onClick={() => byCategory(slug === category ? null : slug, openNow)}>
              <Icon size={16} aria-hidden /> {categoryLabel(slug, categories.data?.find((item) => item.slug === slug)?.name)}
            </Chip>
          );
        })}
      </div>
      {categories.error && <Failure text={categories.error} retry={categories.reload} />}
      {error && <Failure text={error} />}
      {busy && <Loading text={tr('Search', 'Recherche')} />}
      {results && !busy && (
        <Section
          title={results.title}
          actions={!offline && <Button look="plain" onClick={() => byCategory(category, openNow, 'view')}>{tr('Search here', 'Chercher ici')}</Button>}
        >
          {results.items.length === 0 ? (
            <Notice>{tr('No result here. Move the map, then tap “Search here”.', 'Aucun résultat ici. Déplacez la carte, puis touchez « Chercher ici ».')}</Notice>
          ) : (
            <ul className="list">
              {results.items.map((item, index) => (
                <FoundRow
                  key={`${item.key}-${index}`} title={item.title} subtitle={item.subtitle} category={item.category} meters={item.meters} onClick={() => open(item)}
                  aside={typeof item.open === 'boolean' && <Badge tone={item.open ? 'good' : 'neutral'}>{item.open ? tr('Open', 'Ouvert') : tr('Closed', 'Fermé')}</Badge>}
                />
              ))}
            </ul>
          )}
          {results.more && <Button onClick={() => void run(results.more!, true)}>{tr('Show more', 'Afficher la suite')}</Button>}
        </Section>
      )}
      {!results && !busy && (
        <>
          <Section title={tr('Favorites', 'Favoris')}>
            {saved.length === 0 && <p className="hint">{tr('Tap the map, then “Keep”: the point stays on the map and in this list, with the color and the icon you choose.', 'Touchez la carte, puis « Garder » : le point reste sur la carte et dans cette liste, avec la couleur et l\'icône de votre choix.')}</p>}
            <MarkList items={saved.map((item) => ({ ...item, key: `${item.location.latitude},${item.location.longitude}` }))} usual={tr('Favorite', 'Favori')} open={open} />
          </Section>
          {shared.length > 0 && (
            <Section title={tr('Added places', 'Lieux ajoutés')}>
              <MarkList items={shared.map((place) => ({ ...place, key: place.id, placeId: place.id }))} usual={tr('Added place', 'Lieu ajouté')} open={open} />
            </Section>
          )}
        </>
      )}
    </Page>
  );
}

const LISTED = 30;

function MarkList({ items, usual, open }: { items: Array<NamedPoint & Mark & { key: string; placeId?: string }>; usual: string; open: (found: Found) => void }) {
  const [all, setAll] = useState(false);
  const sorted = byGroup(items, (item) => item.group).flatMap((group) => group.items);
  return (
    <>
      <ul className="list">
        {(all ? sorted : sorted.slice(0, LISTED)).map((item) => (
          <FoundRow
            key={item.key} title={item.name} subtitle={item.group || usual} mark={item}
            onClick={() => open({ key: item.key, title: item.name, subtitle: '', point: item.location, placeId: item.placeId })}
          />
        ))}
      </ul>
      {!all && sorted.length > LISTED && <Button onClick={() => setAll(true)}>{tr(`Show all ${number(sorted.length)}`, `Afficher les ${number(sorted.length)}`)}</Button>}
    </>
  );
}

const OFFLINE_CATEGORIES = [
  'pharmacie', 'sante-clinique', 'station-service', 'banque-transfert', 'marche-commerce', 'restaurant-alimentation',
  'boutique-kiosque', 'garage-reparation', 'education-ecole', 'lieu-de-culte',
];

const toResult = (place: PlaceItem) => ({ ...fromPlace(place), open: place.isOpenNow, meters: place.distanceMeters });

async function findPlaces(filter: { category: string | null; openNow: boolean; inView: boolean; cursor?: string }, before: Results['items'] = []): Promise<Results> {
  const near = position.get()?.point ?? mapCenter();
  const title = categoryLabel(filter.category, tr('Places', 'Lieux'));
  const offline = openedPack.get();
  if (offline) {
    const center = mapCenter();
    const found = offline.search?.nearby(center, { category: filter.category ?? undefined, limit: 50 }) ?? [];
    return { title, items: found.map((entry) => ({ ...fromOffline(entry), meters: meters(center, { latitude: entry.lat, longitude: entry.lng }) })) };
  }
  const bbox = filter.inView ? mapBounds() : null;
  const { data, meta } = await oam().places({
    country: countryFilter(),
    category: filter.category ?? undefined,
    openNow: filter.openNow || undefined,
    ...(bbox ? { bbox } : { near, radiusMeters: 5000 }),
    limit: 30,
    cursor: filter.cursor,
  });
  const items = [...before, ...data.map(toResult)];
  const { nextCursor } = meta;
  return { title, items, ...(nextCursor ? { more: () => findPlaces({ ...filter, cursor: nextCursor }, items) } : {}) };
}

async function findText(query: string): Promise<Results> {
  const near = mapCenter();
  const offline = openedPack.get();
  if (offline) return { title: tr(`“${query}”`, `« ${query} »`), items: offline.search?.search(query, near, 30).map(fromOffline) ?? [] };
  const { data } = await oam().search({ q: query, near, ...addressScope(), limit: LOOKUP_LIMIT });
  const places = data.places.map(toResult);
  const known = new Set(places.map((item) => item.placeId));
  const addresses = nearestFirst(data.addresses.flatMap(fromAddress), near)
    .filter((item) => !item.placeId || !known.has(item.placeId))
    .map((item) => ({ ...item, meters: meters(item.point, near) }));
  const items = [...places, ...addresses];
  return { title: tr(`“${query}”: ${items.length ? plural(items.length, 'result') : 'no result'}`, `« ${query} » : ${items.length ? plural(items.length, 'résultat') : 'aucun résultat'}`), items };
}

function Place({ id, back }: { id: string; back: () => void }) {
  const place = useAsync(
    () =>
      oam().place(id).then(({ data }) => {
        showPoint(data.location);
        return data;
      }),
    [id],
  );
  usePins(place.data ? [{ id, point: place.data.location, title: place.data.name }] : []);
  if (place.error) return <Page title={tr('Place', 'Lieu')} back={back}><Failure text={place.error} retry={place.reload} /></Page>;
  if (!place.data) return <Page title={tr('Place', 'Lieu')} back={back}><Loading /></Page>;
  return (
    <Page title={place.data.name} back={back}>
      <PlaceFacts place={place.data} />
      <PointActions target={{ name: place.data.name, location: place.data.location }} placeId={place.data.id} />
      <Whereabouts point={place.data.location} />
    </Page>
  );
}

function Point({ point, name, back }: { point: LatLng; name: string; back: () => void }) {
  const kept = favorites.use().find((item) => sameSpot(item, { name, location: point }));
  const title = kept?.name || name || tr('Chosen point', 'Point choisi');
  usePins([{ id: 'point', point, title }]);
  const around = useAsync(
    openedPack.get() ? null : () => oam().places({ near: point, radiusMeters: 500, limit: 8 }).then(({ data }) => data.map(toResult)),
    [point.latitude, point.longitude],
  );
  // A search result, a favourite or a shared link may be far from the visible part of the map.
  useAsync(name || !isVisible(point) ? async () => showPoint(point) : null, [name]);
  return (
    <Page title={title} back={back}>
      <Whereabouts point={point} />
      <PointActions target={{ name: kept?.name || name || `Point ${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`, location: point }} />
      {!!around.data?.length && (
        <Section title={tr(`${plural(around.data.length, 'place')} nearby`, `${plural(around.data.length, 'lieu', 'lieux')} à côté`)}>
          <ul className="list">
            {around.data.map((item) => (
              <FoundRow key={item.key} title={item.title} subtitle={item.subtitle} category={item.category} meters={item.meters} onClick={() => go(`/explorer/lieu/${encodeURIComponent(item.placeId ?? '')}`)} />
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}
