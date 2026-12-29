'use client';

import { CloudOff, LocateFixed, Plus, RotateCw, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Skeleton } from '@/components/keyframery/skeleton';
import { toast } from '@/components/keyframery/toast';
import { MapView, type MapHandle, type MapMarker } from '@/components/map/map-view';
import { boundsOf } from '@/components/map/viewport';
import { useOnline } from '@/components/site/connection';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/button-styles';
import { CategoryTile } from '@/components/ui/category-tile';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { findSection } from '@/domain/categories';
import { centerOf, type Bounds, type Place, type Position } from '@/domain/place';
import { ApiFailure, FAILURE_TEXT, at, getJson, type Failure } from '@/lib/api';
import { formatNumber, plural } from '@/lib/format';
import { LOCATE_TEXT, LocateFailure, locate } from '@/lib/locate';
import { cn } from '@/lib/utils';
import type { MapsConfig } from '@/server/maps';
import type { DirectoryPage } from '@/sources/directory';
import { FilterBar } from './filter-bar';
import { DEFAULT_ZOOM, explorePath, type Filters, type Landmark, type View } from './filters';
import { PlaceRow } from './place-row';
import { Sheet, type SheetStop } from './sheet';

type Page = DirectoryPage & { total: number | null };

interface Results {
  places: Place[];
  nextCursor: string | null;
  total: number | null;
  mapServiceDown: boolean;
  /** Zone et départ de cette recherche, pour la page suivante. */
  bounds: Bounds;
}

export interface City {
  name: string;
  center: Position;
  radiusMeters: number;
  timeZone: string;
}

/** Un degré de latitude, en mètres. */
const DEGREE = 111_320;

function cityBounds({ center, radiusMeters }: City): Bounds {
  const lat = (radiusMeters * 1.3) / DEGREE;
  const lng = lat / Math.cos((center.latitude * Math.PI) / 180);
  return [center.longitude - lng, center.latitude - lat, center.longitude + lng, center.latitude + lat];
}

