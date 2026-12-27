import { Controller, Get } from '@nestjs/common';
import { z } from 'zod';
import type { Place } from '@contract';
import { Filter, spot } from '../common/zod-pipe.js';
import { OamService } from '../oam/oam.service.js';

@Controller('geo')
export class GeoController {
  constructor(private readonly oam: OamService) {}

  /** Dit un point à l'africaine : quartier, repère, Plus Code. */
  @Get('describe')
  describe(@Filter(spot) at: z.infer<typeof spot>): Promise<Place> {
    return this.oam.describe(at, at.name);
  }
}
