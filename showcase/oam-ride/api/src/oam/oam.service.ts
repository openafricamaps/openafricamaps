import { Injectable, Logger } from '@nestjs/common';
import {
  OamApiError,
  OamClient,
  type DirectionsResult,
  type MatrixResult,
  type OamEnvelope,
  type TransportMode,
} from '@openafricamaps/sdk';
import type { Line, Place, Point, VehicleKind } from '@contract';
import { ApiError } from '../common/api-error.js';
import { config } from '../config.js';
import { chunk, lengthOf, thin, type Fix } from '../domain/track.js';

const MODES: Record<VehicleKind, TransportMode> = { moto: 'motorcycle', car: 'driving' };
/** Limite de `mapMatching` et des origines de `matrix`, côté serveur OAM. */
const MATCH_POINTS = 100;
export const MATRIX_ORIGINS = 25;
/** Au-delà, une trace est allégée : 800 points font huit requêtes. */
const TRACK_POINTS = 800;

/**
 * La seule porte vers OpenAfricaMaps, avec la clé privée.
 *
 * Un refus du service (400, 404…) et une panne ne se traitent pas pareil : le
 * premier dit que la demande est impossible, la seconde qu'il faut réessayer.
 */
@Injectable()
export class OamService {
  private readonly logger = new Logger('OpenAfricaMaps');
  private readonly oam = new OamClient({
    baseUrl: config().OAM_URL,
    apiKey: config().OAM_API_KEY,
    // Quelqu'un attend devant son écran : 15 s et deux reprises seraient trop.
    timeoutMs: 6_000,
    maxRetries: 1,
  });

  /** Trajet entre deux points, ou une erreur claire s'il n'y a pas de route. */
  async route(from: Point, to: Point, kind: VehicleKind) {
    const { data, meta } = await this.ask(() =>
      this.oam.directions({ from, to, mode: MODES[kind] }),
    );
    const [route] = data.routes;
    if (!route || route.geometry.coordinates.length < 2) {
      throw new ApiError(422, 'NO_ROUTE', 'Aucune route ne relie ces deux points.');
    }
    return {
      distanceMeters: Math.round(route.distanceMeters),
      durationSeconds: Math.round(route.durationSeconds),
      geometry: route.geometry,
      carRoute: meta.modeFallback !== undefined,
    };
  }

  /** Itinéraire guidé : la réponse du SDK, que `useNavigation` lit telle quelle. */
  navigation(params: Parameters<OamClient['navigation']>[0]): Promise<OamEnvelope<DirectionsResult>> {
    return this.ask(() => this.oam.navigation(params));
  }

  /** Durée d'un trajet, en secondes. Null si le service est en panne. */
  async secondsTo(from: Point, to: Point, kind: VehicleKind): Promise<number | null> {
    try {
      const { data } = await this.oam.eta({ from, to, mode: MODES[kind] });
      return Math.round(data.durationSeconds);
    } catch (error) {
      this.warn('eta', error);
      return null;
    }
  }

  /** Temps de chaque chauffeur jusqu'au client. Null si le service est en panne. */
  async approach(origins: Point[], to: Point, kind: VehicleKind): Promise<MatrixResult | null> {
    try {
      const { data } = await this.oam.matrix({ origins, destinations: [to], mode: MODES[kind] });
      return data;
    } catch (error) {
      this.warn('matrix', error);
      return null;
    }
  }

  /**
   * Nom, repère et Plus Code d'un point. `name` est ce que la personne a choisi
   * dans la recherche : il reste le nom du lieu.
   */
  async describe(point: Point, name?: string | null): Promise<Place> {
    const { data } = await this.ask(() => this.oam.reverse(point, { lang: 'fr' }));
    const area = data.locality?.name ?? data.breadcrumb.at(-1)?.name ?? data.country.name;
    const landmark = data.landmark ? (data.humanAddress.split(', ')[0] ?? null) : null;
    const label = name?.trim() || area;
    // Le service donne souvent le lieu lui-même pour repère : on garde le quartier.
    const itself = data.landmark !== null && sameName(data.landmark.name, label);
    return {
      latitude: point.latitude,
      longitude: point.longitude,
      label,
      landmark: itself || !landmark ? (label === area ? null : area) : landmark,
      plusCode: data.plusCode.local,
    };
  }

