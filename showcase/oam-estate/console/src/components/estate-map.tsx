'use client';

import { OamClient } from '@openafricamaps/sdk';
import { OamMap } from '@openafricamaps/sdk/map';
import { useTheme } from 'next-themes';
import { useEffect, useRef, useState } from 'react';
import type { Point } from '@/lib/types';

const TONES = {
  light: { door: '#4f5b2a', twin: '#9c4a24', circle: '#4f5b2a' },
  dark: { door: '#c2ce8f', twin: '#e59b75', circle: '#c2ce8f' },
};

/** Un cercle de mètres, en degrés. Assez rond avec 48 côtés. */
function circle({ latitude, longitude }: Point, meters: number): Point[] {
  return Array.from({ length: 49 }, (_, step) => {
    const angle = (step / 48) * 2 * Math.PI;
    return {
      latitude: latitude + (meters * Math.cos(angle)) / 111_195,
      longitude: longitude + (meters * Math.sin(angle)) / (111_195 * Math.cos((latitude * Math.PI) / 180)),
    };
  });
}

/**
 * La carte d'un dossier, et le seul fichier qui connaît le SDK de la carte. La
 * porte vient de l'annonceur ; le cercle est ce que le public voit.
 */
export function EstateMap({
  source,
  door,
  shown,
  twins,
}: {
  source: { url: string; key: string };
  door: Point;
  /** Le centre du cercle public, si la position est approximative. */
  shown: Point | null;
  twins: { number: number; point: Point }[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<OamMap | null>(null);
  const [failed, setFailed] = useState(false);
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'dark' : 'light';
  // Le dossier entier se remonte quand il change : la carte s'ouvre une fois.
  const [opening] = useState({ source, door, shown, twins });

  useEffect(() => {
    const drawn = new OamMap(box.current!, {
      client: new OamClient({
        baseUrl: opening.source.url,
        apiKey: opening.source.key || undefined,
        // Le SDK appelle `fetch` comme une méthode de son client : le navigateur refuse.
        fetch: (input, init) => fetch(input, init),
      }),
      center: opening.door,
      zoom: 16,
      lang: 'fr',
      label: 'Carte du bien',
    });
    drawn.on('ready', () => setFailed(false));
    drawn.on('error', () => setFailed(!drawn.maplibre?.isStyleLoaded()));
    if (opening.shown) void drawn.fit(circle(opening.shown, 350), { padding: 24, durationMs: 0 });
    setMap(drawn);
    return () => drawn.destroy();
  }, [opening]);

  useEffect(() => {
    if (!map) return;
    const tone = TONES[theme];
    map.setTheme(theme);
    map.setZones(opening.shown ? [{ id: 'shown', rings: [circle(opening.shown, 350)], color: tone.circle, opacity: 0.12 }] : []);
    map.setMarkers([
      ...opening.twins.map(({ number, point }) => ({ id: `twin-${number}`, point, label: `N° ${number}`, color: tone.twin, radius: 7 })),
      { id: 'door', point: opening.door, label: 'La porte', color: tone.door, radius: 9 },
    ]);
  }, [map, theme, opening]);

  return (
    <div className="bg-sunk relative h-72 overflow-hidden rounded-lg">
      <div className="absolute inset-0">
        <div ref={box} className="size-full" />
      </div>
      {failed && (
        <p role="alert" className="bg-surface absolute inset-x-3 top-3 rounded-md p-3">
          La carte d’OpenAfricaMaps ne répond pas. Le reste du dossier se lit normalement.
        </p>
      )}
    </div>
  );
}
