import { useEffect, useEffectEvent, useRef } from 'react';
import {
  Map as MapLibreMap, Marker, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type StyleSpecification, type SymbolLayerSpecification,
} from 'maplibre-gl';
import type { Feature } from 'geojson';
import { toLngLat, type Bounds, type LatLng } from '../lib/geo';
import { drawMark, markImage, MARK_RATIO } from './mark-images';

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

export type MapColor = 'primary' | 'ink' | 'muted' | 'position';

/** How a shape is drawn, in the `properties` of its feature. */
export interface ShapeStyle {
  color?: MapColor;
  width?: number;
  opacity?: number;
  dashed?: boolean;
  radius?: number;
  label?: string;
  /** Drawn instead of the dot, see `markImageId`. */
  icon?: string;
  /** Sent to the `onSelect` of the overlay when the shape is clicked. */
  id?: string;
}

interface Overlay {
  features: Feature[];
  onSelect?: (id: string) => void;
}

const BAMAKO: LatLng = { latitude: 12.6392, longitude: -8.0028 };
const SOURCE = 'app';
const CLICKABLE = ['app-points', 'app-marks', 'app-lines', 'app-areas'];
const COLORS: Record<'light' | 'dark', Record<MapColor, string>> = {
  light: { primary: '#C4502A', ink: '#241C19', muted: '#786F6C', position: '#1D6FD1' },
  dark: { primary: '#E07B58', ink: '#EDE6E4', muted: '#9E9795', position: '#6FB1FF' },
};

let map: MapLibreMap | null = null;
let theme: 'light' | 'dark' = 'light';
let loadedStyle: string | StyleSpecification | null = null;
const overlays = new Map<string, Overlay>();
const clickHandlers: Array<(point: LatLng) => void> = [];

export function createMap(
  container: HTMLElement,
  options: { style: string | StyleSpecification; transformRequest: (url: string) => { url: string; headers?: Record<string, string> } },
): () => void {
  const created = new MapLibreMap({
    container,
    ...options,
    center: toLngLat(BAMAKO),
    zoom: 13,
    attributionControl: false,
    hash: false,
  });
  map = created;
  loadedStyle = options.style;
  created.on('style.load', () => {
    addLayers(created);
    draw();
  });
  created.on('click', (event) => {
    const layers = CLICKABLE.filter((id) => created.getLayer(id));
    const reach = 6;
    const { x, y } = event.point;
    const hit = created
      .queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers })
      .find((found) => found.properties.id && overlays.get(String(found.properties.overlay))?.onSelect);
    if (hit) {
      overlays.get(String(hit.properties.overlay))?.onSelect?.(String(hit.properties.id));
      return;
    }
    clickHandlers.at(-1)?.({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
  });
  created.on('mousemove', (event) => {
    const layers = CLICKABLE.filter((id) => created.getLayer(id));
    const over = created
      .queryRenderedFeatures(event.point, { layers })
      .some((found) => found.properties.id && overlays.get(String(found.properties.overlay))?.onSelect);
    created.getCanvas().style.cursor = over ? 'pointer' : '';
  });
  return () => {
    created.remove();
    if (map === created) map = null;
  };
}

export const theMap = () => map;

export function setMapStyle(style: string | StyleSpecification, dark: boolean): void {
  theme = dark ? 'dark' : 'light';
  if (!map || style === loadedStyle) return;
  loadedStyle = style;
  map.setStyle(style, { diff: false });
}

