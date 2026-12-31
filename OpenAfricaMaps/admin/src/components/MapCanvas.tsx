import 'maplibre-gl/dist/maplibre-gl.css';
import { AttributionControl, Map as MapLibreMap, NavigationControl, setWorkerUrl, type StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef } from 'react';
import type { Bounds } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { CLICKABLE, isGroup } from '@/lib/map-style';
import { adminCode } from '@/lib/session';

setWorkerUrl(workerUrl);

export interface Picked {
  layer: string;
  properties: Record<string, string | number>;
  latitude: number;
  longitude: number;
}

const AFRICA: Bounds = [-18, -35, 52, 38];
/** Around the pointer, in pixels: a finger is less precise than a mouse. */
const REACH = 6;

/** `bounds`: where to go, each time a new one is given. */
export default function MapCanvas({ style, bounds, onPick }: { style: StyleSpecification; bounds: Bounds | null; onPick: (picked: Picked | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!container.current) return;
    const created = new MapLibreMap({
      container: container.current,
      style,
      bounds: AFRICA,
      minZoom: 2,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      locale: { 'NavigationControl.ZoomIn': tr('Zoom in', 'Zoomer'), 'NavigationControl.ZoomOut': tr('Zoom out', 'Dézoomer'), 'Map.Title': tr('Map of the data', 'Carte des données') },
      transformRequest: (url) => ({
        url,
        headers: url.startsWith(`${location.origin}/v1/admin/`) ? { Authorization: `Bearer ${adminCode()}` } : undefined,
      }),
    });
    created.touchZoomRotate.disableRotation();
    created.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    created.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    const under = (x: number, y: number) =>
      created.queryRenderedFeatures([[x - REACH, y - REACH], [x + REACH, y + REACH]], { layers: CLICKABLE.filter((id) => created.getLayer(id)) });
    created.on('click', ({ point, lngLat }) => {
      const found = under(point.x, point.y);
      const hit = CLICKABLE.flatMap((layer) => found.filter((feature) => feature.layer.id === layer))[0];
      if (hit && isGroup(hit.layer.id)) {
        created.easeTo({ center: lngLat, zoom: created.getZoom() + 2 });
        return;
      }
      const [longitude, latitude] = hit?.geometry.type === 'Point' ? hit.geometry.coordinates : [lngLat.lng, lngLat.lat];
      pick.current(hit ? { layer: hit.layer.id, properties: hit.properties, latitude, longitude } : null);
    });
    created.on('mousemove', ({ point }) => {
      created.getCanvas().style.cursor = under(point.x, point.y).length ? 'pointer' : '';
    });
    map.current = created;
    return () => {
      map.current = null;
      created.remove();
    };
    // Created once: the next effects follow what changes.
  }, []);

  useEffect(() => {
    map.current?.setStyle(style);
  }, [style]);

  useEffect(() => {
    if (bounds) map.current?.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 600 });
  }, [bounds]);

  return <div ref={container} className="size-full" />;
}
