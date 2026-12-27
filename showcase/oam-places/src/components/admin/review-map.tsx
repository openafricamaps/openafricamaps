'use client';

import { useMemo } from 'react';
import { MapView, type MapMarker } from '@/components/map/map-view';
import type { Position } from '@/domain/place';
import type { MapsConfig } from '@/server/maps';

/** Le point proposé en jaune, l'ancien et les lieux proches en gris. */
export function ReviewMap({
  maps,
  point,
  name,
  before,
  around,
}: {
  maps: MapsConfig;
  point: Position;
  name: string;
  before?: Position;
  around: readonly { id: string; name: string; position: Position }[];
}) {
  const markers = useMemo<MapMarker[]>(
    () => [
      ...around.map((place) => ({ id: place.id, position: place.position, label: place.name, quiet: true })),
      ...(before ? [{ id: 'avant', position: before, label: 'Avant', state: 'hovered' as const }] : []),
      { id: 'propose', position: point, label: name, state: 'chosen' },
    ],
    [around, before, name, point],
  );
  return (
    <MapView
      maps={maps}
      center={point}
      zoom={17}
      markers={markers}
      label={`Carte de ${name}`}
      className="h-72 rounded-md lg:h-[26rem]"
    />
  );
}
