import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { MetricsService } from './metrics.service';

@Controller('metrics')
@Throttle({ default: { ttl: 60_000, limit: 30 } })
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  scrape(@Req() req: Request, @Res() res: Response): void {
    const requiredToken = process.env.OAM_METRICS_TOKEN?.trim();
    const isProd = process.env.NODE_ENV?.trim().toLowerCase() === 'production';
    if (!requiredToken && isProd) {
      throw new ServiceUnavailableException(
        'Metrics endpoint is disabled in production: set OAM_METRICS_TOKEN to enable it.',
      );
    }

    if (requiredToken) {
      const auth = req.headers.authorization;
      const presented = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!presented || !safeTokenEquals(presented, requiredToken)) {
        throw new UnauthorizedException('Invalid metrics token.');
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(this.metrics.renderPrometheus());
  }
}

function safeTokenEquals(a: string, b: string): boolean {
  const da = createHash('sha256').update(a).digest();
  const db = createHash('sha256').update(b).digest();
  return timingSafeEqual(da, db);
}
