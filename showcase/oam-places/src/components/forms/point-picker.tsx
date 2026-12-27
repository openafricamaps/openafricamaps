'use client';

import { Crosshair, LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/components/keyframery/toast';
import { MapView, type MapHandle, type MapMarker } from '@/components/map/map-view';
import { PointSearch } from '@/components/places/point-search';
import { Button } from '@/components/ui/button';
import type { Position } from '@/domain/place';
import { ApiFailure, FAILURE_TEXT, at, getJson } from '@/lib/api';
import { LOCATE_TEXT, LocateFailure, locate } from '@/lib/locate';
import type { SpokenAddress } from '@/server/geo';
import type { MapsConfig } from '@/server/maps';

/**
 * Place le lieu sur la carte. On touche la carte, ou l'on amène l'endroit sous
 * la croix puis l'on appuie sur le bouton, ce qui marche aussi au clavier.
 */
export function PointPicker({
  maps,
  center,
  point,
  original,
  error,
  onChange,
}: {
  maps: MapsConfig;
  center: Position;
  point: Position | null;
  /** Position actuelle du lieu, quand on corrige une fiche. */
  original?: Position;
  error?: string;
  onChange: (point: Position) => void;
}) {
  const map = useRef<MapHandle>(null);
  const [address, setAddress] = useState<{ for: Position; text: string; known: boolean } | null>(null);

  useEffect(() => {
    if (!point) return;
    const abort = new AbortController();
    getJson<{ address: SpokenAddress | null }>('/api/address', { at: at(point) }, abort.signal)
      .then(({ address: found }) =>
        setAddress({
          for: point,
          text: found
            ? [found.human, found.plusCode.local].filter(Boolean).join(' · ')
            : 'Pas d’adresse connue ici. Le point est gardé.',
          known: !!found,
        }),
      )
      .catch((failure: unknown) => {
        if (abort.signal.aborted) return;
        setAddress({
          for: point,
          text: `${FAILURE_TEXT[failure instanceof ApiFailure ? failure.kind : 'error']} Le point est gardé.`,
          known: false,
        });
      });
    return () => abort.abort();
  }, [point]);

  const markers = useMemo<MapMarker[]>(
    () => [
      ...(original ? [{ id: 'avant', position: original, quiet: true }] : []),
      ...(point ? [{ id: 'point', position: point, state: 'chosen' as const }] : []),
    ],
    [point, original],
  );

  const goTo = (next: Position) => {
    onChange(next);
    map.current?.moveTo(next, 17);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2.5">
        <Button
          look="outline"
          onClick={async () => {
            try {
              goTo(await locate());
            } catch (failure) {
              const kind = failure instanceof LocateFailure ? failure.kind : 'unavailable';
              toast(LOCATE_TEXT[kind].title, {
                description: 'Cherchez le quartier, puis touchez l’endroit sur la carte.',
                type: 'warning',
              });
            }
          }}
        >
          <LocateFixed aria-hidden />
          J’y suis
        </Button>
        <div className="min-w-56 flex-1">
          <PointSearch
            label="Aller à un quartier ou une rue"
            placeholder="Aller à un quartier, une rue"
            onChoose={({ position }) => map.current?.moveTo(position, 16.5)}
          />
        </div>
      </div>
      <div className="relative mt-3">
        <MapView
          ref={map}
          maps={maps}
          center={point ?? center}
          zoom={point ? 17 : 15}
          markers={markers}
          label="Carte pour placer le lieu. Déplacez-la avec les flèches, puis appuyez sur « Placer au centre »."
          className="h-80 rounded-md sm:h-96"
          onPick={onChange}
        />
        <Crosshair
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 size-7 -translate-1/2 text-[#14203c] opacity-55"
        />
        <Button
          // Sur un écran étroit, les crédits de la carte passent dessous.
          className="absolute bottom-3 left-1/2 -translate-x-1/2 max-sm:bottom-14 shadow-[0_3px_10px_rgb(10_18_40/0.25)]"
          onClick={() => {
            const middle = map.current?.center();
            if (middle) onChange(middle);
          }}
        >
          <Crosshair aria-hidden />
          Placer au centre
        </Button>
      </div>
      <p role="status" className="mt-3 min-h-6 text-[0.9375rem]">
        {!point ? (
          <span className="text-muted-foreground">Touchez l’endroit exact sur la carte.</span>
        ) : address?.for === point ? (
          <span className={address.known ? 'font-semibold' : 'text-muted-foreground'}>{address.text}</span>
        ) : (
          <span className="text-muted-foreground">Recherche de l’adresse…</span>
        )}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-[0.9375rem] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
