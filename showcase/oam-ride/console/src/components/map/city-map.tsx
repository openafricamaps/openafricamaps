'use client';

import type { Line, Point } from '@contract';
import { createOamAttributionControl, OamClient } from '@openafricamaps/sdk';
import { OamMap, type OamLine, type OamMapPadding } from '@openafricamaps/sdk/map';
import { useTheme } from 'next-themes';
import { createContext, use, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/utils';

export interface MapSource {
  url: string;
  key: string;
}
type MapLibre = NonNullable<OamMap['maplibre']>;

const Engine = createContext<MapLibre | null>(null);

/**
 * La carte de la console : `OamMap` du SDK JavaScript, avec les couleurs du
 * taxi. Les dessins posés dessus sont des enfants `<At>`, en HTML : ils se
 * lisent au clavier et avec un lecteur d'écran.
 */
export function CityMap({
  source,
  center,
  zoom,
  lines,
  fit,
  padding = 64,
  label,
  className,
  children,
  ref,
}: {
  source: MapSource;
  center: Point;
  zoom: number;
  lines?: readonly OamLine[];
  /** Ce que la carte doit montrer en entier. */
  fit?: Line | readonly Point[] | null;
  /** La place prise par ce qui est posé sur les bords. */
  padding?: number | OamMapPadding;
  label: string;
  className?: string;
  children?: ReactNode;
  ref?: Ref<OamMap>;
}) {
  const { resolvedTheme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const credits = useRef<ReturnType<typeof createOamAttributionControl>>(null);
  const [opening] = useState({ source, center, zoom, label });
  const [map, setMap] = useState<OamMap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const client = new OamClient({
      baseUrl: opening.source.url,
      apiKey: opening.source.key || undefined,
      // Le SDK appelle `fetch` comme une méthode de son client : le navigateur refuse.
      fetch: (input, init) => fetch(input, init),
    });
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
    setMap(drawn);
    return () => drawn.destroy();
  }, [opening]);

  useEffect(() => {
    if (!map || !resolvedTheme) return;
    const theme = resolvedTheme === 'dark' ? 'dark' : 'light';
    map.setTheme(theme);
    credits.current?.setTheme(theme);
  }, [map, resolvedTheme]);

  useEffect(() => {
    if (typeof ref === 'function') ref(map);
    else if (ref) ref.current = map;
  }, [map, ref]);

  useEffect(() => map?.setLines(lines ?? []), [map, lines]);
  useEffect(() => {
    if (map && fit) void map.fit(fit, { padding, durationMs: 0 });
  }, [map, fit, padding]);

  return (
    <div className={cn('bg-muted relative overflow-hidden', className)}>
      {/* MapLibre met sa boîte en `relative` : c'est l'autour qui donne la taille. */}
      <div className="absolute inset-0">
        <div ref={box} className="size-full" />
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <Engine value={map?.maplibre ?? null}>{map && children}</Engine>
      </div>
      {failed && (
        <p role="alert" className="bg-board text-board-foreground absolute inset-x-4 top-4 rounded-lg p-4 text-sm">
          La carte d’OpenAfricaMaps ne répond pas. Les listes, elles, restent à jour.
        </p>
      )}
    </div>
  );
}

/** Tient un dessin sur un point. Il suit la carte sans repasser par React. */
export function At({
  point,
  foot = 0,
  heading,
  above = false,
  children,
}: {
  point: Point;
  /** De combien le dessin est au-dessus du point. */
  foot?: number;
  heading?: number;
  above?: boolean;
  children: ReactNode;
}) {
  const engine = use(Engine);
  const box = useRef<HTMLDivElement>(null);
  const { latitude, longitude } = point;
  useEffect(() => {
    if (!engine) return undefined;
    const place = () => {
      if (!box.current) return;
      const { x, y } = engine.project([longitude, latitude]);
      const turn = heading === undefined ? '' : ` rotate(${heading - engine.getBearing()}deg)`;
      box.current.style.transform = `translate(${x}px, ${y - foot}px) translate(-50%, -50%)${turn}`;
    };
    place();
    engine.on('move', place);
    engine.on('resize', place);
    return () => {
      engine.off('move', place);
      engine.off('resize', place);
    };
  }, [engine, latitude, longitude, foot, heading]);
  return (
    <div ref={box} className={cn('absolute top-0 left-0', above && 'z-10')}>
      {children}
    </div>
  );
}