  /** Quartier d'un point, pour les statistiques. */
  async areaOf(point: Point): Promise<string | null> {
    try {
      const { data } = await this.oam.reverse(point, { lang: 'fr' });
      return data.locality?.name ?? null;
    } catch (error) {
      this.warn('reverse', error);
      return null;
    }
  }

  /** Distance de chaque point au bord de la zone desservie : 0 s'il est dedans. */
  async distanceToArea(points: Point[]): Promise<number[]> {
    const { data } = await this.ask(() =>
      this.oam.geofence({
        // Le service refuse un champ de trop, comme le nom choisi dans la recherche.
        points: points.map(({ latitude, longitude }, index) => ({
          id: String(index),
          latitude,
          longitude,
        })),
        zones: [{ id: 'service', area: config().SERVICE_AREA }],
      }),
    );
    return points.map((_, index) => {
      const answer = data.find((one) => one.point === String(index));
      if (!answer || answer.inside.length > 0) return 0;
      return answer.nearest?.distanceMeters ?? Infinity;
    });
  }

  /**
   * Distance réellement roulée. La trace du téléphone zigzague : la recaler sur
   * les routes évite de facturer le bruit du GPS. Sans le service, on mesure la
   * trace allégée. Sans trace, null.
   */
  async driven(
    fixes: readonly Fix[],
    kind: VehicleKind,
  ): Promise<{ meters: number; matched: Line | null } | null> {
    let path = thin(fixes);
    if (path.length > TRACK_POINTS) {
      const step = path.length / TRACK_POINTS;
      path = Array.from({ length: TRACK_POINTS }, (_, i) => path[Math.floor(i * step)]!);
    }
    if (path.length < 3) return null;
    // Deux positions dans la même seconde, et le service écarte des points sans
    // le dire : 200 m au lieu de 3,9 km. Dans ce cas, il recale sans les heures.
    const seconds = path.map((fix) => Math.floor(fix.at / 1000));
    const timed = seconds.every((second, index) => index === 0 || second > seconds[index - 1]!);
    try {
      const parts = await Promise.all(
        chunk(path, MATCH_POINTS).map((points) =>
          this.oam.mapMatching({
            mode: MODES[kind],
            path: points.map((fix) => ({
              location: fix,
              timestamp: timed ? Math.floor(fix.at / 1000) : undefined,
              accuracyMeters: fix.accuracy ?? undefined,
            })),
          }),
        ),
      );
      const meters = parts.reduce((total, { data }) => total + data.distanceMeters, 0);
      const coordinates = parts.flatMap(({ data }) =>
        data.segments.flatMap((segment) => segment.geometry.coordinates),
      );
      const raw = lengthOf(path);
      // Un recalage très différent de la trace s'est trompé de rue.
      if (meters < raw * 0.6 || meters > raw * 1.6) return { meters: Math.round(raw), matched: null };
      return {
        meters: Math.round(meters),
        matched: coordinates.length > 1 ? { type: 'LineString', coordinates } : null,
      };
    } catch (error) {
      this.warn('mapMatching', error);
      return { meters: Math.round(lengthOf(path)), matched: null };
    }
  }

  private async ask<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof OamApiError && error.status < 500 && error.status !== 429) {
        if (error.status === 404 || error.status === 422 || /ROUTE/.test(error.code)) {
          throw new ApiError(422, 'NO_ROUTE', 'Aucune route ne relie ces deux points.');
        }
        this.warn(error.code, error);
        if (error.status === 401 || error.status === 403) throw ApiError.mapsDown();
        throw new ApiError(422, 'MAPS_REFUSED', 'Le service de cartes a refusé cette demande.');
      }
      this.warn('appel', error);
      throw ApiError.mapsDown();
    }
  }

  private warn(what: string, error: unknown): void {
    this.logger.warn(`${what} : ${error instanceof Error ? error.message : String(error)}`);
  }
}

function sameName(a: string, b: string): boolean {
  const plain = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  return plain(a) === plain(b);
}
