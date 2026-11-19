import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { MetricsService } from './metrics.service';

@Controller('metrics')
@SkipThrottle()
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  scrape(
    @Req() req: Request,
    @Query('token') queryToken: string | undefined,
    @Res() res: Response,
  ): void {
    const requiredToken = process.env.OAM_METRICS_TOKEN?.trim();
    if (requiredToken) {
      const auth = req.headers.authorization;
      const presented = auth?.startsWith('Bearer ')
        ? auth.slice(7).trim()
        : (queryToken?.trim() ?? '');
      if (!presented || !safeTokenEquals(presented, requiredToken)) {
        throw new UnauthorizedException('Invalid metrics token.');
      }
    }

    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(this.metrics.renderPrometheus());
  }
}

function safeTokenEquals(a: string, b: string): boolean {
  const da = createHash('sha256').update(a).digest();
  const db = createHash('sha256').update(b).digest();
  return timingSafeEqual(da, db);
}
