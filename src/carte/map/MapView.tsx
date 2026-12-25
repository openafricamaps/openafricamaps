import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createMapLibreOptions, createOamAttributionControl, type OamMapTheme } from '@openafricamaps/sdk';
import type { IControl } from 'maplibre-gl';
import { Compass, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { IconButton, toast } from '../components/ui';
import { circle, feature, toLngLat } from '../lib/geo';
import { errorText, oam, settings } from '../lib/oam';
import { offlineStyle, openedPack } from '../lib/offline';
import { locate, position } from '../lib/state';
import { useDark } from '../lib/theme';
import { MarkToggles } from './MarkToggles';
import { createMap, setMapStyle, showBounds, showPoint, theMap, useOverlay } from './map';

const STYLES: Array<{ id: 'auto' | OamMapTheme; label: string }> = [
  { id: 'auto', label: 'Automatique' }, { id: 'light', label: 'Clair' }, { id: 'dark', label: 'Sombre' },
  { id: 'white', label: 'Blanc' }, { id: 'grayscale', label: 'Gris' }, { id: 'black', label: 'Noir' },
];

export function MapView({ onReady }: { onReady: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [turned, setTurned] = useState(false);
  const appDark = useDark();
  const { mapStyle, lang, apiKey } = settings.use();
  const offline = openedPack.use();
  const me = position.use();

  const chosen: OamMapTheme = mapStyle === 'auto' ? (appDark ? 'dark' : 'light') : mapStyle;
  const dark = chosen === 'dark' || chosen === 'black';
  const style = useMemo(
    () =>
      offline
        ? offlineStyle(offline.pack, dark ? 'dark' : 'light')
        : createMapLibreOptions(oam(), { style: chosen, lang }).style,
    // The key changes the client behind `oam()`.
     
    [offline, dark, chosen, lang, apiKey],
  );
  const attribution = useRef(createOamAttributionControl(oam(), { theme: chosen }));

  useEffect(() => {
    if (!container.current) return;
    const destroy = createMap(container.current, {
      style,
      // Read at each request: the key may be typed later in the settings.
      transformRequest: (url) => createMapLibreOptions(oam()).transformRequest(url),
    });
    const map = theMap();
    map?.addControl(attribution.current as unknown as IControl, 'bottom-left');
    map?.on('rotate', () => setTurned(Math.abs(map.getBearing()) > 1));
    onReady();
    return destroy;
    // The map is created once; its style changes in the next effect.
     
  }, []);

  useEffect(() => {
    setMapStyle(style, dark);
    attribution.current.setTheme(chosen);
  }, [style, dark, chosen]);

  useEffect(() => {
    if (offline) showBounds(offline.pack.meta.bbox, 13);
  }, [offline]);

  useOverlay(
    'me',
    useMemo(
      () =>
        me
          ? [
              feature({ type: 'Polygon', coordinates: circle(me.point, Math.max(me.accuracy, 5)) }, { color: 'position', opacity: 0.12, width: 0 }),
              feature({ type: 'Point', coordinates: toLngLat(me.point) }, { color: 'position', radius: 7 }),
            ]
          : [],
      [me],
    ),
  );

  const findMe = async () => {
    try {
      showPoint(await locate());
    } catch (error) {
      toast(errorText(error));
    }
  };

  return (
    <div className="map-area">
      <div ref={container} className="map" role="region" aria-label="Carte" />
      {offline && <p className="map-flag">Hors ligne : {offline.pack.meta.name}</p>}
      <div className="map-tools">
        <IconButton label="Ma position" onClick={() => void findMe()}><LocateFixed size={20} /></IconButton>
        <IconButton label="Zoomer" onClick={() => theMap()?.zoomIn()}><Plus size={20} /></IconButton>
        <IconButton label="Dézoomer" onClick={() => theMap()?.zoomOut()}><Minus size={20} /></IconButton>
        {turned && (
          <IconButton label="Remettre le nord en haut" onClick={() => theMap()?.resetNorthPitch()}><Compass size={20} /></IconButton>
        )}
        <IconButton label="Fond et repères" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}><Layers size={20} /></IconButton>
        {choosing && (
          <div className="style-menu">
            <MarkToggles />
            <div className="styles" role="group" aria-label="Style de la carte">
            {STYLES.map(({ id, label }) => (
              <button
                key={id} type="button" aria-pressed={id === mapStyle}
                onClick={() => { settings.set((s) => ({ ...s, mapStyle: id })); setChoosing(false); }}
              >
                {label}
              </button>
            ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