export function Explorer({
  maps,
  city,
  initialFilters,
  initialView,
  initialMe,
  landmark: initialLandmark,
}: {
  maps: MapsConfig;
  city: City;
  initialFilters: Filters;
  initialView: View | null;
  initialMe: Position | null;
  landmark: Landmark | null;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const [me, setMe] = useState(initialMe);
  const [landmark, setLandmark] = useState(initialLandmark);
  const [results, setResults] = useState<Results | null>(null);
  const [status, setStatus] = useState<'loading' | 'more' | 'ready' | Failure>('loading');
  const [chosen, setChosen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [stop, setStop] = useState<SheetStop>('half');

  const map = useRef<MapHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  // Sans filtre, le centre-ville est plein : on part de plus près, sinon les repères s'entassent.
  const [firstView] = useState<View>(
    () => initialView ?? { center: city.center, zoom: filters.section || filters.text ? DEFAULT_ZOOM : DEFAULT_ZOOM + 2 },
  );
  const view = useRef<View>(firstView);
  const online = useOnline();
  const section = findSection(filters.section);

  const run = useCallback(
    async (next: Filters, bounds: Bounds, options: { me: Position | null; more?: Results }) => {
      request.current?.abort();
      const abort = new AbortController();
      request.current = abort;
      setStatus(options.more ? 'more' : 'loading');
      try {
        const page = await getJson<Page>(
          '/api/places',
          {
            // Dans un quartier, on ne se limite pas à ce que l'écran montre.
            bounds: (next.locality ? cityBounds(city) : bounds).map((n) => n.toFixed(5)).join(','),
            near: at(options.me ?? centerOf(bounds)),
            section: next.section,
            locality: next.locality?.id,
            q: next.text,
            open: next.open ? '1' : undefined,
            cursor: options.more?.nextCursor,
          },
          abort.signal,
        );
        setResults({
          places: [...(options.more?.places ?? []), ...page.places],
          nextCursor: page.nextCursor,
          total: options.more ? options.more.total : page.total,
          mapServiceDown: page.sources.oam !== 'ok',
          bounds,
        });
        setStatus('ready');
      } catch (error) {
        if (abort.signal.aborted) return;
        setStatus(error instanceof ApiFailure ? error.kind : 'error');
      }
    },
    [city],
  );

  /** Zone à l'écran, même si la carte n'est pas encore dessinée. */
  const visible = useCallback((): Bounds => {
    const known = map.current?.bounds();
    if (known) return known;
    const { clientWidth = 1024, clientHeight = 720 } = stage.current ?? {};
    return boundsOf(view.current.center, view.current.zoom, clientWidth, clientHeight);
  }, []);

  // Première recherche, à l'ouverture de la page.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void run(initialFilters, visible(), { me: initialMe });
  }, [run, visible, initialFilters, initialMe]);

  const search = (next: Filters, bounds = visible(), from = me) => {
    setFilters(next);
    setMoved(false);
    setChosen(null);
    window.history.replaceState(null, '', explorePath(next, view.current, { address: landmark ?? undefined }));
    void run(next, bounds, { me: from });
  };

  const choose = (id: string | null, from: 'map' | 'list') => {
    setChosen(id);
    if (!id) return;
    const place = results?.places.find((p) => p.id === id);
    if (!place) return;
    if (from === 'list') {
      map.current?.moveTo(place.position, Math.max(view.current.zoom, 15.5));
      if (stop === 'full') setStop('half');
    } else {
      if (stop === 'peek') setStop('half');
      document.getElementById(`lieu-${id}`)?.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }
  };

  const findMe = async () => {
    try {
      const here = await locate();
      setMe(here);
      const next = { ...filters, locality: undefined };
      view.current = { center: here, zoom: 15.5 };
      map.current?.moveTo(here, 15.5);
      const { clientWidth = 1024, clientHeight = 720 } = stage.current ?? {};
      search(next, boundsOf(here, 15.5, clientWidth, clientHeight), here);
    } catch (error) {
      const kind = error instanceof LocateFailure ? error.kind : 'unavailable';
      toast(LOCATE_TEXT[kind].title, { description: LOCATE_TEXT[kind].help, type: 'warning' });
    }
  };

  const places = useMemo(() => results?.places ?? [], [results]);
  const markers = useMemo<MapMarker[]>(
    () => [
      ...places.map((place, i) => ({
        id: place.id,
        position: place.position,
        label: `${i + 1}. ${place.name}`,
        category: place.category,
        state: place.id === chosen ? ('chosen' as const) : place.id === hovered ? ('hovered' as const) : undefined,
      })),
      ...(landmark ? [{ id: 'adresse', position: landmark.position, label: landmark.name, quiet: true }] : []),
    ],
    [places, chosen, hovered, landmark],
  );

  const failure = status !== 'loading' && status !== 'more' && status !== 'ready' ? status : null;
  const title = [section?.name ?? (filters.text ? `« ${filters.text} »` : 'Tous les lieux'), filters.locality?.name]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      <FilterBar
        section={filters.section}
        open={!!filters.open}
        onSection={(slug) => search({ ...filters, section: slug })}
        onOpen={(open) => search({ ...filters, open: open || undefined })}
      />
      <main id="contenu" data-full-map className="relative flex min-h-0 flex-1 overflow-hidden">
        <Sheet
          stop={stop}
          onStop={setStop}
          header={
            <div className="px-4 pb-3 md:px-6 md:pt-5">
              <div className="flex items-center gap-3">
                {section && <CategoryTile category={section.categories[0]} solid />}
                <div className="min-w-0">
                  <h1 className="title text-xl">{title}</h1>
                  <p className="figures mt-0.5 text-sm text-muted-foreground" role="status">
                    {failure
                      ? FAILURE_TEXT[failure]
                      : status === 'loading'
                        ? 'Recherche en cours…'
                        : countText(results, !!filters.locality)}
                  </p>
                </div>
              </div>
              <ActiveFilters
                filters={filters}
                hasSection={!!section}
                landmark={landmark}
                onChange={search}
                onLandmark={() => setLandmark(null)}
              />
            </div>
          }
        >
          {results?.mapServiceDown && status === 'ready' && (
            <Notice
              title="Le service de cartes ne répond pas"
              text="Seuls les lieux ajoutés ou corrigés par les habitants sont affichés."
              onRetry={() => search(filters)}
            />
          )}
          {failure && (
            <Notice
              title={FAILURE_TEXT[failure]}
              text={
                failure === 'offline'
                  ? 'La recherche reprendra avec le réseau. La liste est celle d’avant.'
                  : 'La dernière liste reste affichée, si vous en aviez une.'
              }
              onRetry={online ? () => search(filters) : undefined}
            />
          )}
          {status === 'loading' ? (
            <LoadingRows />
          ) : places.length > 0 ? (
            <>
              <ol className="border-t">
                {places.map((place, i) => (
                  <PlaceRow
                    key={place.id}
                    place={place}
                    number={i + 1}
                    timeZone={city.timeZone}
                    chosen={place.id === chosen}
                    hovered={place.id === hovered}
                    onChoose={() => choose(place.id === chosen ? null : place.id, 'list')}
                    onHover={(on) => setHovered(on ? place.id : null)}
                  />
                ))}
              </ol>
              {results?.nextCursor && (
                <div className="px-4 py-5 md:px-6">
                  <Button
                    look="outline"
                    className="w-full"
                    onClick={() => run(filters, results.bounds, { me, more: results })}
                  >
                    Afficher plus de lieux
                  </Button>
                </div>
              )}
            </>
          ) : (
            !failure && (
              <NoResult
                filters={filters}
                onUnknownHours={() => search({ ...filters, open: undefined })}
                onWiden={async () => {
                  await map.current?.zoomBy(-1.5);
                  search({ ...filters, locality: undefined });
                }}
              />
            )
          )}
        </Sheet>

        {/* Sur un téléphone, la carte s'arrête où commence la feuille : ses crédits
            restent visibles et son centre est celui que l'on voit. */}
        <div
          ref={stage}
          className={cn(
            'min-w-0 flex-1 max-md:absolute max-md:inset-x-0 max-md:top-0 md:relative',
            stop === 'peek' ? 'max-md:bottom-[7.25rem]' : 'max-md:bottom-[49%]',
          )}
        >
          <MapView
            ref={map}
            maps={maps}
            center={firstView.center}
            zoom={firstView.zoom}
            markers={markers}
            position={me}
            label={`Carte des résultats à ${city.name}. La liste à côté donne les mêmes lieux.`}
            className="absolute inset-0"
            onMarkerClick={(id) => id !== 'adresse' && choose(id, 'map')}
            onMarkerHover={(id) => setHovered(id === 'adresse' ? null : id)}
            onMoved={(bounds, byHand) => {
              const [west, , east] = bounds;
              view.current = {
                center: centerOf(bounds),
                zoom: Math.log2(((stage.current?.clientWidth ?? 1024) * 360) / (512 * (east - west))),
              };
              if (byHand) setMoved(true);
            }}
          />
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center">
            {moved && (
              <Button
                className="rise pointer-events-auto shadow-md"
                onClick={() => search({ ...filters, locality: undefined })}
              >
                <Search aria-hidden />
                Chercher dans cette zone
              </Button>
            )}
          </div>
          <Button
            look="outline"
            size="icon"
            aria-label="Autour de moi"
            onClick={findMe}
            className="absolute top-[6.25rem] right-3 z-10 size-10 bg-card shadow-[0_2px_6px_rgb(20_32_60/0.12)]! ring-border"
          >
            <LocateFixed aria-hidden />
          </Button>
        </div>
      </main>
    </>
  );
}

