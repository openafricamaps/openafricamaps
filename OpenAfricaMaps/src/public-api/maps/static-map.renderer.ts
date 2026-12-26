import type { StyleTheme } from './basemap-style';
import {
  decodeMvt,
  type DecodedMvtTile,
  type MvtFeature,
  type MvtPoint,
} from './mvt-decoder';

export interface StaticMarker {
  readonly lat: number;
  readonly lng: number;
  readonly color: string;
  readonly label?: string;
}

export interface StaticMapRequest {
  readonly centerLat: number;
  readonly centerLng: number;
  readonly zoom: number;
  readonly width: number;
  readonly height: number;
  readonly theme: StyleTheme;
  readonly markers: readonly StaticMarker[];
  readonly path: ReadonlyArray<readonly [number, number]>;
}

export type TileFetcher = (
  z: number,
  x: number,
  y: number,
) => Promise<Uint8Array | null>;

interface StaticPalette {
  readonly background: string;
  readonly land: string;
  readonly water: string;
  readonly park: string;
  readonly building: string;
  readonly highway: string;
  readonly majorRoad: string;
  readonly minorRoad: string;
  readonly labelText: string;
  readonly labelHalo: string;
  readonly pathStroke: string;
  readonly attributionBg: string;
  readonly attributionText: string;
}

const PALETTES: Record<StyleTheme, StaticPalette> = {
  light: {
    background: '#ECEBE8',
    land: '#E4E3DF',
    water: '#7AD7E6',
    park: '#B8E3C6',
    building: '#D7D5D0',
    highway: '#FFFFFF',
    majorRoad: '#FFFFFF',
    minorRoad: '#F5F4F1',
    labelText: '#2C3036',
    labelHalo: '#FFFFFF',
    pathStroke: '#C4502A',
    attributionBg: 'rgba(255,255,255,0.88)',
    attributionText: '#2C3036',
  },
  dark: {
    background: '#14191F',
    land: '#1A2028',
    water: '#0C273A',
    park: '#162B24',
    building: '#212933',
    highway: '#465362',
    majorRoad: '#384350',
    minorRoad: '#252E38',
    labelText: '#E6ECF2',
    labelHalo: '#0E1217',
    pathStroke: '#38BDF8',
    attributionBg: 'rgba(20,25,31,0.88)',
    attributionText: '#CBD5E1',
  },
};

const WORLD_TILE_PX = 256;
const MAX_MVT_ZOOM = 14;
const MAX_LABELS = 18;
/** Estimated size of a label, to keep labels apart without measuring text. */
const LABEL_CHAR_PX = 6.6;
const LABEL_HEIGHT_PX = 14;

/** Part of the cache key of rendered images: raise it when the drawing changes. */
export const STATIC_MAP_RENDERER_VERSION = 2;
const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
const SAFE_NAMED_COLORS = new Set([
  'red',
  'blue',
  'green',
  'orange',
  'purple',
  'black',
  'white',
  'gold',
  'teal',
]);

