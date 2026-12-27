import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { ApiError } from '../common/api-error.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { images } from '../db/schema.js';

export const MAX_UPLOAD_BYTES = 6_000_000;
/** Une photo de 12 000 × 12 000 points pèse peu mais remplit la mémoire une fois ouverte. */
const MAX_PIXELS = 40_000_000;
const SIDE = 720;

@Injectable()
export class ImagesService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Relit la photo et la réécrit en WebP carré. Ce qui n'est pas une image est
   * refusé, et rien du fichier d'origine ne reste : ni script caché, ni position
   * GPS du téléphone.
   */
  async save(shopId: string, upload: Buffer): Promise<string> {
    let data: Buffer;
    try {
      const picture = sharp(upload, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
      const { format } = await picture.metadata();
      if (!['jpeg', 'png', 'webp'].includes(format ?? '')) throw new Error(format);
      data = await picture.rotate().resize(SIDE, SIDE, { fit: 'cover' }).webp({ quality: 78 }).toBuffer();
    } catch {
      throw new ApiError(400, 'BAD_IMAGE', 'Envoyez une photo JPEG, PNG ou WebP.', 'photo');
    }
    const [image] = await this.db.insert(images).values({ shopId, data }).returning({ id: images.id });
    return image!.id;
  }

  async read(id: string): Promise<Buffer> {
    const [image] = await this.db.select({ data: images.data }).from(images).where(eq(images.id, id));
    if (!image) throw ApiError.notFound();
    return image.data;
  }
}
