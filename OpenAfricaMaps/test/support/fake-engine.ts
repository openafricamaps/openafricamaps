/**
 * Stands for `sdks/sdk/src/map/engine`: MapLibre needs WebGL, which the tests
 * do not have. It keeps what it is given, and forgets the drawings when a style
 * loads, as MapLibre does.
 */
type Handler = (event: Record<string, unknown>) => void;

interface FakeLayer {
  id: string;
  source: string;
  paint: Record<string, unknown>;
  layout?: Record<string, unknown>;
}

interface FakeData {
  features: Array<{
    geometry: { type: string; coordinates: unknown };
    properties: Record<string, unknown>;
  }>;
}

export interface EngineOptions {
  container: HTMLElement;
  style: string;
  center: [number, number];
  zoom: number;
  attributionControl?: false;
  locale: Record<string, string>;
  transformRequest: (url: string) => {
    url: string;
    headers?: Record<string, string>;
  };
}

interface FakeControl {
  onAdd: (map: Map) => HTMLElement;
  onRemove: () => void;
}

export class Map {
  static last: Map;
  static failure: Error | null = null;

  readonly sources: Record<string, FakeData> = {};
  layers: FakeLayer[] = [];
  readonly images: Record<string, Record<string, unknown>> = {};
  readonly styles: Array<{ url: string; diff?: boolean }> = [];
  readonly moves: Array<{ name: string; args: unknown[] }> = [];
  readonly canvas = document.createElement('canvas');
  readonly controls: FakeControl[] = [];
  /** Ids of the markers under the pointer. */
  under: string[] = [];
  queried: unknown[] = [];
  removed = false;
  moving = false;
  private handlers: Array<{ type: string; handler: Handler }> = [];

  constructor(readonly options: EngineOptions) {
    if (Map.failure) throw Map.failure;
    Map.last = this;
    this.canvas.setAttribute('aria-label', options.locale['Map.Title']);
    options.container.append(this.canvas);
  }

  /** `on(type, handler)` or `on(type, layers, handler)`. */
  on(type: string, ...rest: unknown[]) {
    this.handlers.push({ type, handler: rest[rest.length - 1] as Handler });
  }

  off(type: string, handler: Handler) {
    this.handlers = this.handlers.filter(
      (one) => one.type !== type || one.handler !== handler,
    );
  }

  fire(type: string, event: Record<string, unknown> = {}) {
    for (const one of [...this.handlers]) {
      if (one.type === type) one.handler(event);
    }
  }

  /** The style asked for has arrived; it holds none of the drawings. */
  loadStyle() {
    for (const id of Object.keys(this.sources)) delete this.sources[id];
    for (const id of Object.keys(this.images)) delete this.images[id];
    this.layers = [];
    this.fire('style.load');
  }

  /** A click at `[longitude, latitude]`, which is also its place in pixels. */
  press(type: string, [lng, lat]: [number, number], isTrusted = true) {
    const lngLat = { lng, lat, wrap: () => ({ lng, lat }) };
    const originalEvent = { isTrusted };
    this.fire(type, { point: { x: lng, y: lat }, lngLat, originalEvent });
  }

  setStyle(url: string, options: { diff?: boolean }) {
    this.styles.push({ url, diff: options.diff });
  }
  addSource(id: string, source: { data: FakeData }) {
    if (this.sources[id]) throw new Error(`Source "${id}" already exists.`);
    this.sources[id] = source.data;
  }
  getSource(id: string) {
    if (!this.sources[id]) return undefined;
    return { setData: (data: FakeData) => (this.sources[id] = data) };
  }
  addLayer(layer: FakeLayer) {
    if (!this.sources[layer.source]) throw new Error('Unknown source');
    this.layers.push(layer);
  }
  getLayer(id: string) {
    return this.layers.find((layer) => layer.id === id);
  }
  hasImage(id: string) {
    return id in this.images;
  }
  addImage(id: string, _data: unknown, options: Record<string, unknown>) {
    if (this.images[id]) throw new Error(`Image "${id}" already exists.`);
    this.images[id] = options;
  }
  addControl(control: FakeControl, position: string) {
    const element = control.onAdd(this);
    element.dataset.position = position;
    this.options.container.append(element);
    this.controls.push(control);
  }
  queryRenderedFeatures(box: unknown, options: unknown) {
    this.queried = [box, options];
    return this.under.map((id) => ({ properties: { id } }));
  }
  project([x, y]: [number, number]) {
    return { x, y };
  }
  getCanvas() {
    return this.canvas;
  }
  getZoom() {
    return 13;
  }
  getBounds() {
    return {
      getWest: () => -8.1,
      getSouth: () => 12.5,
      getEast: () => -7.9,
      getNorth: () => 12.7,
    };
  }
  isMoving() {
    return this.moving;
  }
  easeTo = this.mover('easeTo');
  fitBounds = this.mover('fitBounds');
  zoomTo = this.mover('zoomTo');

  arrive() {
    this.moving = false;
    this.fire('moveend');
  }

  remove() {
    for (const control of this.controls) control.onRemove();
    this.canvas.remove();
    this.removed = true;
  }

  private mover(name: string) {
    return (...args: unknown[]) => {
      this.moves.push({ name, args });
      this.moving = true;
    };
  }
}

export const setWorkerUrl = jest.fn();
export const css = '.maplibregl-map{overflow:hidden}';
export const workerSource = 'self.worker = 1;';
