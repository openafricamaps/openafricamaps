/** @ts-ignore Without `maplibre-gl` installed, `map.maplibre` is an `any`. */
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { OamClient } from '../client';
import {
  createMapLibreOptions,
  createOamAttributionControl,
  isDarkTheme,
  type OamAttributionControl,
  type OamMapTheme,
} from '../maplibre';
import type { BoundingBox, CoordinateInput, LatLng } from '../types';
import { Map as Engine } from './engine';
import {
  LINES,
  MARKER_LAYERS,
  MARKERS,
  overlayLayers,
  POSITIONS,
  SOURCES,
  ZONES,
  type SourceId,
} from './layers';
import { imageId, loadImage, type EngineImage } from './icons';
import { findContainer, openBox, prepareWorker } from './page';
import {
  boundsAround,
  lineCoordinates,
  lineShapes,
  markerShapes,
  POSITION,
  positionShapes,
  toLatLng,
  toLngLat,
  zoneShapes,
  type LineGeometry,
  type LngLat,
  type OamLine,
  type OamMarker,
  type OamZone,
  type Shapes,
} from './shapes';

export interface OamMapOptions {
  /** Its API key is sent to its own server only. Use a public key in a page. */
  client: OamClient;
  /** `center` and `zoom` apply when the map opens; then use `moveTo()`. */
  center: CoordinateInput;
  /** Default 13. */
  zoom?: number;
  /** Default `light`. `white`, `grayscale` and `black` need a Protomaps basemap: see `mapStyles()`. */
  theme?: OamMapTheme;
  /** Language of the names on the map, e.g. `fr`. */
  lang?: string;
  /** Default `#2563EB`. */
  positionColor?: string;
  /**
   * The licence of the map data requires its credits: the OpenAfricaMaps icon
   * and "© OpenStreetMap", which open the list of the sources. Set this to
   * false only to show `createOamAttributionControl()` elsewhere.
   */
  showCredits?: boolean;
  /** Name of the map for screen readers: "Carte" in French, else "Map". */
  label?: string;
  /**
   * Address of `@openafricamaps/sdk/map/worker` on your site. Needed only when
   * the Content-Security-Policy of the page refuses `worker-src blob:`.
   */
  workerUrl?: string;
}

export interface OamMapPadding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface OamMapEventMap {
  /** The map is drawn; sent once, also to a listener added later. */
  ready: OamMap;
  click: LatLng;
  /** A finger held for half a second, or a right click. */
  longpress: LatLng;
  /** `click` is not sent for this click. */
  markerclick: OamMarker;
  /** The user moved the map by hand: stop following their position. */
  usermove: void;
  /**
   * A style, a tile, a font or the image of a marker did not load. Without a
   * listener: the console.
   */
  error: Error;
}

type Listener = (payload: never) => void;

/** Around the pointer, in pixels: a finger is not as precise as a mouse. */
const REACH = 8;
/** Some phones send a click when the finger leaves after a long press. */
const AFTER_LONG_PRESS_MS = 500;

/**
 * The OpenAfricaMaps map, in a web page.
 *
 * ```ts
 * const map = new OamMap('#map', { client: oam, center: [12.6392, -8.0028] });
 * map.setMarkers([{ id: 'a', point: [12.65, -8.0], label: 'Boutique' }]);
 * map.on('markerclick', (marker) => open(marker.id));
 * ```
 */
export class OamMap {
  private engine: MapLibreMap | null = null;
  private readonly closeBox: () => void;
  private readonly client: OamClient;
  private readonly label?: string;
  private readonly positionColor: string;
  private readonly credits: OamAttributionControl | null;
  private readonly listeners = new Map<string, Set<Listener>>();
  /** Ends of the camera moves that someone may be waiting for. */
  private readonly arrivals = new Set<() => void>();

  private theme: OamMapTheme;
  private lang?: string;
  private ready = false;
  /** False while a style loads, and after one that failed. */
  private styleLoaded = false;
  private orderReported = false;
  private markers: readonly OamMarker[] = [];
  /** Null while an image loads, and after one that failed. */
  private readonly images = new Map<string, EngineImage | null>();
  private readonly shapes: Record<SourceId, Shapes> = {
    [ZONES]: zoneShapes([]),
    [LINES]: lineShapes([]),
    [MARKERS]: markerShapes([], new Set()),
    [POSITIONS]: positionShapes(null, POSITION),
  };

