import { Controller, Get, UseFilters, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { isSwaggerEnabled } from '../../bootstrap/swagger';
import { EnvelopeInterceptor } from '../interceptors/envelope.interceptor';
import { PublicExceptionFilter } from '../filters/public-exception.filter';
import { PUBLIC_API_RESOURCES } from './root-resources';
import { availableModes } from '../routing/osrm/osrm.config';
import { currentFeatures } from './root-capabilities';

/**
 * Point d'entrée de l'API publique.
 *
 * Volontairement SANS authentification : un développeur qui découvre OpenAfricaMaps doit
 * pouvoir vérifier que l'API répond avant même d'avoir une clé. La liste des
 * ressources vit dans `root-resources.ts`, celle des fonctionnalités dans
 * `root-capabilities.ts`.
 */
@ApiTags('Public · Service')
@Controller()
@UseInterceptors(EnvelopeInterceptor)
@UseFilters(PublicExceptionFilter)
export class PublicRootController {
  @Get()
  @ApiOperation({ summary: 'Point d’entrée et découverte de l’API' })
  root() {
    const swaggerEnabled = isSwaggerEnabled();
    const resources = swaggerEnabled
      ? PUBLIC_API_RESOURCES
      : Object.fromEntries(
          Object.entries(PUBLIC_API_RESOURCES).filter(([k]) => k !== 'docs'),
        );
    return {
      data: {
        name: 'OpenAfricaMaps API',
        version: 'v1',
        ...(swaggerEnabled ? { documentation: '/v1/docs' } : {}),
        resources,
        authentication:
          'When the installation requires keys: "Authorization: Bearer <key>", or ?key= for URLs loaded by the browser (styles, tiles).',
      },
    };
  }

  // Explicit `v1/health` path (excluded from global prefix alongside `/health`)
  // so NestJS never collides this client probe with HealthController's `/health`.
  @Get('v1/health')
  @ApiOperation({ summary: 'État du service, destiné aux clients' })
  health() {
    return { data: { status: 'ok', timestamp: new Date().toISOString() } };
  }

  @Get('capabilities')
  @ApiOperation({
    summary: 'Fonctionnalités disponibles sur cette API',
    description:
      "Pensé pour un SDK qui active ou masque des fonctionnalités selon la version de l'API en face de lui, sans dépendre d'un numéro de version à interpréter.",
  })
  capabilities() {
    return {
      data: {
        version: 'v1',
        features: currentFeatures(),
        modes: availableModes(),
      },
    };
  }
}
