import 'server-only';
import sharp from 'sharp';
import type { Position } from '@/domain/place';
import { city, env } from '@/lib/env';
import { largestLocalities, type LocalityMix } from './guide-index';

/**
 * La carte de l'accueil : une image de la ville, dessinée une fois par
 * OpenAfricaMaps, et les quartiers posés dessus à leur vraie place. Une image
 * arrive vite, là où une carte animée demanderait un mégaoctet de code.
 */

/** Largeur double de la hauteur ; les quartiers occupent les deux tiers droits. */
const WIDTH = 1280;
const HEIGHT = 640;
/** Où tombe le milieu des quartiers dans l'image, de gauche à droite. */
const FOCUS = 0.7;
const PINS = 14;

/** Le monde fait 256 pixels au zoom 0, comme dans l'API des images de carte. */
const worldX = ({ longitude }: Position) => ((longitude + 180) / 360) * 256;
const worldY = ({ latitude }: Position) => {
  const sin = Math.sin((latitude * Math.PI) / 180);
  return (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * 256;
};
const fromWorld = (x: number, y: number): Position => ({
  longitude: (x / 256) * 360 - 180,
  latitude: (Math.atan(Math.sinh(Math.PI * (1 - y / 128))) * 180) / Math.PI,
});

interface Frame {
  center: Position;
  zoom: number;
}

function frameOf(points: readonly Position[]): Frame {
  if (points.length < 2) return { center: city().center, zoom: 12 };
  const xs = points.map(worldX);
  const ys = points.map(worldY);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fit = Math.min(
    Math.log2((WIDTH * 0.46) / Math.max(right - left, 1e-6)),
    Math.log2((HEIGHT * 0.68) / Math.max(bottom - top, 1e-6)),
  );
  const zoom = Math.floor(Math.min(15, Math.max(8, fit)) * 10) / 10;
  const x = (left + right) / 2 - ((FOCUS - 0.5) * WIDTH) / 2 ** zoom;
  const { latitude, longitude } = fromWorld(x, (top + bottom) / 2);
  return { center: { latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)) }, zoom };
}

export interface CityPin {
  area: LocalityMix;
  /** En pourcentage de l'image. */
  left: number;
  top: number;
  /** Garde sa place sur un écran étroit. */
  always: boolean;
}

/** Deux étiquettes ne se recouvrent pas ; la plus fournie passe d'abord. */
function spread(pins: readonly CityPin[], width: number): CityPin[] {
  const kept: CityPin[] = [];
  const size = (pin: CityPin) => pin.area.name.length * 7 + 56;
  for (const pin of pins) {
    const clear = kept.every((other) => {
      const dx = (Math.abs(pin.left - other.left) / 100) * width;
      const dy = (Math.abs(pin.top - other.top) / 100) * (width / 2);
      return dx > (size(pin) + size(other)) / 2 + 6 || dy > 38;
    });
    if (clear) kept.push(pin);
  }
  return kept;
}

export async function cityMap(): Promise<{ frame: string; pins: CityPin[] }> {
  const areas = await largestLocalities(PINS);
  const { center, zoom } = frameOf(areas.map((area) => area.center));
  const scale = 2 ** zoom;
  const all = areas.map((area) => ({
    area,
    left: 50 + (((worldX(area.center) - worldX(center)) * scale) / WIDTH) * 100,
    top: 50 + (((worldY(area.center) - worldY(center)) * scale) / HEIGHT) * 100,
    always: false,
  }));
  const wide = spread(all, 1000);
  const narrow = new Set(spread(wide, 600));
  return {
    frame: `${center.latitude},${center.longitude},${zoom}`,
    pins: wide.map((pin) => ({ ...pin, always: narrow.has(pin) })),
  };
}

const images = new Map<string, Promise<Buffer>>();

/** L'image, gardée en mémoire. Une panne n'est pas gardée : on redemande. */
export function cityMapImage(theme: 'light' | 'dark', { center, zoom }: Frame): Promise<Buffer> {
  const key = `${theme}:${center.latitude},${center.longitude},${zoom}`;
  let image = images.get(key);
  if (!image) {
    if (images.size > 8) images.clear();
    image = draw(theme, center, zoom);
    image.catch(() => images.delete(key));
    images.set(key, image);
  }
  return image;
}

/** Le cadrage du moment : l'adresse de l'image ne commande pas un dessin quelconque. */
export async function currentFrame(): Promise<Frame> {
  return frameOf((await largestLocalities(PINS)).map((area) => area.center));
}

async function draw(theme: 'light' | 'dark', center: Position, zoom: number): Promise<Buffer> {
  const { OAM_URL, OAM_API_KEY } = env();
  const query = new URLSearchParams({
    center: `${center.latitude},${center.longitude}`,
    zoom: String(zoom),
    size: `${WIDTH}x${HEIGHT}`,
    format: 'svg',
    theme,
  });
  const answer = await fetch(`${OAM_URL.replace(/\/$/, '')}/maps/static?${query}`, {
    headers: OAM_API_KEY ? { Authorization: `Bearer ${OAM_API_KEY}` } : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!answer.ok) throw new Error(`Image de la ville : ${answer.status}`);
  // Sans les noms ni l'encart des crédits : la page écrit les siens.
  const drawing = (await answer.text()).replace(/<rect[^>]*rgba\([^>]*\/>/g, '').replace(/<text\b[\s\S]*?<\/text>/g, '');
  return sharp(Buffer.from(drawing), { unlimited: true }).resize(1920).webp({ quality: 72 }).toBuffer();
}
