import { Controller, Get, Param, Res, Req } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { MapsService } from '../maps/maps.service';
import { isMapStyleId } from '../maps/map-styles';
import { PublicApiEndpoint } from '../decorators/public-endpoint.decorator';
import { PublicApiError } from '../public-api.errors';
import type { PublicRequest } from '../guards/api-key.guard';
import { publicBaseUrl } from '../public-base-url';

/**
 * Fonds de carte.
 *
 * OpenAfricaMaps LOCAL MAP PIPELINE : les tuiles viennent de Martin (voir
 * `MapsService`), un serveur auto-hébergé branché sur PostGIS. Un client
 * MapLibre les demande DIRECTEMENT à Martin — l'URL de la source vectorielle
 * du `style.json` pointe dessus, voir `MapsService.style()`.
 *
 * **La réponse d'un style n'est pas enveloppée.** MapLibre attend un
 * `style.json` au format MapLibre, pas un `{ data: … }`. Le contrat de l'API
 * cède ici devant un format qui ne nous appartient pas : c'est une
 * spécification publique, et l'envelopper rendrait le style illisible par
 * tout outil cartographique.
 */
@ApiTags('Public · Maps')
@Controller('maps')
@PublicApiEndpoint()
export class PublicMapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('styles')
  @ApiOperation({
    summary: 'Lister les fonds de carte disponibles',
    description:
      "Chaque entrée porte l'URL à passer à MapLibre. N'oubliez pas d'y ajouter votre clé : `?key=VOTRE_CLÉ`.",
  })
  catalogue(@Req() req: PublicRequest) {
    const baseUrl = publicBaseUrl(req);

    const styles = this.maps.catalogue(baseUrl);
    return {
      data: styles,
      meta: {
        count: styles.length,
        selfHostedTiles: this.maps.selfHosted(),
      },
    };
  }

  @Get('metadata')
  @ApiOperation({
    summary: 'Configuration cartographique de bas niveau',
    description:
      "Pour un SDK qui pilote MapLibre lui-même plutôt que de charger `style.json` tel quel : source vectorielle, glyphs, sprite, et où l'API a réellement des données (`coverage`). N'y cherchez pas la liste des styles : voir `stylesUrl`.",
  })
  async metadata(@Req() req: PublicRequest) {
    const baseUrl = publicBaseUrl(req);

    return {
      data: await this.maps.metadata(
        baseUrl,
        req.headers.host,
        req.headers['x-forwarded-proto'] as string | undefined,
      ),
    };
  }

  @Get('styles/:id')
  @ApiOperation({
    summary: 'Obtenir un style MapLibre',
    description:
      'Réponse au format `style.json` de la spécification MapLibre, à passer directement à `new maplibregl.Map({ style: … })`.',
  })
  @ApiParam({
    name: 'id',
    example: 'standard',
    enum: ['standard', 'dark', 'navigation', 'realistic', 'drive'],
  })
  async style(
    @Param('id') id: string,
    @Req() req: PublicRequest,
    @Res() res: Response,
  ): Promise<void> {
    // Un `.json` final est naturel pour qui écrit l'URL à la main ; l'accepter
    // évite un 404 qui ne s'explique pas.
    const rawId = id.replace(/\.json$/i, '');
    const styleId = rawId === 'black' ? 'dark' : rawId;

    if (!isMapStyleId(styleId)) {
      throw PublicApiError.notFound(
        `Style « ${styleId} » inconnu. Voir /maps/styles.`,
      );
    }

    const isProd = process.env.NODE_ENV === 'production';
    res.setHeader(
      'Cache-Control',
      isProd ? 'public, max-age=120' : 'no-cache, no-store, must-revalidate',
    );
    res.json(
      await this.maps.style(
        styleId,
        req.headers.host,
        req.headers['x-forwarded-proto'] as string | undefined,
      ),
    );
  }
}
