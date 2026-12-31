import { Controller, Get, Header, Req } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Request } from 'express';
import { defaultLanguage } from '../../settings/languages';
import { legalPage } from '../legal/legal-page';

/**
 * Self-hosted legal / data attribution page (`GET /legal`), reachable in one
 * click from the compact OpenAfricaMaps map badge (ODbL / CC-BY-IGO compliant).
 */
@Controller('legal')
export class LegalController {
  @Get()
  @ApiExcludeEndpoint()
  @Header('Content-Type', 'text/html; charset=utf-8')
  // Short: the operator can change its name and its contact.
  @Header('Cache-Control', 'public, max-age=3600')
  @Header('Vary', 'Accept-Language')
  legal(@Req() req: Request): string {
    const usual = defaultLanguage() === 'fr' ? 'fr' : 'en';
    const asked = req.headers['accept-language']
      ? req.acceptsLanguages('fr', 'en')
      : usual;
    return legalPage(asked === 'fr' || asked === 'en' ? asked : usual);
  }
}
