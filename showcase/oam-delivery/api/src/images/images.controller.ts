import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.decorators.js';
import { Id } from '../common/zod-pipe.js';
import { ImagesService } from './images.service.js';

@Public()
@Controller('images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  @Get(':id')
  async read(@Id() id: string, @Res() response: Response): Promise<void> {
    const data = await this.images.read(id);
    response
      .set({
        'content-type': 'image/webp',
        // Une photo changée reçoit un nouvel identifiant : celle-ci ne bouge plus.
        'cache-control': 'public, max-age=31536000, immutable',
        'cross-origin-resource-policy': 'cross-origin',
      })
      .send(data);
  }
}
