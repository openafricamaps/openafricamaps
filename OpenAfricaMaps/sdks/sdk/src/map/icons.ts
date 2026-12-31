import { ICONS } from './icons-data';

/** A ready-made icon, drawn inside the dot of a marker. */
export type OamIcon = keyof typeof ICONS;

/** Names of the ready-made icons. */
export const OAM_ICONS = Object.keys(ICONS) as readonly OamIcon[];

/** Your own picture, drawn in place of the dot of a marker. */
export interface OamMarkerImage {
  /**
   * PNG, JPEG, WebP or SVG. On another site than the page, that site must allow
   * it (CORS).
   */
  url: string;
  /** Longest side, in pixels. 40 by default. */
  size?: number;
}

/** What the map engine receives. */
export interface EngineImage {
  id: string;
  data: ImageBitmap | ImageData;
  options: { pixelRatio: number; sdf: boolean };
}

export const IMAGE_SIZE = 40;

/** Undefined for a name that is not one: the marker keeps its dot. */
export function imageId(
  icon: OamIcon | OamMarkerImage | undefined,
): string | undefined {
  if (typeof icon === 'string') {
    return Object.hasOwn(ICONS, icon) ? `oam-sdk-icon-${icon}` : undefined;
  }
  return icon?.url
    ? `oam-sdk-image-${icon.size ?? IMAGE_SIZE}-${icon.url}`
    : undefined;
}

export async function loadImage(
  icon: OamIcon | OamMarkerImage,
): Promise<EngineImage> {
  const id = imageId(icon)!;
  if (typeof icon !== 'string') {
    const ratio = Math.max(1, Math.ceil(devicePixelRatio));
    const data = await loadPicture(icon.url, (icon.size ?? IMAGE_SIZE) * ratio);
    return { id, data, options: { pixelRatio: ratio, sdf: false } };
  }
  // Not a `data:` address, which the policy of the page may refuse.
  const bytes = Uint8Array.from(atob(ICONS[icon]), (one) => one.charCodeAt(0));
  const data = await createImageBitmap(
    new Blob([bytes], { type: 'image/png' }),
    // The distances are in the transparency: they must come out untouched.
    { premultiplyAlpha: 'none', colorSpaceConversion: 'none' },
  );
  return { id, data, options: { pixelRatio: 2, sdf: true } };
}

/** At its final size: the map engine makes large pictures look jagged. */
async function loadPicture(url: string, side: number): Promise<ImageData> {
  const picture = new Image();
  picture.crossOrigin = 'anonymous';
  picture.src = url;
  try {
    await picture.decode();
  } catch {
    throw new Error(`OamMap: the marker image ${url} did not load.`);
  }
  // An SVG may not say its size.
  const width = picture.naturalWidth || side;
  const height = picture.naturalHeight || side;
  const scale = side / Math.max(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
