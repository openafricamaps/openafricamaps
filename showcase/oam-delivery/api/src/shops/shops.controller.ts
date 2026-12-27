import { Controller, Get } from '@nestjs/common';
import { z } from 'zod';
import type { Shop, ShopCard } from '@contract';
import { Public } from '../auth/auth.decorators.js';
import { fields, Filter, Id } from '../common/zod-pipe.js';
import { shopKind } from '../db/schema.js';
import { ShopsService } from './shops.service.js';

const flag = z
  .enum(['0', '1'])
  .default('0')
  .transform((value) => value === '1');

const where = z
  .object({ latitude: fields.latitude.optional(), longitude: fields.longitude.optional() })
  .transform(({ latitude, longitude }) =>
    latitude === undefined || longitude === undefined ? null : { latitude, longitude },
  );

const search = z.object({
  q: z.string().trim().max(60).optional(),
  kind: z.enum(shopKind.enumValues).optional(),
  open: flag,
  delivering: flag,
  /** Ouest, sud, est, nord. */
  bounds: z
    .string()
    .transform((text) => text.split(',').map(Number))
    .pipe(z.tuple([z.number(), z.number(), z.number(), z.number()]))
    .optional(),
});

/** Le marché se regarde sans compte. */
@Public()
@Controller('shops')
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Get()
  search(
    @Filter(where) near: z.infer<typeof where>,
    @Filter(search) filters: z.infer<typeof search>,
  ): Promise<ShopCard[]> {
    return this.shops.search({ near, ...filters });
  }

  @Get(':id')
  read(@Id() id: string, @Filter(where) near: z.infer<typeof where>): Promise<Shop> {
    return this.shops.read(id, near);
  }
}
