'use client';

import type { AdminRide } from '@contract';
import type { OamLine } from '@openafricamaps/sdk/map';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { At, CityMap, type MapSource } from '@/components/map/city-map';
import { Pin, VehicleTop } from '@/components/map/marks';
import { distance, isOpen } from '@/lib/format';
import { cn } from '@/lib/utils';

const INK = '#15171C';
const TAXI = '#FFC21A';
const RAW = '#D8452E';
/** La légende est en bas à gauche. */
const PADDING = { top: 72, right: 56, bottom: 196, left: 56 };

/** Trois tracés à comparer : prévu, relevé par le téléphone, recalé sur les routes. */
export function RideTrack({ ride, source }: { ride: AdminRide; source: MapSource }) {
  const router = useRouter();
  const dark = useTheme().resolvedTheme === 'dark';
  const [hidden, setHidden] = useState<string[]>([]);
  const open = isOpen(ride.status);
  const plan = dark ? '#8B909C' : '#5A5C60';

  // Une course en cours avance : la fiche se relit.
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(() => document.visibilityState === 'visible' && router.refresh(), 4_000);
    return () => clearInterval(timer);
  }, [open, router]);

  const layers = useMemo(
    () => [
      { id: 'plan', label: 'Trajet prévu', detail: distance(ride.distanceMeters), color: plan, line: ride.route },
      ...(ride.track ? [{ id: 'raw', label: 'Relevé du téléphone', detail: `${ride.track.coordinates.length} points`, color: RAW, line: ride.track }] : []),
      ...(ride.matched
        ? [{ id: 'road', label: 'Recalé sur les routes', detail: distance(ride.drivenMeters ?? 0), color: TAXI, line: ride.matched }]
        : []),
    ],
    [ride, plan],
  );
  const lines = useMemo<OamLine[]>(
    () =>
      layers
        .filter((layer) => !hidden.includes(layer.id))
        .flatMap(({ id, line, color }) =>
          id === 'road'
            ? [
                { id: 'road-edge', points: line, color: INK, width: 9 },
                { id, points: line, color, width: 5 },
              ]
            : [{ id, points: line, color, width: id === 'plan' ? 4 : 2.5 }],
        ),
    [layers, hidden],
  );

  return (
    <CityMap
      source={source}
      center={ride.pickup}
      zoom={13}
      fit={useMemo(() => ride.route, [ride.route.coordinates.length])} // eslint-disable-line react-hooks/exhaustive-deps
      padding={PADDING}
      lines={lines}
      label={`Trajet de la course ${ride.code}`}
      className="min-h-[60dvh] lg:min-h-0"
    >
      <At point={ride.pickup} foot={18}>
        <Pin end="pickup" />
      </At>
      <At point={ride.dropoff} foot={18}>
        <Pin end="dropoff" />
      </At>
      {ride.driverPosition && ride.driver && (
        <At point={ride.driverPosition} heading={ride.driverPosition.heading ?? 0} above>
          <VehicleTop kind={ride.driver.vehicle.kind} busy />
        </At>
      )}
      <div className="bg-card pointer-events-auto absolute bottom-14 left-3 rounded-lg border p-1.5 sm:bottom-4 sm:left-4 text-sm" role="group" aria-label="Tracés">
        {layers.map((layer) => {
          const on = !hidden.includes(layer.id);
          return (
            <button
              key={layer.id}
              type="button"
              aria-pressed={on}
              onClick={() => setHidden(on ? [...hidden, layer.id] : hidden.filter((id) => id !== layer.id))}
              className={cn('hover:bg-accent flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-left', !on && 'opacity-55')}
            >
              <span
                className="h-1.5 w-7 rounded-full"
                style={{ background: layer.color, outline: layer.id === 'road' ? `2px solid ${INK}` : undefined }}
              />
              <span className={cn('font-semibold', !on && 'line-through')}>{layer.label}</span>
              <span className="text-muted-foreground ml-auto pl-4">{layer.detail}</span>
            </button>
          );
        })}
      </div>
    </CityMap>
  );
}