function addLayers(target: MapLibreMap): void {
  if (target.getSource(SOURCE)) return;
  target.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const labels = target.getStyle().layers.find((layer) => layer.type === 'symbol')?.id;
  const get = (name: string, fallback: string | number): ExpressionSpecification => ['coalesce', ['get', name], fallback];
  const halo = theme === 'dark' ? '#16110F' : '#FFFFFF';
  const isA = (...types: string[]): ExpressionSpecification => ['in', ['geometry-type'], ['literal', types]];
  const isLine = isA('LineString', 'MultiLineString');
  const isArea = isA('Polygon', 'MultiPolygon');
  const isPoint = isA('Point', 'MultiPoint');
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;

  target.addLayer(
    {
      id: 'app-areas', type: 'fill', source: SOURCE,
      filter: isArea,
      paint: { 'fill-color': ['get', 'paint'], 'fill-opacity': get('opacity', 0.16) },
    },
    labels,
  );
  target.addLayer(
    {
      id: 'app-area-edges', type: 'line', source: SOURCE,
      filter: isArea,
      paint: { 'line-color': ['get', 'paint'], 'line-width': get('width', 1.5) },
    },
    labels,
  );
  target.addLayer(
    {
      id: 'app-line-edges', type: 'line', source: SOURCE, layout: round,
      filter: ['all', isLine, ['!=', ['get', 'dashed'], true]],
      paint: { 'line-color': halo, 'line-width': ['+', get('width', 5), 3], 'line-opacity': get('opacity', 1) },
    },
    labels,
  );
  target.addLayer(
    {
      id: 'app-lines', type: 'line', source: SOURCE, layout: round,
      filter: ['all', isLine, ['!=', ['get', 'dashed'], true]],
      paint: { 'line-color': ['get', 'paint'], 'line-width': get('width', 5), 'line-opacity': get('opacity', 1) },
    },
    labels,
  );
  target.addLayer(
    {
      id: 'app-dashes', type: 'line', source: SOURCE,
      filter: ['all', isLine, ['==', ['get', 'dashed'], true]],
      paint: { 'line-color': ['get', 'paint'], 'line-width': get('width', 3), 'line-dasharray': [2, 1.5] },
    },
    labels,
  );
  const label: SymbolLayerSpecification['layout'] = {
    'text-field': ['get', 'label'], 'text-font': ['Noto Sans Medium'], 'text-size': 12,
    'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9,
  };
  const labelPaint = { 'text-color': COLORS[theme].ink, 'text-halo-color': halo, 'text-halo-width': 1.5 };
  // Names appear once streets are readable; from further away the marks shrink.
  target.addLayer({
    id: 'app-marks', type: 'symbol', source: SOURCE,
    filter: ['all', isPoint, ['has', 'icon']],
    layout: {
      ...label,
      'icon-image': ['get', 'icon'], 'icon-allow-overlap': true,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.45, 14, 0.95],
      'text-field': ['step', ['zoom'], '', 13, ['get', 'label']], 'text-offset': [0, 1.4],
    },
    paint: labelPaint,
  });
  target.addLayer({
    id: 'app-points', type: 'circle', source: SOURCE,
    filter: ['all', isPoint, ['!', ['has', 'icon']]],
    paint: {
      'circle-color': ['get', 'paint'], 'circle-radius': get('radius', 7),
      'circle-stroke-color': halo, 'circle-stroke-width': 2,
    },
  });
  target.addLayer({
    id: 'app-labels', type: 'symbol', source: SOURCE,
    filter: ['all', isPoint, ['has', 'label'], ['!', ['has', 'icon']]],
    layout: { ...label, 'text-offset': [0, 0.9] },
    paint: labelPaint,
  });
}

function draw(): void {
  const source = map?.getSource<GeoJSONSource>(SOURCE);
  if (!source) return;
  const features = [...overlays].flatMap(([overlay, { features: shapes }]) =>
    shapes.map((shape) => ({
      ...shape,
      properties: {
        ...shape.properties,
        overlay,
        paint: COLORS[theme][(shape.properties as ShapeStyle | null)?.color ?? 'primary'],
      },
    })),
  );
  source.setData({ type: 'FeatureCollection', features: features.filter(isReady) });
  drawMissing(features);
}

const iconOf = (shape: Feature) => (shape.properties as ShapeStyle | null)?.icon;

/** A mark waits for its picture: the map would warn about a missing one. */
function isReady(shape: Feature): boolean {
  const icon = iconOf(shape);
  if (!icon || map?.hasImage(icon)) return true;
  const image = markImage(icon);
  if (image) map?.addImage(icon, image, { pixelRatio: MARK_RATIO });
  return image !== undefined;
}

