import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Sonde de vie de l'hébergeur (Render) : répond sans toucher à rien.
   * `GET /health` appelle Martin et OSRM ; sondé toutes les quelques secondes,
   * il tiendrait éveillés ces services gratuits et brûlerait leurs heures.
   */
  @Get('live')
  @Public()
  @ApiOperation({ summary: 'Liveness probe (no dependency checked)' })
  live() {
    return { status: 'ok' };
  }

  @Get()
  @Public()
  @ApiOperation({ summary: 'Health check endpoint' })
  async check() {
    let dbStatus = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'error';
    }

    const redisHealthy = await this.redis.healthCheck();
    const redisStatus = redisHealthy ? 'ok' : 'disconnected';

    const [martinStatus, osrmStatus] = await Promise.all([
      this.checkMartin(),
      this.checkOsrm(),
    ]);

    return {
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbStatus,
        redis: redisStatus,
        martin: martinStatus,
        osrm: osrmStatus,
      },
    };
  }

  /** Martin sert les tuiles hors du process Node — un simple GET /catalog suffit à prouver qu'il répond. */
  private async checkMartin(): Promise<'ok' | 'error'> {
    const martinUrl = (
      process.env.MARTIN_URL?.trim() || 'http://localhost:3300'
    ).replace(/\/+$/, '');
    try {
      const res = await fetch(`${martinUrl}/catalog`, {
        signal: AbortSignal.timeout(3000),
      });
      return res.ok ? 'ok' : 'error';
    } catch {
      return 'error';
    }
  }

  /**
   * OSRM est un service externe au process Node — un itinéraire réel court
   * prouve qu'il route. `OSRM_BASE_URL` peut porter plusieurs URL séparées
   * par des virgules (repli en cascade, voir `osrm.provider.ts`) : on ne
   * vérifie que la première, l'instance réellement utilisée en premier.
   */
  private async checkOsrm(): Promise<'ok' | 'error'> {
    const first = (process.env.OSRM_BASE_URL ?? 'http://localhost:5001')
      .split(',')[0]
      ?.trim();
    const osrmUrl = (first || 'http://localhost:5001').replace(/\/+$/, '');
    try {
      const res = await fetch(
        `${osrmUrl}/route/v1/driving/-8.0028,12.6392;-8.0018,12.6392`,
        { signal: AbortSignal.timeout(3000) },
      );
      if (!res.ok) return 'error';
      const body = (await res.json()) as { code?: string };
      return body.code === 'Ok' ? 'ok' : 'error';
    } catch {
      return 'error';
    }
  }
}
