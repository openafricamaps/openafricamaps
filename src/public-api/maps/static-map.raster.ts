import sharp from 'sharp';

export type StaticMapFormat = 'svg' | 'png' | 'webp';

export interface RasterizeStaticMapOptions {
  readonly format: Exclude<StaticMapFormat, 'svg'>;
  readonly width: number;
  readonly height: number;
  readonly scale?: 1 | 2;
  readonly quality?: number;
}

const MAX_RASTER_DIMENSION = 2560;

/**
 * Converts a generated OpenAfricaMaps SVG static map into PNG or WebP
 * suitable for WhatsApp/Open Graph previews, PDFs, email receipts and mobile apps.
 */
export async function rasterizeStaticSvg(
  svg: string,
  options: RasterizeStaticMapOptions,
): Promise<Buffer> {
  const scale = options.scale === 2 ? 2 : 1;
  const outWidth = Math.min(
    MAX_RASTER_DIMENSION,
    Math.max(64, options.width * scale),
  );
  const outHeight = Math.min(
    MAX_RASTER_DIMENSION,
    Math.max(64, options.height * scale),
  );
  const quality = Math.min(
    100,
    Math.max(10, Math.round(options.quality ?? 85)),
  );

  const pipeline = sharp(Buffer.from(svg, 'utf8'), {
    density: 72 * scale,
  }).resize(outWidth, outHeight, { fit: 'fill' });

  if (options.format === 'png') {
    return pipeline.png({ compressionLevel: 6 }).toBuffer();
  }
  return pipeline.webp({ quality }).toBuffer();
}