export function sanitizeMarkerColor(raw: string | undefined): string {
  if (!raw) return '#E63946';
  const trimmed = raw.trim();
  if (SAFE_HEX_COLOR.test(trimmed)) return trimmed;
  if (SAFE_NAMED_COLORS.has(trimmed.toLowerCase())) {
    return trimmed.toLowerCase();
  }
  return '#E63946';
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function clampLat(lat: number): number {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

export function latLngToWorldPx(
  lat: number,
  lng: number,
  zoom: number,
): readonly [number, number] {
  const scale = WORLD_TILE_PX * 2 ** zoom;
  const x = ((lng + 180) / 360) * scale;
  const rad = (clampLat(lat) * Math.PI) / 180;
  const sin = Math.sin(rad);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return [x, y];
}

function fmt(n: number): string {
  return n.toFixed(1);
}

interface TileCoordinate {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

export function visibleTilesForViewport(
  centerLat: number,
  centerLng: number,
  zoom: number,
  width: number,
  height: number,
  maxTileZoom = MAX_MVT_ZOOM,
): {
  tiles: TileCoordinate[];
  minWorldX: number;
  minWorldY: number;
  tileScalePx: number;
} {
  const tz = Math.max(0, Math.min(maxTileZoom, Math.floor(zoom)));
  const [cx, cy] = latLngToWorldPx(centerLat, centerLng, zoom);
  const minWorldX = cx - width / 2;
  const maxWorldX = cx + width / 2;
  const minWorldY = cy - height / 2;
  const maxWorldY = cy + height / 2;

  const tileScalePx = WORLD_TILE_PX * 2 ** (zoom - tz);
  const maxIndex = 2 ** tz - 1;
  const minTx = Math.max(0, Math.floor(minWorldX / tileScalePx));
  const maxTx = Math.min(maxIndex, Math.floor(maxWorldX / tileScalePx));
  const minTy = Math.max(0, Math.floor(minWorldY / tileScalePx));
  const maxTy = Math.min(maxIndex, Math.floor(maxWorldY / tileScalePx));

  const tiles: TileCoordinate[] = [];
  for (let x = minTx; x <= maxTx; x++) {
    for (let y = minTy; y <= maxTy; y++) {
      tiles.push({ z: tz, x, y });
    }
  }
  return { tiles, minWorldX, minWorldY, tileScalePx };
}

function ringsToSvgPath(
  rings: MvtPoint[][],
  tx: number,
  ty: number,
  extent: number,
  tileScalePx: number,
  minWorldX: number,
  minWorldY: number,
  close: boolean,
): string {
  const parts: string[] = [];
  const pxScale = tileScalePx / extent;
  const offsetX = tx * tileScalePx - minWorldX;
  const offsetY = ty * tileScalePx - minWorldY;

  for (const ring of rings) {
    if (ring.length === 0) continue;
    for (let i = 0; i < ring.length; i++) {
      const sx = offsetX + ring[i][0] * pxScale;
      const sy = offsetY + ring[i][1] * pxScale;
      parts.push(`${i === 0 ? 'M' : 'L'}${fmt(sx)},${fmt(sy)}`);
    }
    if (close) parts.push('Z');
  }
  return parts.join('');
}

interface PlaceLabel {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  /** Position in its tile: basemaps write the most important places first. */
  readonly order: number;
}

/**
 * Most important labels first, dropping those cut by the edge or overlapping.
 * That also removes repeats: a tile carries the places of its neighbours around
 * its edges, at the same position.
 */
function pickLabels(
  candidates: readonly PlaceLabel[],
  width: number,
  height: number,
): PlaceLabel[] {
  const halfWidth = (label: PlaceLabel) =>
    ([...label.text].length * LABEL_CHAR_PX) / 2;
  const kept: PlaceLabel[] = [];
  for (const label of [...candidates].sort((a, b) => a.order - b.order)) {
    if (kept.length === MAX_LABELS) break;
    const half = halfWidth(label);
    const fits =
      label.x - half >= 2 &&
      label.x + half <= width - 2 &&
      label.y >= LABEL_HEIGHT_PX &&
      label.y <= height - 24;
    const overlaps = kept.some(
      (other) =>
        Math.abs(other.x - label.x) < half + halfWidth(other) &&
        Math.abs(other.y - label.y) < LABEL_HEIGHT_PX,
    );
    if (fits && !overlaps) kept.push(label);
  }
  return kept;
}

function roadStyle(
  feature: MvtFeature,
  palette: StaticPalette,
): { stroke: string; width: number } {
  const kind = String(
    feature.tags['kind'] ??
      feature.tags['class'] ??
      feature.tags['highway'] ??
      '',
  );
  if (kind === 'highway' || kind === 'motorway' || kind === 'trunk') {
    return { stroke: palette.highway, width: 3.4 };
  }
  if (
    kind === 'major_road' ||
    kind === 'primary' ||
    kind === 'secondary' ||
    kind === 'tertiary'
  ) {
    return { stroke: palette.majorRoad, width: 2.2 };
  }
  return { stroke: palette.minorRoad, width: 1.3 };
}

function renderLayerBuckets(
  decodedTiles: Array<{ coord: TileCoordinate; tile: DecodedMvtTile }>,
  minWorldX: number,
  minWorldY: number,
  tileScalePx: number,
  width: number,
  height: number,
  palette: StaticPalette,
): string[] {
  const earthPaths: string[] = [];
  const parkPaths: string[] = [];
  const waterPaths: string[] = [];
  const buildingPaths: string[] = [];
  const roadPaths: string[] = [];
  const candidates: PlaceLabel[] = [];

  for (const { coord, tile } of decodedTiles) {
    for (const layer of tile.layers) {
      const lname = layer.name.toLowerCase();
      for (const [order, feat] of layer.features.entries()) {
        if (feat.geometry.length === 0) continue;

        if (
          feat.type === 'POLYGON' &&
          (lname === 'earth' || lname === 'landuse' || lname === 'landcover')
        ) {
          const kind = String(feat.tags['kind'] ?? feat.tags['class'] ?? '');
          const isPark =
            kind.includes('park') ||
            kind.includes('forest') ||
            kind.includes('wood') ||
            kind.includes('grass') ||
            kind.includes('nature');
          const d = ringsToSvgPath(
            feat.geometry,
            coord.x,
            coord.y,
            layer.extent,
            tileScalePx,
            minWorldX,
            minWorldY,
            true,
          );
          if (d) {
            if (isPark) parkPaths.push(d);
            else if (lname === 'earth') earthPaths.push(d);
          }
        } else if (feat.type === 'POLYGON' && lname === 'water') {
          const d = ringsToSvgPath(
            feat.geometry,
            coord.x,
            coord.y,
            layer.extent,
            tileScalePx,
            minWorldX,
            minWorldY,
            true,
          );
          if (d) waterPaths.push(d);
        } else if (
          feat.type === 'POLYGON' &&
          (lname === 'buildings' || lname === 'building')
        ) {
          const d = ringsToSvgPath(
            feat.geometry,
            coord.x,
            coord.y,
            layer.extent,
            tileScalePx,
            minWorldX,
            minWorldY,
            true,
          );
          if (d) buildingPaths.push(d);
        } else if (
          feat.type === 'LINESTRING' &&
          (lname === 'roads' || lname === 'transportation')
        ) {
          const d = ringsToSvgPath(
            feat.geometry,
            coord.x,
            coord.y,
            layer.extent,
            tileScalePx,
            minWorldX,
            minWorldY,
            false,
          );
          if (d) {
            const style = roadStyle(feat, palette);
            roadPaths.push(
              `<path d="${d}" fill="none" stroke="${style.stroke}" stroke-width="${style.width}" stroke-linecap="round" stroke-linejoin="round"/>`,
            );
          }
        } else if (
          feat.type === 'POINT' &&
          (lname === 'places' || lname === 'place')
        ) {
          const name = feat.tags['name'];
          if (typeof name === 'string' && name.trim().length > 0) {
            const pt = feat.geometry[0]?.[0];
            if (pt) {
              const pxScale = tileScalePx / layer.extent;
              const sx = coord.x * tileScalePx - minWorldX + pt[0] * pxScale;
              const sy = coord.y * tileScalePx - minWorldY + pt[1] * pxScale;
              candidates.push({ x: sx, y: sy, text: name.trim(), order });
            }
          }
        }
      }
    }
  }

  // Tiles overlap a little and one path holds them all. The default `nonzero`
  // rule fills the overlap (holes are wound the other way, as MVT requires);
  // `evenodd` would leave it empty.
  const out: string[] = [];
  if (earthPaths.length > 0) {
    out.push(`<path d="${earthPaths.join('')}" fill="${palette.land}"/>`);
  }
  if (parkPaths.length > 0) {
    out.push(`<path d="${parkPaths.join('')}" fill="${palette.park}"/>`);
  }
  if (waterPaths.length > 0) {
    out.push(`<path d="${waterPaths.join('')}" fill="${palette.water}"/>`);
  }
  if (buildingPaths.length > 0) {
    out.push(
      `<path d="${buildingPaths.join('')}" fill="${palette.building}"/>`,
    );
  }
  if (roadPaths.length > 0) {
    out.push(`<g>${roadPaths.join('')}</g>`);
  }
  const labels = pickLabels(candidates, width, height);
  if (labels.length > 0) {
    const labelNodes = labels.map(
      (l) =>
        `<text x="${fmt(l.x)}" y="${fmt(l.y)}" font-family="sans-serif" font-size="11" font-weight="600" text-anchor="middle" fill="${palette.labelText}" stroke="${palette.labelHalo}" stroke-width="2.5" paint-order="stroke">${escapeXml(l.text)}</text>`,
    );
    out.push(`<g>${labelNodes.join('')}</g>`);
  }
  return out;
}

function renderOverlays(
  req: StaticMapRequest,
  minWorldX: number,
  minWorldY: number,
  palette: StaticPalette,
): string[] {
  const out: string[] = [];
  if (req.path.length >= 2) {
    const pts = req.path.map(([lat, lng]) => {
      const [wx, wy] = latLngToWorldPx(lat, lng, req.zoom);
      return `${fmt(wx - minWorldX)},${fmt(wy - minWorldY)}`;
    });
    out.push(
      `<polyline points="${pts.join(' ')}" fill="none" stroke="${palette.pathStroke}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }

  for (const marker of req.markers) {
    const [wx, wy] = latLngToWorldPx(marker.lat, marker.lng, req.zoom);
    const sx = wx - minWorldX;
    const sy = wy - minWorldY;
    const color = sanitizeMarkerColor(marker.color);
    const pin = [
      `<g transform="translate(${fmt(sx)},${fmt(sy)})">`,
      `<path d="M0,0 C-5,-8 -10,-13 -10,-19 A10,10 0 1,1 10,-19 C10,-13 5,-8 0,0 Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8"/>`,
      marker.label
        ? `<text x="0" y="-15.5" font-family="sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#FFFFFF">${escapeXml(marker.label.slice(0, 3))}</text>`
        : `<circle cx="0" cy="-19" r="3.5" fill="#FFFFFF"/>`,
      `</g>`,
    ].join('');
    out.push(pin);
  }

  return out;
}

/**
 * Render an SVG static map image from decoded MVT basemap tiles plus optional markers and paths.
 */
export async function renderStaticMapSvg(
  req: StaticMapRequest,
  fetchTile: TileFetcher,
  maxTileZoom = MAX_MVT_ZOOM,
): Promise<string> {
  const palette = PALETTES[req.theme];
  const { tiles, minWorldX, minWorldY, tileScalePx } = visibleTilesForViewport(
    req.centerLat,
    req.centerLng,
    req.zoom,
    req.width,
    req.height,
    maxTileZoom,
  );

  const decodedTiles: Array<{ coord: TileCoordinate; tile: DecodedMvtTile }> =
    [];
  const rawBuffers = await Promise.all(
    tiles.map(async (coord) => ({
      coord,
      buf: await fetchTile(coord.z, coord.x, coord.y),
    })),
  );

  for (const entry of rawBuffers) {
    if (!entry.buf || entry.buf.length === 0) continue;
    decodedTiles.push({
      coord: entry.coord,
      tile: await decodeMvt(entry.buf),
    });
  }

  const baseElements = renderLayerBuckets(
    decodedTiles,
    minWorldX,
    minWorldY,
    tileScalePx,
    req.width,
    req.height,
    palette,
  );
  const overlayElements = renderOverlays(req, minWorldX, minWorldY, palette);

  const attrWidth = 205;
  const attrX = Math.max(4, req.width - attrWidth - 6);
  const attrY = Math.max(4, req.height - 20);
  const attribution = [
    `<g>`,
    `<rect x="${attrX}" y="${attrY}" width="${attrWidth}" height="16" rx="3" fill="${palette.attributionBg}"/>`,
    `<text x="${attrX + 6}" y="${attrY + 11.5}" font-family="sans-serif" font-size="9.5" fill="${palette.attributionText}">© OpenAfricaMaps · © OpenStreetMap</text>`,
    `</g>`,
  ].join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${req.width}" height="${req.height}" viewBox="0 0 ${req.width} ${req.height}">`,
    `<rect width="${req.width}" height="${req.height}" fill="${palette.background}"/>`,
    ...baseElements,
    ...overlayElements,
    attribution,
    `</svg>`,
  ].join('');
}