function countText(results: Results | null, whole: boolean): string {
  if (!results || results.places.length === 0) return 'Aucun lieu trouvé';
  const shown = results.places.length;
  if (!results.nextCursor) return `${plural(shown, 'lieu', 'lieux')} ${whole ? 'dans ce quartier' : 'dans cette zone'}`;
  // Le compte du service comprend les arrêts de bus que le guide écarte.
  const about = results.total && results.total > shown ? Math.round(results.total / 10) * 10 : null;
  return about && about > shown
    ? `${shown} affichés, sur environ ${formatNumber(about)}`
    : `${shown} affichés, du plus proche au plus loin`;
}

function ActiveFilters({
  filters,
  hasSection,
  landmark,
  onChange,
  onLandmark,
}: {
  filters: Filters;
  hasSection: boolean;
  landmark: Landmark | null;
  onChange: (filters: Filters) => void;
  onLandmark: () => void;
}) {
  const active = [
    filters.text && {
      key: 'texte',
      // Sans rubrique, le texte est déjà le titre de la liste.
      name: hasSection ? `« ${filters.text} »` : 'Effacer la recherche',
      remove: () => onChange({ ...filters, text: undefined }),
    },
    filters.locality && {
      key: 'quartier',
      name: filters.locality.name,
      remove: () => onChange({ ...filters, locality: undefined }),
    },
    landmark && { key: 'adresse', name: `Près de ${landmark.name}`, remove: onLandmark },
  ].filter((f) => !!f);
  if (active.length === 0) return null;
  return (
    <ul data-no-drag className="mt-3 flex flex-wrap gap-2">
      {active.map((filter) => (
        <li key={filter.key}>
          <Button look="soft" size="sm" onClick={filter.remove}>
            <span>
              <span className="sr-only">Retirer le filtre </span>
              {filter.name}
            </span>
            <X aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Notice({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) {
  return (
    <Alert className="mx-4 mb-4 w-auto md:mx-6">
      <CloudOff aria-hidden />
      <AlertTitle className="line-clamp-none">{title}</AlertTitle>
      <AlertDescription>
        <p>{text}</p>
        {onRetry && (
          <Button look="outline" size="sm" className="mt-2" onClick={onRetry}>
            <RotateCw aria-hidden />
            Réessayer
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

function LoadingRows() {
  return (
    <ul aria-hidden className="border-t">
      {Array.from({ length: 7 }, (_, i) => (
        <li key={i} className="flex gap-3 border-b px-4 py-4 md:px-6">
          <Skeleton className="mt-0.5 size-7 rounded-sm" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className={cn('h-4 rounded-sm', ['w-3/5', 'w-4/5', 'w-2/5'][i % 3])} />
            <Skeleton className="h-3.5 w-2/5 rounded-sm" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function NoResult({
  filters,
  onUnknownHours,
  onWiden,
}: {
  filters: Filters;
  onUnknownHours: () => void;
  onWiden: () => Promise<void>;
}) {
  return (
    <Empty className="border-t border-solid">
      <EmptyHeader>
        <EmptyTitle className="text-base">
          {filters.open ? 'Aucun lieu que l’on sache ouvert ici.' : 'Rien ici pour cette recherche.'}
        </EmptyTitle>
        <EmptyDescription>
          {filters.open
            ? 'Peu de fiches ont leurs horaires. Un lieu absent de cette liste est peut-être ouvert.'
            : 'Éloignez la carte, changez de rubrique, ou ajoutez le lieu que vous connaissez.'}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2.5">
        {filters.open && <Button onClick={onUnknownHours}>Voir aussi les horaires inconnus</Button>}
        <Button look="outline" onClick={onWiden}>
          Élargir la zone
        </Button>
        {!filters.open && (
          <LinkButton href="/ajouter" look="outline">
            <Plus aria-hidden />
            Ajouter un lieu
          </LinkButton>
        )}
      </EmptyContent>
    </Empty>
  );
}
