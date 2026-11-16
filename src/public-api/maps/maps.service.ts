import { Injectable, Logger } from '@nestjs/common';
import { PublicGeoService } from '../public-geo.service';
import {
  mapSourceConfigFromEnv,
  martinTilesUrl,
  reachableFrom,
  type MapSourceConfig,
} from './map-sources';
import { dynamicStyle, styleFromTemplate } from './style-builder';
import { StyleTemplates } from './style-templates';
import {
  MAP_STYLES,
  type MapStyleDescriptor,
  type MapStyleId,
} from './styles/map-style-catalog';

/**
 * Assemble les `style.json` servis par l'API.
 *
 * OpenAfricaMaps LOCAL MAP PIPELINE (voir docker-compose.yml) : la source vectorielle
 * est désormais TOUJOURS Martin, un serveur de tuiles auto-hébergé branché
 * directement sur PostGIS — plus de choix de fournisseur, plus de repli, plus
 * de circuit breaker : il n'y a qu'UNE source, locale, toujours disponible en
 * développement.
 *
 * `MARTIN_URL` pointe le conteneur `martin` (voir docker-compose.yml) —
 * `http://localhost:3001` en local, `http://martin:3000` depuis un autre
 * conteneur Docker. Les COUCHES (segments/waterways/water_bodies/green_areas/
 * admin_area) sont combinées en UNE tuile par la « composite source » de
 * Martin — une requête, un GET, toutes les couches en un seul document MVT.
 *
 * Ce service reste le SEUL point d'entrée HTTP (`/maps/styles`,
 * `/maps/metadata`, `/maps/styles/:id`).
 */

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);
  private readonly config: MapSourceConfig = mapSourceConfigFromEnv();
  private readonly templates = new StyleTemplates();

  constructor(private readonly geo: PublicGeoService) {}

  /** Le catalogue, tel que le renvoie `/maps/styles`. */
  catalogue(baseUrl: string): Array<MapStyleDescriptor & { url: string }> {
    return MAP_STYLES.map((style) => ({
      ...style,
      url: `${baseUrl}/maps/styles/${style.id}`,
    }));
  }

  /** Toujours vrai désormais : Martin est le seul fournisseur, et il est local. */
  selfHosted(): boolean {
    return true;
  }

  /**
   * Ce qu'il faut à un SDK pour configurer MapLibre sans appeler `/maps/styles`
   * en premier — la config de bas niveau, pas le catalogue.
   */
  async metadata(
    baseUrl: string,
    requestHost?: string,
    proto?: string,
  ): Promise<Record<string, unknown>> {
    const config = reachableFrom(this.config, requestHost, proto);
    const countries = await this.geo.listCountries();
    return {
      primaryStyleUrl: `${baseUrl}/maps/styles/standard`,
      stylesUrl: `${baseUrl}/maps/styles`,
      vectorSource: {
        type: 'xyz',
        url: martinTilesUrl(config),
        format: 'pbf',
      },
      glyphs: config.glyphsUrl ?? null,
      sprite: config.spriteUrl ?? null,
      selfHosted: true,
      coverage: { countries: countries.map((c) => c.code) },
    };
  }

  /**
   * `style.json` complet, prêt pour MapLibre : gabarit de `assets/styles/` s'il
   * existe, sinon composition dynamique. Synchrone, mais le contrat reste une
   * `Promise` pour les appelants.
   */
  style(
    id: MapStyleId,
    requestHost?: string,
    proto?: string,
  ): Promise<Record<string, unknown>> {
    const config = reachableFrom(this.config, requestHost, proto);
    const template = this.templates.load(id);
    return Promise.resolve(
      template
        ? styleFromTemplate(id, template, config)
        : dynamicStyle(id, config),
    );
  }

  /** Journalise la provenance des tuiles au démarrage — pas dans chaque réponse. */
  onModuleInit(): void {
    this.logger.log(
      `Tuiles servies par Martin (local) — ${this.config.martinUrl}`,
    );
  }
}
