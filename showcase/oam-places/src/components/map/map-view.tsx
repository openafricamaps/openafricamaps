'use client';

import type { OamMap, OamLine, OamMarker } from '@openafricamaps/sdk/map';
import { MapPinOff, Minus, Plus } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTheme } from '@/components/site/use-theme';
import { Button } from '@/components/ui/button';
import type { Bounds, Position } from '@/domain/place';
import { cn } from '@/lib/utils';
import type { MapsConfig } from '@/server/maps';

export interface MapHandle {
  moveTo(point: Position, zoom?: number): void;
  fit(points: Parameters<OamMap['fit']>[0], padding?: Parameters<OamMap['fit']>[1]): void;
  zoomBy(levels: number): Promise<void>;
  bounds(): Bounds | null;
  center(): Position | null;
}

export interface MapMarker {
  id: string;
  position: Position;
  label?: string;
  /** Choisi : jaune mil, plus grand. Survolé : plus grand. */
  state?: 'chosen' | 'hovered';
  /** Un repère qui n'est pas un résultat, comme le lieu de la fiche voisine. */
  quiet?: boolean;
}

/** Couche des repères du SDK. `OamMap` n'a pas d'événement de survol. */
const MARKER_LAYER = 'oam-sdk-markers';

const COLORS = {
  light: { point: '#1d3363', quiet: '#7488ad', chosen: '#e8a917', line: '#2d5cb4' },
  dark: { point: '#8fb1f0', quiet: '#5d7099', chosen: '#f2bd3c', line: '#6f9bea' },
};

function toMarkers(markers: readonly MapMarker[], theme: 'light' | 'dark'): OamMarker[] {
  const colors = COLORS[theme];
  // Le lieu choisi est dessiné en dernier, donc au-dessus des autres.
  return [...markers]
    .sort((a, b) => rank(a) - rank(b))
    .map(({ id, position, label, state, quiet }) => ({
      id,
      point: position,
      label,
      color: state === 'chosen' ? colors.chosen : quiet ? colors.quiet : colors.point,
      radius: state === 'chosen' ? 13 : state === 'hovered' ? 11 : quiet ? 5 : 7.5,
    }));
}

const rank = (marker: MapMarker) => (marker.state === 'chosen' ? 2 : marker.state === 'hovered' ? 1 : 0);

