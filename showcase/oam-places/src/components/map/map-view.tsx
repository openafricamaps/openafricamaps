'use client';

import type { OamMap, OamLine, OamMarker } from '@openafricamaps/sdk/map';
import type { GeoJSONSource } from 'maplibre-gl';
import { MapPinOff, Minus, Plus } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTheme } from '@/components/site/use-theme';
import { Button } from '@/components/ui/button';
import { CategoryIcon } from '@/components/ui/icons';
import type { Bounds, Position } from '@/domain/place';
import { TONES, toneOf } from '@/domain/tones';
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
  /** Donne sa couleur et son icône au repère. */
  category?: string | null;
  /** Choisi : jaune mil, plus grand. Survolé : plus grand. */
  state?: 'chosen' | 'hovered';
  /** Un repère qui n'est pas un résultat, comme le lieu de la fiche voisine. */
  quiet?: boolean;
}

/** Couche des repères du SDK. `OamMap` n'a pas d'événement de survol. */
const MARKER_LAYER = 'oam-sdk-markers';

const COLORS = {
  light: { point: '#2d5cb4', quiet: '#7488ad', chosen: '#e8a917', line: '#2d5cb4' },
  dark: { point: '#8fb1f0', quiet: '#5d7099', chosen: '#f2bd3c', line: '#6f9bea' },
};

function toMarkers(markers: readonly MapMarker[], theme: 'light' | 'dark'): OamMarker[] {
  const colors = COLORS[theme];
  // Le lieu choisi est dessiné en dernier, donc au-dessus des autres.
  return [...markers]
    .sort((a, b) => rank(a) - rank(b))
    .map(({ id, position, label, category, state, quiet }) => ({
      id,
      point: position,
      label,
      color:
        state === 'chosen'
          ? colors.chosen
          : category
            ? TONES[toneOf(category)][theme]
            : quiet
              ? colors.quiet
              : colors.point,
      radius: state === 'chosen' ? 16 : state === 'hovered' ? 14 : quiet ? (category ? 9 : 5) : 11.5,
    }));
}

/** Les icônes des repères, une couche au-dessus de celle du SDK. */
const ICON_LAYER = 'guide-icons';

/** Dessine un pictogramme de la page pour la carte, deux fois plus fin que l'écran. */
async function toImage(svg: Element, color: string): Promise<ImageData> {
  const copy = svg.cloneNode(true) as SVGElement;
  copy.setAttribute('stroke', color);
  copy.setAttribute('width', '32');
  copy.setAttribute('height', '32');
  copy.removeAttribute('class');
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d')!;
  canvas.drawImage(image, 0, 0, 32, 32);
  return canvas.getImageData(0, 0, 32, 32);
}

function iconShapes(markers: readonly MapMarker[]) {
  return {
    type: 'FeatureCollection' as const,
    features: markers
      .filter((marker) => marker.category)
      .map((marker, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [marker.position.longitude, marker.position.latitude] },
        properties: {
          icon: `${ICON_LAYER}-${marker.category}${marker.state === 'chosen' ? '-choisi' : ''}`,
          size: marker.state === 'chosen' ? 1.15 : marker.state === 'hovered' ? 1 : marker.quiet ? 0.65 : 0.82,
          // Deux repères l'un sur l'autre : l'icône est celle du repère du dessus.
          order: -rank(marker) * 1000 - i,
        },
      })),
  };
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
   * se lit [latitude, longitude] dans le SDK, à l'inverse du GeoJSON : TypeScript
   * refuse celui de `directions()`.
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
  const icons = useRef<HTMLDivElement>(null);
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
  const categories = [...new Set(markers.flatMap((marker) => (marker.category ? [marker.category] : [])))].sort();
  useEffect(() => {
    const engine = map?.maplibre;
    if (!engine) return;
    let gone = false;
    const draw = async () => {
      const drawings = [...(icons.current?.children ?? [])];
      const images = await Promise.all(
        drawings.flatMap((svg) => {
          const name = `${ICON_LAYER}-${svg.getAttribute('data-category')}`;
          const picture = svg.firstElementChild!;
          return [
            toImage(picture, theme === 'dark' ? '#0d1528' : '#ffffff').then((image) => [name, image] as const),
            toImage(picture, '#2b2000').then((image) => [`${name}-choisi`, image] as const),
          ];
        }),
      );
      // Le SDK pose ses couches quand le style est prêt ; `style.load` nous rappellera.
      if (gone || !engine.getLayer(MARKER_LAYER)) return;
      for (const [name, image] of images) if (!engine.hasImage(name)) engine.addImage(name, image, { pixelRatio: 2 });
      const source = engine.getSource<GeoJSONSource>(ICON_LAYER);
      if (source) source.setData(iconShapes(markers));
      else engine.addSource(ICON_LAYER, { type: 'geojson', data: iconShapes(markers) });
      if (!engine.getLayer(ICON_LAYER)) {
        engine.addLayer({
          id: ICON_LAYER,
          type: 'symbol',
          source: ICON_LAYER,
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': ['get', 'size'],
            'icon-padding': 0,
            'symbol-sort-key': ['get', 'order'],
          },
        });
        // Les repères sont plus grands que ceux du SDK : leur nom descend d'autant.
        engine.setLayoutProperty(`${MARKER_LAYER}-label`, 'text-offset', [0, 1.2]);
      }
    };
    const redraw = () => void draw().catch(() => undefined);
    redraw();
    engine.on('style.load', redraw);
    return () => {
      gone = true;
      engine.off('style.load', redraw);
    };
  }, [map, markers, theme]);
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
      <div ref={icons} hidden>
        {categories.map((category) => (
          <span key={category} data-category={category}>
            <CategoryIcon category={category} />
          </span>
        ))}
      </div>
      {status === 'ready' && (
        <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-md bg-card shadow-[0_0_0_1px_var(--border),0_2px_6px_rgb(20_32_60/0.12)]">
          {(
            [
              ['Rapprocher', 1, Plus],
              ['Éloigner', -1, Minus],
            ] as const
          ).map(([name, levels, Icon]) => (
            <Button
              key={name}
              look="quiet"
              size="icon"
              aria-label={name}
              onClick={() => void map?.zoomBy(levels)}
              className="size-10 rounded-none focus-visible:ring-inset"
            >
              <Icon aria-hidden />
            </Button>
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
          <p className="max-w-[34ch] font-medium">Le fond de carte ne charge pas.</p>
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
