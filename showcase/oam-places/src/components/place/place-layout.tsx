'use client';

import { LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SegmentedControl, SegmentedControlItem } from '@/components/keyframery/segmented-control';
import { toast } from '@/components/keyframery/toast';
import { MapView, type MapHandle, type MapMarker } from '@/components/map/map-view';
import { PointSearch } from '@/components/places/point-search';
import { Button } from '@/components/ui/button';
import type { Position } from '@/domain/place';
import { ApiFailure, FAILURE_TEXT, at, getJson } from '@/lib/api';
import { formatDistance, formatDuration } from '@/lib/format';
import { LOCATE_TEXT, LocateFailure, locate } from '@/lib/locate';
import type { GuideMode, GuideRoute } from '@/server/geo';
import type { MapsConfig } from '@/server/maps';

interface Start {
  name: string;
  position: Position;
  mine: boolean;
}

type Trip =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; route: GuideRoute }
  | { status: 'failed'; message: string };

const MODES: Record<GuideMode, { name: string; how: string }> = {
  motorcycle: { name: 'À moto', how: 'à moto' },
  driving: { name: 'En voiture', how: 'en voiture' },
};

/**
 * La fiche en deux moitiés : le texte à gauche, la carte à droite, qui reste en
 * place pendant la lecture. L'itinéraire relie les deux.
 */
export function PlaceLayout({
  place,
  neighbours,
  maps,
  modes,
  head,
  children,
}: {
  place: { id: string; name: string; position: Position };
  neighbours: readonly { id: string; position: Position }[];
  maps: MapsConfig;
  /** Vide quand le service de cartes ne répond pas. */
  modes: readonly GuideMode[];
  head: ReactNode;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<GuideMode>(modes[0] ?? 'motorcycle');
  const [start, setStart] = useState<Start | null>(null);
  const [trip, setTrip] = useState<Trip>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const map = useRef<MapHandle>(null);

  useEffect(() => {
    if (!start) return;
    const abort = new AbortController();
    (async () => {
      try {
        const { route } = await getJson<{ route: GuideRoute | null }>(
          '/api/route',
          { from: at(start.position), to: at(place.position), mode },
          abort.signal,
        );
        setTrip(
          route
            ? { status: 'ready', route }
            : { status: 'failed', message: 'Aucune route trouvée depuis ce point.' },
        );
        if (route) map.current?.fit(route.geometry.coordinates.map(([lng, lat]) => ({ latitude: lat, longitude: lng })));
      } catch (error) {
        if (abort.signal.aborted) return;
        setTrip({ status: 'failed', message: FAILURE_TEXT[error instanceof ApiFailure ? error.kind : 'error'] });
      }
    })();
    return () => abort.abort();
  }, [start, mode, place.position, attempt]);

  const leaveFrom = (next: Start) => {
    setTrip({ status: 'loading' });
    setStart(next);
  };

  const markers = useMemo<MapMarker[]>(
    () => [
      ...neighbours.map((n) => ({ id: n.id, position: n.position, quiet: true })),
      ...(start && !start.mine
        ? [{ id: 'depart', position: start.position, label: start.name, state: 'hovered' as const }]
        : []),
      { id: place.id, position: place.position, label: place.name, state: 'chosen' },
    ],
    [neighbours, start, place],
  );
  const line = trip.status === 'ready' ? trip.route.geometry : null;

  return (
    <main
      id="contenu"
      className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,46%)] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_minmax(0,50%)]"
    >
      <div className="px-4 pt-6 sm:px-6 lg:pt-10 lg:pr-12 lg:pl-10 xl:pl-20">{head}</div>
      <div className="mt-8 h-72 sm:h-96 lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:h-dvh">
        <MapView
          ref={map}
          maps={maps}
          center={place.position}
          zoom={16.5}
          markers={markers}
          line={line}
          position={start?.mine ? start.position : null}
          label={`Carte de ${place.name} et de ses environs`}
          className="size-full"
        />
      </div>
      <div className="px-4 pb-16 sm:px-6 lg:pr-12 lg:pl-10 xl:pl-20">
        <section id="itineraire" aria-labelledby="titre-itineraire" className="scroll-mt-6 border-b py-9">
          <h2 id="titre-itineraire" className="title text-2xl">
            Y aller
          </h2>
          {modes.length === 0 ? (
            <p className="mt-3 text-muted-foreground">
              Le service de cartes ne répond pas : l’itinéraire reviendra avec lui.
            </p>
          ) : (
            <>
              <SegmentedControl
                aria-label="Moyen de transport"
                value={mode}
                onValueChange={(value) => {
                  if (start) setTrip({ status: 'loading' });
                  setMode(value as GuideMode);
                }}
                className="mt-4 [--segmented-control-height:2.5rem] [--segmented-control-key-radius:4px] [--segmented-control-radius:7px] [--segmented-control-selected-ink:var(--foreground)] [--segmented-control-item-padding:1rem]"
              >
                {modes.map((m) => (
                  <SegmentedControlItem key={m} value={m} className="text-[0.9375rem] font-semibold">
                    {MODES[m].name}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
              <div className="mt-4 flex flex-wrap items-start gap-2.5">
                <Button
                  onClick={async () => {
                    try {
                      leaveFrom({ name: 'votre position', position: await locate(), mine: true });
                    } catch (error) {
                      const kind = error instanceof LocateFailure ? error.kind : 'unavailable';
                      toast(LOCATE_TEXT[kind].title, {
                        description: 'Donnez plutôt un lieu ou un quartier de départ.',
                        type: 'warning',
                      });
                    }
                  }}
                >
                  <LocateFixed aria-hidden />
                  Depuis ma position
                </Button>
                <div className="min-w-56 flex-1">
                  <PointSearch
                    label="Point de départ"
                    placeholder="Ou depuis un lieu, un quartier"
                    onChoose={(point) => leaveFrom({ ...point, mine: false })}
                  />
                </div>
              </div>
              <div role="status" className="empty:hidden">
                {trip.status === 'loading' && <p className="mt-5 text-muted-foreground">Calcul du trajet…</p>}
                {trip.status === 'ready' && start && (
                  <div className="rise mt-6" key={`${trip.route.durationSeconds}-${mode}`}>
                    <p className="title figures text-[2.75rem] leading-none">
                      {formatDuration(trip.route.durationSeconds)}
                      <span className="ml-3 text-2xl text-muted-foreground">
                        {formatDistance(trip.route.distanceMeters)}
                      </span>
                    </p>
                    <p className="mt-2 max-w-[48ch] text-[0.9375rem] text-muted-foreground">
                      {MODES[mode].how.replace(/^./, (c) => c.toUpperCase())}, depuis {start.name}. Durée sans la
                      circulation.
                      {trip.route.usedInstead && ' Le service a calculé ce trajet pour un autre véhicule.'}
                    </p>
                  </div>
                )}
              </div>
              {trip.status === 'failed' && (
                <div role="alert" className="mt-5 flex flex-wrap items-center gap-3">
                  <p className="font-semibold">{trip.message}</p>
                  <Button
                    look="outline"
                    size="sm"
                    onClick={() => {
                      setTrip({ status: 'loading' });
                      setAttempt((n) => n + 1);
                    }}
                  >
                    Réessayer
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
        {children}
      </div>
    </main>
  );
}