  /** `container` is a CSS selector or an element, which must have a height. */
  constructor(container: string | HTMLElement, options: OamMapOptions) {
    const element = findContainer(container);
    const center = toLngLat(options.center);
    this.client = options.client;
    this.theme = options.theme ?? 'light';
    this.lang = options.lang;
    this.label = options.label;
    this.positionColor = options.positionColor ?? POSITION;
    this.credits =
      (options.showCredits ?? true)
        ? createOamAttributionControl(this.client, {
            theme: this.theme,
            lang: this.textLang(),
          })
        : null;

    const { box, close } = openBox(element);
    this.closeBox = close;
    try {
      prepareWorker(options.workerUrl);
      this.engine = new Engine({
        container: box,
        ...this.styleOptions(),
        center,
        zoom: options.zoom ?? 13,
        locale: { 'Map.Title': this.title() },
      });
    } catch (error) {
      close();
      throw error;
    }
    if (this.credits) this.engine.addControl(this.credits, 'bottom-left');
    this.listen(this.engine);
  }

  /** The MapLibre map, for what is missing here; null once destroyed. */
  get maplibre(): MapLibreMap | null {
    return this.engine;
  }

  // ── Content ───────────────────────────────────────────────────────────────

  /** Replaces the markers. */
  setMarkers(markers: readonly OamMarker[]): void {
    if (!this.engine) return;
    // First, so that a wrong position changes nothing.
    const shapes = markerShapes(markers, this.loadedImages());
    this.markers = [...markers];
    this.draw(MARKERS, shapes);
    for (const { icon } of markers) if (icon) void this.load(icon);
  }

  /** Replaces the lines. */
  setLines(lines: readonly OamLine[]): void {
    if (!this.engine) return;
    const shapes = lineShapes(lines);
    for (const { points } of lines) {
      if (!('type' in points)) this.checkOrder(lineCoordinates(points));
    }
    this.draw(LINES, shapes);
  }

  /** Replaces the zones. */
  setZones(zones: readonly OamZone[]): void {
    if (!this.engine) return;
    const shapes = zoneShapes(zones);
    for (const { rings } of zones) {
      if (!('type' in rings))
        rings.forEach((ring) => this.checkOrder(lineCoordinates(ring)));
    }
    this.draw(ZONES, shapes);
  }

  /** Where the user is, or null. The map does not read the GPS itself. */
  setPosition(position: CoordinateInput | null): void {
    if (!this.engine) return;
    this.draw(POSITIONS, positionShapes(position, this.positionColor));
  }

  // ── Camera ────────────────────────────────────────────────────────────────

  /**
   * `bearing` is the heading at the top of the screen, in degrees. Resolves
   * when the move ends, or is interrupted by another one.
   */
  moveTo(
    point: CoordinateInput,
    options: {
      /** Default 15. */
      zoom?: number;
      bearing?: number;
      tilt?: number;
      /** Default 600 ms; 0 when the system asks for reduced motion. */
      durationMs?: number;
    } = {},
  ): Promise<void> {
    return this.move((engine) =>
      engine.easeTo({
        center: toLngLat(point),
        zoom: options.zoom ?? 15,
        bearing: options.bearing ?? 0,
        pitch: options.tilt ?? 0,
        duration: options.durationMs ?? 600,
      }),
    );
  }

  /** Shows all the points, away from the edges by `padding` (48 by default). */
  fit(
    points: readonly CoordinateInput[] | LineGeometry,
    options: { padding?: number | OamMapPadding; durationMs?: number } = {},
  ): Promise<void> {
    const { padding = 48, durationMs = 600 } = options;
    return this.move((engine) => {
      const coordinates = lineCoordinates(points);
      if (coordinates.length === 0) return;
      if (!('type' in points)) this.checkOrder(coordinates);
      const bounds = boundsAround(coordinates);
      if (bounds[0] === bounds[2] && bounds[1] === bounds[3]) {
        engine.easeTo({
          center: coordinates[0],
          zoom: 15,
          bearing: 0,
          pitch: 0,
          duration: durationMs,
        });
        return;
      }
      engine.fitBounds(bounds, {
        padding:
          typeof padding === 'number'
            ? padding
            : { top: 0, right: 0, bottom: 0, left: 0, ...padding },
        duration: durationMs,
        linear: true,
      });
    });
  }

  /** Negative to zoom out. */
  zoomBy(levels: number): Promise<void> {
    return this.move((engine) =>
      engine.zoomTo(engine.getZoom() + levels, { duration: 250 }),
    );
  }

