import { Controller, Get } from '@nestjs/common';
import { z } from 'zod';
import type { Place } from '@contract';
import { fields, Filter } from '../common/zod-pipe.js';
import { OamService } from '../oam/oam.service.js';

const at = z.object({ latitude: fields.latitude, longitude: fields.longitude });

/** « Où est ce point ? », avec le même texte que sur la commande. */
@Controller('geo')
export class GeoController {
  constructor(private readonly oam: OamService) {}

  @Get('place')
  place(@Filter(at) point: z.infer<typeof at>): Promise<Place> {
    return this.oam.describe(point);
  }
}
