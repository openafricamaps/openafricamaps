import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { createMapLibreOptions, createOamAttributionControl, type OamMapTheme } from '@openafricamaps/sdk';
import type { IControl } from 'maplibre-gl';
import { Compass, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { IconButton, toast } from '../components/ui';
import { circle, feature, toLngLat } from '../lib/geo';
import { errorText, oam, settings, useDataLang } from '../lib/oam';
import { offlineStyle, openedPack } from '../lib/offline';
import { locate, position } from '../lib/state';
import { useDark } from '../lib/theme';
import { MarkToggles } from './MarkToggles';
import { createMap, setMapStyle, showBounds, showPoint, theMap, useOverlay } from './map';
import { LANG, tr } from '../lib/i18n';

const STYLES: Array<{ id: 'auto' | OamMapTheme; label: string }> = [
  { id: 'auto', label: tr('Automatic', 'Automatique') }, { id: 'light', label: tr('Light', 'Clair') }, { id: 'dark', label: tr('Dark', 'Sombre') },
  { id: 'white', label: tr('White', 'Blanc') }, { id: 'grayscale', label: tr('Gray', 'Gris') }, { id: 'black', label: tr('Black', 'Noir') },
];

export function MapView({ onReady }: { onReady: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [turned, setTurned] = useState(false);
  const appDark = useDark();
  const { mapStyle, apiKey } = settings.use();
  const lang = useDataLang();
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
  const attribution = useRef(createOamAttributionControl(oam(), { theme: chosen, lang: LANG }));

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

  // The legal page is on the server: without a network, the licence is said here.
  const sayLicence = (event: MouseEvent) => {
    if (navigator.onLine || !(event.target as Element).closest('.oam-attribution-ctrl')) return;
    event.preventDefault();
    toast(tr('© OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright). Borders: OCHA COD-AB, FAO, World Bank.', '© les contributeurs d’OpenStreetMap, ODbL 1.0 (openstreetmap.org/copyright). Limites : OCHA COD-AB, FAO, Banque mondiale.'));
  };

  return (
    <div className="map-area">
      <div ref={container} className="map" role="region" aria-label={tr('Map', 'Carte')} onClickCapture={sayLicence} />
      {offline && <p className="map-flag">{tr('Offline:', 'Hors ligne :')} {offline.pack.meta.name}</p>}
      <div className="map-tools">
        <IconButton label={tr('My position', 'Ma position')} onClick={() => void findMe()}><LocateFixed size={20} /></IconButton>
        <IconButton label={tr('Zoom in', 'Zoomer')} onClick={() => theMap()?.zoomIn()}><Plus size={20} /></IconButton>
        <IconButton label={tr('Zoom out', 'Dézoomer')} onClick={() => theMap()?.zoomOut()}><Minus size={20} /></IconButton>
        {turned && (
          <IconButton label={tr('Put north back at the top', 'Remettre le nord en haut')} onClick={() => theMap()?.resetNorthPitch()}><Compass size={20} /></IconButton>
        )}
        <IconButton label={tr('Map style and markers', 'Fond et repères')} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}><Layers size={20} /></IconButton>
        {choosing && (
          <div className="style-menu">
            <MarkToggles />
            <div className="styles" role="group" aria-label={tr('Map style', 'Style de la carte')}>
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
