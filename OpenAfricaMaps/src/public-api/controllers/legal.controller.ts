import { Controller, Get, Header, Req } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { defaultLanguage } from '../../settings/languages';
import { legalPage } from '../legal/legal-page';

/**
 * Self-hosted legal / data attribution page (`GET /legal`), reachable in one
 * click from the compact OpenAfricaMaps map badge (ODbL / CC-BY-IGO compliant).
 */
@Controller('legal')
export class LegalController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiExcludeEndpoint()
  @Header('Content-Type', 'text/html; charset=utf-8')
  // Short: the operator can change its name and its contact.
  @Header('Cache-Control', 'public, max-age=3600')
  @Header('Vary', 'Accept-Language')
  async legal(@Req() req: Request): Promise<string> {
    const usual = defaultLanguage() === 'fr' ? 'fr' : 'en';
    const asked = req.headers['accept-language']
      ? req.acceptsLanguages('fr', 'en')
      : usual;
    const countries = await this.prisma.country.findMany({
      where: { status: 'READY' },
      select: { name: true, boundarySource: true },
      orderBy: { name: 'asc' },
    });
    return legalPage(
      asked === 'fr' || asked === 'en' ? asked : usual,
      countries,
    );
  }
}