  /** What the screen shows, `[west, south, east, north]`; null once destroyed. */
  visibleBounds(): BoundingBox | null {
    const bounds = this.engine?.getBounds();
    return bounds
      ? [
          bounds.getWest(),
          bounds.getSouth(),
          bounds.getEast(),
          bounds.getNorth(),
        ]
      : null;
  }

  // ── Appearance ────────────────────────────────────────────────────────────

  /** What was drawn with the `set…` methods stays. */
  setTheme(theme: OamMapTheme): void {
    if (!this.engine || (theme === this.theme && this.styleLoaded)) return;
    this.theme = theme;
    this.credits?.setTheme(theme);
    this.loadStyle();
  }

  /** Language of the names on the map; without one, the server chooses. */
  setLang(lang?: string): void {
    if (!this.engine || (lang === this.lang && this.styleLoaded)) return;
    this.lang = lang;
    this.credits?.setLang(this.textLang());
    this.engine.getCanvas().setAttribute('aria-label', this.title());
    this.loadStyle();
  }

  // ── Events ────────────────────────────────────────────────────────────────

  /** Returns the function that unsubscribes. */
  on<K extends keyof OamMapEventMap>(
    event: K,
    listener: (payload: OamMapEventMap[K]) => void,
  ): () => void {
    if (!this.engine) return () => {};
    const set = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, set);
    set.add(listener);
    if (event === 'ready' && this.ready) {
      queueMicrotask(() => {
        if (this.engine && set.has(listener)) {
          (listener as (map: OamMap) => void)(this);
        }
      });
    }
    return () => {
      set.delete(listener);
    };
  }

  /** Removes the map and frees its memory. Later calls do nothing. */
  destroy(): void {
    const { engine } = this;
    if (!engine) return;
    this.engine = null;
    this.listeners.clear();
    this.markers = [];
    this.images.clear();
    engine.remove();
    this.closeBox();
    this.arrive();
  }

  // ── Inside ────────────────────────────────────────────────────────────────

  private listen(engine: MapLibreMap): void {
    // Sent after each change of style too: the drawings of the former are gone.
    engine.on('style.load', () => {
      this.styleLoaded = true;
      this.drawAll(engine);
      if (this.ready) return;
      this.ready = true;
      this.emit('ready', this);
    });
    engine.on('error', ({ error }) => {
      this.report(
        error instanceof Error ? error : new Error(String(error?.message)),
      );
    });

    let held = false;
    let releasedAt = -Infinity;
    engine.on('contextmenu', ({ lngLat, originalEvent }) => {
      // MapLibre makes this event itself for a finger, not for a mouse.
      held = !originalEvent.isTrusted;
      this.emit('longpress', toLatLng(lngLat.wrap()));
    });
    engine.on('touchend', () => {
      if (held) releasedAt = performance.now();
      held = false;
    });
    engine.on('click', ({ point, lngLat }) => {
      if (performance.now() - releasedAt < AFTER_LONG_PRESS_MS) return;
      const marker = this.hears('markerclick')
        ? this.markerAt(engine, point)
        : undefined;
      if (marker) this.emit('markerclick', marker);
      else this.emit('click', toLatLng(lngLat.wrap()));
    });
    engine.on('mouseenter', MARKER_LAYERS, () => {
      if (this.hears('markerclick'))
        engine.getCanvas().style.cursor = 'pointer';
    });
    engine.on('mouseleave', MARKER_LAYERS, () => {
      engine.getCanvas().style.cursor = '';
    });

    engine.on('movestart', ({ originalEvent }) => {
      // Absent when the application moves the map.
      if (originalEvent) this.emit('usermove', undefined);
    });
    engine.on('moveend', () => this.arrive());
  }

  private styleOptions() {
    return createMapLibreOptions(this.client, {
      style: this.theme,
      lang: this.lang,
    });
  }

  private loadStyle(): void {
    this.styleLoaded = false;
    // Until one style has loaded, there is nothing to compare the next one to.
    this.engine?.setStyle(this.styleOptions().style, { diff: this.ready });
  }

  private draw(source: SourceId, shapes: Shapes): void {
    this.shapes[source] = shapes;
    // Without the source, the style is loading: `drawAll()` comes next.
    this.engine?.getSource<GeoJSONSource>(source)?.setData(shapes);
  }

  /**
   * `[longitude, latitude]` pairs, such as those of `route.geometry`, are valid
   * positions elsewhere: nothing would show, nor say why. They are recognised
   * by falling in sight once turned round, and only so.
   */
  private checkOrder(coordinates: readonly LngLat[]): void {
    const bounds = this.visibleBounds();
    if (!bounds || this.orderReported) return;
    const [west, south, east, north] = bounds;
    const inSight = (lng: number, lat: number) =>
      lng >= west && lng <= east && lat >= south && lat <= north;
    if (coordinates.some(([lng, lat]) => inSight(lng, lat))) return;
    if (!coordinates.some(([lng, lat]) => inSight(lat, lng))) return;
    this.orderReported = true;
    console.warn(
      'OamMap: these positions are out of sight, but would be in sight with the longitude first. Pairs are read [latitude, longitude]. For a line of the API, give the whole geometry: points: route.geometry.',
    );
  }

  private loadedImages() {
    return { has: (id: string) => Boolean(this.images.get(id)) };
  }

  /** The markers keep their dots until the image is there. */
  private async load(icon: NonNullable<OamMarker['icon']>): Promise<void> {
    const id = imageId(icon);
    if (!id) {
      if (!this.images.has(String(icon))) {
        this.images.set(String(icon), null);
        console.warn(`OamMap: there is no icon ${JSON.stringify(icon)}.`);
      }
      return;
    }
    if (this.images.has(id)) return;
    this.images.set(id, null);
    try {
      const image = await loadImage(icon);
      const { engine } = this;
      if (!engine) return;
      this.images.set(id, image);
      // Without the source, the style is loading: `drawAll()` comes next.
      if (engine.getSource(MARKERS)) this.addImage(engine, image);
      this.draw(MARKERS, markerShapes(this.markers, this.loadedImages()));
    } catch (error) {
      if (this.engine) this.report(error as Error);
    }
  }

  private addImage(engine: MapLibreMap, image: EngineImage): void {
    if (engine.hasImage(image.id)) return;
    engine.addImage(image.id, image.data, image.options);
  }

  private report(problem: Error): void {
    if (this.hears('error')) this.emit('error', problem);
    else console.error(problem);
  }

  private drawAll(engine: MapLibreMap): void {
    for (const image of this.images.values()) {
      if (image) this.addImage(engine, image);
    }
    for (const source of SOURCES) {
      if (engine.getSource(source)) continue;
      engine.addSource(source, { type: 'geojson', data: this.shapes[source] });
    }
    for (const layer of overlayLayers(isDarkTheme(this.theme))) {
      if (!engine.getLayer(layer.id)) engine.addLayer(layer);
    }
  }

  private markerAt(
    engine: MapLibreMap,
    { x, y }: { x: number; y: number },
  ): OamMarker | undefined {
    const layers = MARKER_LAYERS.filter((layer) => engine.getLayer(layer));
    if (layers.length === 0) return undefined;
    const touched = new Set<unknown>(
      engine
        .queryRenderedFeatures(
          [
            [x - REACH, y - REACH],
            [x + REACH, y + REACH],
          ],
          { layers },
        )
        .map(({ properties }) => properties.id as unknown),
    );
    let nearest: OamMarker | undefined;
    let shortest = Infinity;
    for (const marker of this.markers) {
      if (!touched.has(marker.id)) continue;
      const at = engine.project(toLngLat(marker.point));
      const distance = Math.hypot(at.x - x, at.y - y);
      // On a tie, the last one: it is drawn above the others.
      if (distance > shortest) continue;
      nearest = marker;
      shortest = distance;
    }
    return nearest;
  }

  private move(start: (engine: MapLibreMap) => void): Promise<void> {
    const { engine } = this;
    if (!engine) return Promise.resolve();
    start(engine);
    if (!engine.isMoving()) return Promise.resolve();
    return new Promise((resolve) => {
      this.arrivals.add(resolve);
    });
  }

  private arrive(): void {
    const arrivals = [...this.arrivals];
    this.arrivals.clear();
    for (const arrive of arrivals) arrive();
  }

  private hears(event: keyof OamMapEventMap): boolean {
    return (this.listeners.get(event)?.size ?? 0) > 0;
  }

  private emit<K extends keyof OamMapEventMap>(
    event: K,
    payload: OamMapEventMap[K],
  ): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) {
      // A listener may destroy the map.
      if (!this.engine) return;
      try {
        (listener as (payload: OamMapEventMap[K]) => void)(payload);
      } catch (error) {
        // Reported as usual, without stopping the map or the other listeners.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  }

  /** French or English: the languages of the texts of the map itself. */
  private textLang(): 'fr' | 'en' {
    const lang = this.lang ?? document.documentElement.lang;
    return /^fr\b/i.test(lang) ? 'fr' : 'en';
  }

  private title(): string {
    return this.label ?? (this.textLang() === 'fr' ? 'Carte' : 'Map');
  }
}