function drawMissing(shapes: Feature[]): void {
  const missing = new Set(shapes.map(iconOf).filter((icon) => icon !== undefined && !markImage(icon)));
  if (missing.size) void Promise.all([...missing].map((icon) => drawMark(icon!))).then(draw);
}

/** Draws shapes for as long as the component is on screen. */
export function useOverlay(id: string, features: Feature[], onSelect?: (id: string) => void): void {
  const select = useEffectEvent((shape: string) => onSelect?.(shape));
  const selectable = onSelect !== undefined;
  useEffect(() => {
    overlays.set(id, { features, ...(selectable ? { onSelect: (shape: string) => select(shape) } : {}) });
    draw();
  }, [id, features, selectable]);
  useEffect(
    () => () => {
      overlays.delete(id);
      draw();
    },
    [id],
  );
}

/** Receives clicks on the map; the component mounted last wins. */
export function useMapClick(handler: ((point: LatLng) => void) | null): void {
  const call = useEffectEvent((point: LatLng) => handler?.(point));
  const active = handler !== null;
  useEffect(() => {
    if (!active) return;
    const listener = (point: LatLng) => call(point);
    clickHandlers.push(listener);
    return () => void clickHandlers.splice(clickHandlers.indexOf(listener), 1);
  }, [active]);
}

/** Acts as if the map had been clicked there; false when no screen is listening. */
export function touchMap(point: LatLng): boolean {
  const handler = clickHandlers.at(-1);
  handler?.(point);
  return handler !== undefined;
}

export interface Pin {
  id: string;
  point: LatLng;
  /** One or two characters; a plain dot without it. */
  text?: string;
  title: string;
  tone?: 'primary' | 'ink';
}

/** Numbered pins; `onMove` makes them draggable. */
export function usePins(pins: Pin[], onMove?: (id: string, point: LatLng) => void): void {
  const move = useEffectEvent((id: string, point: LatLng) => onMove?.(id, point));
  const draggable = onMove !== undefined;
  const markers = useRef<Marker[]>([]);
  const signature = JSON.stringify(pins);
  useEffect(() => {
    if (!map) return;
    for (const pin of JSON.parse(signature) as Pin[]) {
      const element = document.createElement('div');
      element.className = `pin pin-${pin.tone ?? 'primary'}`;
      element.title = pin.title;
      const label = document.createElement('span');
      label.textContent = pin.text ?? '';
      element.append(label);
      const marker = new Marker({ element, anchor: 'bottom', draggable }).setLngLat(toLngLat(pin.point)).addTo(map);
      element.setAttribute('aria-label', pin.title);
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat();
        move(pin.id, { latitude: lat, longitude: lng });
      });
      markers.current.push(marker);
    }
    return () => {
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
    };
  }, [signature, draggable]);
}

export function mapCenter(): LatLng {
  const center = map?.getCenter();
  return center ? { latitude: center.lat, longitude: center.lng } : BAMAKO;
}

export function mapBounds(): Bounds | null {
  const bounds = map?.getBounds();
  return bounds ? [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()] : null;
}

export function isVisible(point: LatLng): boolean {
  return map?.getBounds().contains(toLngLat(point)) ?? false;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function showPoint(point: LatLng, zoom = 16): void {
  map?.flyTo({
    center: toLngLat(point), zoom: Math.max(map.getZoom(), zoom), duration: calm() ? 0 : 900, pitch: 0, bearing: 0,
  });
}

export function showBounds(bounds: Bounds | null, maxZoom = 16): void {
  if (!bounds || !map) return;
  const [west, south, east, north] = bounds;
  const { clientWidth, clientHeight } = map.getContainer();
  const padding = Math.min(64, clientWidth / 6, clientHeight / 6);
  map.fitBounds([[west, south], [east, north]], { padding, maxZoom, duration: calm() ? 0 : 700, pitch: 0, bearing: 0 });
}

