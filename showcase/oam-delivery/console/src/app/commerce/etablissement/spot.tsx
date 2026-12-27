'use client';

import type { Motif, Point, Polygon } from '@contract';
import { LocateFixed, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { At, browserClient, DeliveryMap, type MapSource } from '@/components/map/delivery-map';
import { ShopMark } from '@/components/map/marks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { findPlaces, type Found } from '@/lib/places';

const BAMAKO: Point = { latitude: 12.6392, longitude: -8.0028 };

/** Où est le commerce : on cherche un repère, puis on touche la porte sur la carte. */
export function SpotField({ value, onChange, zone, motif, source, name }: { value: Point | null; onChange: (point: Point) => void; zone: Polygon | null; motif: Motif; source: MapSource; name: string }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [failed, setFailed] = useState(false);
  const oam = useMemo(() => browserClient(source), [source]);
  const list = useId();

  useEffect(() => {
    if (text.trim().length < 3) return undefined;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const places = await findPlaces(oam, text.trim(), BAMAKO);
        if (!current) return;
        setFailed(false);
        setFound(places);
      } catch {
        if (current) setFailed(true);
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [oam, text]);

  const shown = text.trim().length >= 3 ? found : null;
  const [focus, setFocus] = useState<Point[] | null>(value ? [value] : null);
  const go = (point: Point) => {
    onChange(point);
    setFocus([point]);
  };

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" aria-hidden />
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Un quartier, une mosquée, une station…"
          aria-label="Chercher un repère"
          aria-controls={list}
          autoComplete="off"
          className="pl-10"
        />
        <ul id={list} aria-label="Repères trouvés" className={shown?.length ? 'bg-popover absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border' : 'sr-only'}>
          {shown?.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                className="hover:bg-accent focus-visible:bg-accent w-full cursor-pointer px-4 py-2.5 text-left outline-none"
                onClick={() => {
                  setText('');
                  go({ latitude: place.latitude, longitude: place.longitude });
                }}
              >
                <span className="block font-semibold">{place.name}</span>
                <span className="text-muted-foreground block text-[13px]">{place.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p role="status" className="text-muted-foreground text-[13px]">
        {failed
          ? 'La recherche ne répond pas. Touchez directement la carte.'
          : shown?.length === 0
            ? 'Aucun repère de ce nom. Touchez directement la carte.'
            : value
              ? 'Touchez la carte pour déplacer la cuvette jusqu’à votre porte.'
              : 'Touchez la carte à l’endroit de votre porte.'}
      </p>
      <DeliveryMap
        source={source}
        center={value ?? BAMAKO}
        zoom={value ? 15 : 12}
        zone={zone}
        fit={zone && value === focus?.[0] ? ({ type: 'LineString', coordinates: zone.coordinates[0]! } as const) : focus}
        label="Emplacement du commerce"
        onPick={onChange}
        className="h-80 rounded-xl sm:h-96"
      >
        {value && (
          <At point={value} above>
            <ShopMark motif={motif} name={name || 'votre commerce'} />
          </At>
        )}
      </DeliveryMap>
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() =>
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => go({ latitude: coords.latitude, longitude: coords.longitude }),
            () => toast.error('La position n’est pas disponible. Touchez la carte.'),
            { enableHighAccuracy: true, timeout: 10_000 },
          )
        }
      >
        <LocateFixed aria-hidden />
        Je suis au commerce
      </Button>
    </div>
  );
}
