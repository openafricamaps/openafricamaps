import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';
import type { Response } from 'express';

/** Marqueur : une réponse déjà enveloppée par le contrôleur n'est pas ré-enveloppée. */
export interface EnvelopedPayload {
  data: unknown;
  meta?: Record<string, unknown>;
  attribution?: AttributionEntry[];
}

export interface AttributionEntry {
  source: string;
  license: string;
  url?: string;
}

/**
 * Attribution ODbL.
 *
 * Ce bloc n'est PAS décoratif : les données de lieux et d'itinéraires de OpenAfricaMaps
 * dérivent d'OpenStreetMap, sous licence ODbL, qui impose l'attribution et le
 * partage à l'identique. Le renvoyer sur chaque réponse est ce qui permet aux
 * clients de s'y conformer sans avoir à le savoir.
 */
export const OSM_ATTRIBUTION: AttributionEntry = {
  source: 'OpenStreetMap',
  license: 'ODbL-1.0',
  url: 'https://www.openstreetmap.org/copyright',
};

/**
 * Attribution CC BY-IGO des frontières administratives.
 *
 * Les régions, cercles, départements et communes servis par l'API proviennent
 * des *Common Operational Datasets* d'OCHA, sous licence CC BY-IGO — qui impose
 * l'attribution au même titre que l'ODbL. Servir une donnée sous licence
 * attributive sans la nommer est une infraction, et le bloc `attribution` est
 * le seul endroit où un client peut l'apprendre.
 */
export const COD_AB_ATTRIBUTION: AttributionEntry = {
  source: 'OCHA — Common Operational Datasets (COD-AB)',
  license: 'CC-BY-IGO',
  url: 'https://data.humdata.org/dashboards/cod',
};

/** Les deux pays dont les limites viennent d'ailleurs, hors OpenStreetMap. */
export const OTHER_BOUNDARIES_ATTRIBUTION: AttributionEntry = {
  source: 'FAO — GAUL 2024 (Congo), World Bank (Togo)',
  license: 'CC-BY-4.0',
  url: 'https://creativecommons.org/licenses/by/4.0/',
};

/**
 * Attribution par défaut de toute réponse publique.
 *
 * Toutes les sources y figurent systématiquement plutôt que d'être choisies
 * selon l'endpoint : un lieu porte le nom de sa commune, donc de la donnée
 * COD-AB, et un raisonnement au cas par cas finirait par en oublier une.
 */
export const DEFAULT_ATTRIBUTION: AttributionEntry[] = [
  OSM_ATTRIBUTION,
  COD_AB_ATTRIBUTION,
  OTHER_BOUNDARIES_ATTRIBUTION,
];

function isEnveloped(value: unknown): value is EnvelopedPayload {
  return typeof value === 'object' && value !== null && 'data' in value;
}

/**
 * Uniformise la forme de toutes les réponses publiques.
 *
 * Une API dont les réponses changent de forme d'un endpoint à l'autre force le
 * développeur à relire la documentation à chaque appel. Ici, `data`, `meta` et
 * `attribution` sont toujours au même endroit.
 */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((payload: unknown) => {
        const body: EnvelopedPayload = isEnveloped(payload)
          ? payload
          : { data: payload };

        return {
          data: body.data,
          meta: body.meta ?? {},
          attribution: body.attribution ?? DEFAULT_ATTRIBUTION,
          requestId: res.getHeader('X-Request-Id') ?? undefined,
        };
      }),
    );
  }
}
