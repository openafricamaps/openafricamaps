/**
 * MapLibre GL JS, the engine behind `OamMap`.
 *
 * `scripts/build-engine.mjs` replaces this file in `dist/` with MapLibre itself,
 * its style sheet and its worker, so that an application has nothing else to
 * install, import or configure. Nothing here runs before a map is created.
 */
export { Map, setWorkerUrl } from 'maplibre-gl';

/** Text of `maplibre-gl.css`; filled by the build. */
export const css: string = '';
/** Text of `maplibre-gl-worker.mjs`; filled by the build. */
export const workerSource: string = '';
