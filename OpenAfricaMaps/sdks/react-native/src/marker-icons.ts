import { useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';
import { ICONS } from './icons-data';

/** A ready-made icon, drawn inside the dot of a marker. */
export type OamIcon = keyof typeof ICONS;

/** Names of the ready-made icons. */
export const OAM_ICONS = Object.keys(ICONS) as readonly OamIcon[];

/** Your own picture, drawn in place of the dot of a marker. */
export interface OamMarkerImage {
  /** `require('./logo.png')`, or the address of a PNG, JPEG or WebP. */
  source: number | { uri: string };
  /** Longest side on the screen. 40 by default. */
  size?: number;
}

export type MarkerIcon = OamIcon | OamMarkerImage;

export const IMAGE_SIZE = 40;

/** Undefined for a name that is not one: the marker keeps its dot. */
export function imageId(icon: MarkerIcon | undefined): string | undefined {
  if (typeof icon === 'string') {
    return Object.hasOwn(ICONS, icon) ? `oam-sdk-icon-${icon}` : undefined;
  }
  if (!icon) return undefined;
  const uri = Image.resolveAssetSource(icon.source)?.uri;
  return uri ? `oam-sdk-image-${uri}` : undefined;
}

interface MapImage {
  source: number | { uri: string; scale?: number };
  sdf: boolean;
}

/**
 * The images for the map engine, and the longest side of each: a marker keeps
 * its dot until the size of its picture is known, and if it does not load.
 */
export function useMarkerImages(markers: readonly { icon?: MarkerIcon }[]): {
  images: Record<string, MapImage>;
  sides: Record<string, number>;
} {
  // The same object while the same icons are asked for: markers often move.
  const asked = [
    ...new Set(markers.flatMap(({ icon }) => imageId(icon) ?? [])),
  ].sort();
  const key = JSON.stringify(asked);
  const images = useMemo(() => {
    const found: Record<string, MapImage> = {};
    for (const { icon } of markers) {
      const id = imageId(icon);
      if (!icon || !id || found[id]) continue;
      found[id] =
        typeof icon === 'string'
          ? {
              source: {
                uri: `data:image/png;base64,${ICONS[icon]}`,
                scale: 2,
              },
              sdf: true,
            }
          : { source: icon.source, sdf: false };
    }
    return found;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const [measured, setMeasured] = useState<Record<string, number>>({});
  useEffect(() => {
    let shown = true;
    for (const [id, { source, sdf }] of Object.entries(images)) {
      if (sdf || typeof source === 'number') continue;
      Image.getSize(
        source.uri,
        (width, height) => {
          if (!shown || !(Math.max(width, height) > 0)) return;
          setMeasured((sides) => ({ ...sides, [id]: Math.max(width, height) }));
        },
        () =>
          console.warn(`OamMap: the marker image ${source.uri} did not load.`),
      );
    }
    return () => {
      shown = false;
    };
  }, [images]);

  const sides = useMemo(() => {
    const known = { ...measured };
    for (const [id, { source }] of Object.entries(images)) {
      if (typeof source !== 'number') continue;
      const asset = Image.resolveAssetSource(source);
      if (asset) known[id] = Math.max(asset.width ?? 0, asset.height ?? 0);
    }
    return known;
  }, [images, measured]);
  return { images, sides };
}