export function MapView({
  maps,
  center,
  zoom = 14,
  markers = [],
  line,
  position,
  label,
  className,
  onMarkerClick,
  onMarkerHover,
  onPick,
  onMoved,
  onReady,
  ref,
}: {
  maps: MapsConfig;
  center: Position;
  zoom?: number;
  markers?: readonly MapMarker[];
  /**
   * La géométrie entière, telle que `directions()` la rend. Un tableau de paires
   * passerait aussi, mais le SDK le lit [latitude, longitude], à l'inverse du
   * GeoJSON : la ligne partirait ailleurs, sans erreur.
   */
  line?: Extract<OamLine['points'], { type: 'LineString' }> | null;
  position?: Position | null;
  label: string;
  className?: string;
  onMarkerClick?: (id: string) => void;
  onMarkerHover?: (id: string | null) => void;
  /** La personne touche la carte, ailleurs que sur un repère. */
  onPick?: (point: Position) => void;
  /** La carte s'arrête ; `byHand` si la personne l'a déplacée. */
  onMoved?: (bounds: Bounds, byHand: boolean) => void;
  onReady?: () => void;
  ref?: Ref<MapHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<OamMap | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const theme = useTheme();

  // Les écouteurs lisent la dernière version des fonctions reçues.
  const handlers = useRef({ onMarkerClick, onMarkerHover, onPick, onMoved, onReady });
  useEffect(() => {
    handlers.current = { onMarkerClick, onMarkerHover, onPick, onMoved, onReady };
  });
  const start = useRef({ center, zoom, theme, label, picks: !!onPick, clicks: !!onMarkerClick });

  useEffect(() => {
    let gone = false;
    let created: OamMap | undefined;
    const { center: at, zoom: level, theme: look, label: name, picks, clicks } = start.current;

    (async () => {
      const [{ OamClient }, { OamMap: Map }] = await Promise.all([
        import('@openafricamaps/sdk'),
        import('@openafricamaps/sdk/map'),
      ]);
      if (gone || !box.current) return;
      const client = new OamClient({ baseUrl: maps.url, apiKey: maps.apiKey });
      created = new Map(box.current, {
        client,
        center: at,
        zoom: level,
        theme: look,
        lang: 'fr',
        label: name,
        positionColor: '#2d5cb4',
      });

      let ready = false;
      created.on('ready', () => {
        ready = true;
        setStatus('ready');
        handlers.current.onReady?.();
      });
      created.on('error', () => {
        // Une tuile manquante ne se signale pas ; un style absent, si.
        if (!ready) setStatus('failed');
      });
      if (clicks) created.on('markerclick', (marker) => handlers.current.onMarkerClick?.(marker.id));
      if (picks) {
        created.on('click', (point) => handlers.current.onPick?.(point));
        created.on('longpress', (point) => handlers.current.onPick?.(point));
      }

      let byHand = false;
      created.on('usermove', () => {
        byHand = true;
      });
      // Ce que le SDK n'annonce pas : la fin d'un déplacement et le survol.
      const engine = created.maplibre;
      engine?.on('moveend', () => {
        const bounds = created?.visibleBounds();
        if (bounds) handlers.current.onMoved?.(bounds, byHand);
        byHand = false;
      });
      engine?.on('mousemove', MARKER_LAYER, (event) => {
        const id: unknown = event.features?.at(-1)?.properties?.id;
        handlers.current.onMarkerHover?.(typeof id === 'string' ? id : null);
      });
      engine?.on('mouseleave', MARKER_LAYER, () => handlers.current.onMarkerHover?.(null));
      setMap(created);
    })().catch(() => {
      if (!gone) setStatus('failed');
    });

    return () => {
      gone = true;
      created?.destroy();
      setMap(null);
    };
  }, [maps.url, maps.apiKey, attempt]);

  useEffect(() => map?.setTheme(theme), [map, theme]);
  useEffect(() => map?.setMarkers(toMarkers(markers, theme)), [map, markers, theme]);
  useEffect(
    () => map?.setLines(line ? [{ id: 'route', points: line, color: COLORS[theme].line, width: 5 }] : []),
    [map, line, theme],
  );
  useEffect(() => map?.setPosition(position ?? null), [map, position]);

  useImperativeHandle(
    ref,
    () => ({
      moveTo: (point, level) =>
        void map?.moveTo(point, { zoom: level ?? map.maplibre?.getZoom() ?? 15, durationMs: 450 }),
      fit: (points, options) => void map?.fit(points, { padding: 88, durationMs: 450, ...options }),
      zoomBy: async (levels) => {
        await map?.zoomBy(levels);
      },
      bounds: () => map?.visibleBounds() ?? null,
      center: () => {
        const at = map?.maplibre?.getCenter();
        return at ? { latitude: at.lat, longitude: at.lng } : null;
      },
    }),
    [map],
  );

  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      <div ref={box} className="size-full" />
      {status === 'ready' && (
        <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-md bg-card shadow-[0_0_0_1px_var(--border),0_2px_6px_rgb(20_32_60/0.12)]">
          {(
            [
              ['Rapprocher', 1, Plus],
              ['Éloigner', -1, Minus],
            ] as const
          ).map(([name, levels, Icon]) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              onClick={() => void map?.zoomBy(levels)}
              className="grid size-10 cursor-pointer place-items-center transition-colors hover:bg-accent focus-visible:-outline-offset-3 active:bg-muted"
            >
              <Icon aria-hidden className="size-[1.125rem]" />
            </button>
          ))}
        </div>
      )}
      {status === 'loading' && (
        <p className="absolute inset-0 grid place-items-center text-muted-foreground" role="status">
          La carte arrive…
        </p>
      )}
      {status === 'failed' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center" role="alert">
          <MapPinOff aria-hidden className="size-7 text-muted-foreground" />
          <p className="max-w-[34ch] font-semibold">Le fond de carte ne charge pas.</p>
          <Button
            look="outline"
            size="sm"
            onClick={() => {
              setStatus('loading');
              setAttempt((n) => n + 1);
            }}
          >
            Réessayer
          </Button>
        </div>
      )}
    </div>
  );
}
