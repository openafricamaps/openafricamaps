'use client';

import type { Line, Point, Polygon } from '@contract';
import { createOamAttributionControl, OamClient } from '@openafricamaps/sdk';
import { OamMap, type OamMapPadding } from '@openafricamaps/sdk/map';
import { useTheme } from 'next-themes';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface MapSource {
  url: string;
  key: string;
}
type Engine = NonNullable<OamMap['maplibre']>;
const EngineContext = createContext<Engine | null>(null);

/** Le client du SDK dans le navigateur, avec la clé publique. */
export const browserClient = ({ url, key }: MapSource) =>
  new OamClient({
    baseUrl: url,
    apiKey: key || undefined,
    // Le SDK appelle `fetch` comme une méthode de son client : le navigateur refuse.
    fetch: (input, init) => fetch(input, init),
  });

const INK = { light: '#7a1240', dark: '#f08bb0' } as const;

/**
 * La carte de la console : `OamMap` du SDK, et rien d'autre ne le touche. Les
 * cuvettes posées dessus sont des enfants `<At>` en HTML, donc lisibles au
 * clavier et par un lecteur d'écran, ce que les ronds du SDK ne permettent pas.
 */
export function DeliveryMap({
  source,
  center,
  zoom,
  line,
  zone,
  fit,
  padding = 64,
  label,
  onPick,
  className,
  children,
}: {
  source: MapSource;
  center: Point;
  zoom: number;
  line?: Line | null;
  zone?: Polygon | null;
  /** Ce que la carte doit montrer en entier. */
  fit?: Line | readonly Point[] | null;
  padding?: number | OamMapPadding;
  label: string;
  onPick?: (point: Point) => void;
  className?: string;
  children?: ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'dark' : 'light';
  const box = useRef<HTMLDivElement>(null);
  const credits = useRef<ReturnType<typeof createOamAttributionControl>>(null);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  const [opening] = useState({ source, center, zoom, label });
  const [map, setMap] = useState<OamMap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const client = browserClient(opening.source);
    const drawn = new OamMap(box.current!, {
      client,
      center: opening.center,
      zoom: opening.zoom,
      lang: 'fr',
      label: opening.label,
      showCredits: false,
    });
    credits.current = createOamAttributionControl(client);
    drawn.maplibre?.addControl(credits.current, 'bottom-right');
    drawn.on('ready', () => setFailed(false));
    // Une tuile manquante passe inaperçue ; sans style du tout, on le dit.
    drawn.on('error', () => setFailed(!drawn.maplibre?.isStyleLoaded()));
    drawn.on('click', ({ latitude, longitude }) => pick.current?.({ latitude, longitude }));
    setMap(drawn);
    return () => drawn.destroy();
  }, [opening]);

  useEffect(() => {
    map?.setTheme(theme);
    credits.current?.setTheme(theme);
  }, [map, theme]);
  useEffect(() => {
    map?.setLines(line ? [{ id: 'route', points: line, color: INK[theme], width: 5 }] : []);
  }, [map, line, theme]);
  useEffect(() => {
    map?.setZones(zone ? [{ id: 'zone', rings: zone, color: INK[theme], opacity: 0.12 }] : []);
  }, [map, zone, theme]);

  // Un même cadrage écrit deux fois ne bouge pas la carte deux fois.
  const frame = useMemo(() => JSON.stringify(fit ?? null), [fit]);
  useEffect(() => {
    const wanted = JSON.parse(frame) as Line | Point[] | null;
    if (map && wanted) void map.fit(wanted, { padding, durationMs: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `padding` ne recadre pas à lui seul
  }, [map, frame]);

  return (
    <div className={cn('bg-muted relative isolate overflow-hidden', className)}>
      {/* MapLibre met sa boîte en `relative` : c'est l'autour qui donne la taille. */}
      <div className="absolute inset-0">
        <div ref={box} className={cn('size-full', onPick && '[&_canvas]:!cursor-crosshair')} />
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <EngineContext value={map?.maplibre ?? null}>{map && children}</EngineContext>
      </div>
      {failed && (
        <p role="alert" className="bg-plate text-plate-foreground absolute inset-x-4 top-4 rounded-lg p-4">
          La carte d’OpenAfricaMaps ne répond pas. Le reste de la page fonctionne.
        </p>
      )}
    </div>
  );
}

/** Tient un dessin sur un point. Il suit la carte sans repasser par React. */
export function At({ point, above = false, children }: { point: Point; above?: boolean; children: ReactNode }) {
  const engine = use(EngineContext);
  const box = useRef<HTMLDivElement>(null);
  const { latitude, longitude } = point;
  useEffect(() => {
    if (!engine) return undefined;
    const place = () => {
      if (!box.current) return;
      const { x, y } = engine.project([longitude, latitude]);
      box.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    place();
    engine.on('move', place);
    engine.on('resize', place);
    return () => {
      engine.off('move', place);
      engine.off('resize', place);
    };
  }, [engine, latitude, longitude]);
  return (
    <div ref={box} className={cn('absolute top-0 left-0', above && 'z-10')}>
      {children}
    </div>
  );
}
