import { Body, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { publicDatasetCatalog } from '../catalog/dataset-catalog';
import { GeoCountryAdminService } from '../countries/geo-country-admin.service';
import { GeoCountryQueryService } from '../countries/geo-country-query.service';
import { COUNTRY_OPS_LABELS } from '../country-ops-status';
import {
  CreateCountryDto,
  SetScheduleDto,
  ToggleCountryDto,
} from '../dto/geo-ops.dto';
import { GeoAdminController } from '../geo-admin-controller.decorator';
import { JOB_TYPE_AVAILABILITY } from '../jobs/job-type-availability';

/**
 * Pilotage géographique — surface INTERNE `/v1/admin/geo`.
 *
 * ⚠️ Rien ici n'appartient à l'API publique `/v1`. Ces routes déclenchent
 * des travaux lourds et modifient le référentiel : elles sont réservées au
 * back-office, derrière session et permissions.
 *
 * CHAQUE ACTION DANGEREUSE A SA PROPRE PERMISSION, et non une permission
 * « admin » globale : lancer un import de pays et consulter des statistiques ne
 * relèvent pas du même niveau de confiance.
 *
 * ⚠️ Après déploiement, lancer `pnpm sync:permissions` — sans quoi ces routes
 * sont refusées à TOUT LE MONDE, administrateurs compris, puisque les
 * permissions n'existent pas encore en base.
 */
@GeoAdminController()
export class GeoCountriesController {
  constructor(
    private readonly countries: GeoCountryQueryService,
    private readonly admin: GeoCountryAdminService,
  ) {}

  @Get('datasets')
  @ApiOperation({
    summary: 'Catalogue des jeux de données importables',
    description:
      'Vocabulaire OpenAfricaMaps uniquement — aucun tag OpenStreetMap n’est exposé. `storage` indique si le jeu alimente la base (interrogeable) ou les tuiles (affichage seul).',
  })
  datasets() {
    return {
      groups: publicDatasetCatalog(),
      statusLabels: COUNTRY_OPS_LABELS,
      // Ce que l'interface doit savoir pour ne JAMAIS proposer un bouton qui
      // ne peut qu'échouer. Servi depuis la même source que la garde du
      // service : les deux ne peuvent pas se contredire.
      jobTypes: JOB_TYPE_AVAILABILITY,
    };
  }

  @Get('catalog')
  @ApiOperation({
    summary: 'Catalogue complet des 54 pays africains avec état d’installation',
  })
  catalog() {
    return this.countries.listCatalog();
  }

  @Get('countries')
  @ApiOperation({
    summary: 'Pays configurés, avec état de pilotage et compteurs',
  })
  listCountries() {
    return this.countries.listCountries();
  }

  @Get('countries/:countryId')
  @ApiOperation({
    summary: 'Détail d’un pays — accepte l’identifiant ou le code ISO',
  })
  findCountry(@Param('countryId') countryId: string) {
    return this.countries.findCountry(countryId);
  }

  @Post('countries')
  @ApiOperation({
    summary: 'Ajouter un pays au périmètre',
    description:
      'Le pays est créé INACTIF : il ne contient encore aucune donnée. L’activation est la dernière étape de l’import.',
  })
  createCountry(@Body() dto: CreateCountryDto) {
    return this.admin.createCountry(dto);
  }

  @Patch('countries/:countryId/enabled')
  @ApiOperation({
    summary: 'Activer ou désactiver un pays pour l’API publique',
    description:
      'Bascule réversible : les données et les contributions sont conservées.',
  })
  setEnabled(
    @Param('countryId') countryId: string,
    @Body() dto: ToggleCountryDto,
  ) {
    return this.admin.setEnabled(countryId, dto.enabled);
  }

  @Patch('countries/:countryId/schedule')
  @ApiOperation({
    summary: 'Set the OSM update schedule of a country',
    description:
      'manual, daily, weekly, monthly or a cron expression; null = default.',
  })
  setSchedule(
    @Param('countryId') countryId: string,
    @Body() dto: SetScheduleDto,
  ) {
    return this.admin.setSchedule(countryId, dto.schedule ?? null);
  }
}
