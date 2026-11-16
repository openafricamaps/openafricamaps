import { Logger } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Gabarits statiques de style (`assets/styles/<id>.json`), mis en cache en
 * production seulement (relus à chaque appel en développement).
 */
export class StyleTemplates {
  private readonly logger = new Logger('MapsService');
  private readonly cache = new Map<string, Record<string, unknown>>();

  load(id: string): Record<string, unknown> | null {
    if (process.env.NODE_ENV === 'test') return null;
    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && this.cache.has(id)) return this.cache.get(id)!;

    const path = this.resolvePath(id);
    if (!path) return null;
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<
        string,
        unknown
      >;
      if (isProd) this.cache.set(id, parsed);
      return parsed;
    } catch (err) {
      this.logger.warn(
        `Impossible de charger le gabarit de style ${id} (${path}) : ${err}`,
      );
      return null;
    }
  }

  private resolvePath(id: string): string | null {
    const candidates = [
      join(process.cwd(), 'assets', 'styles', `${id}.json`),
      join(__dirname, '..', '..', '..', 'assets', 'styles', `${id}.json`),
      join(__dirname, '..', '..', 'assets', 'styles', `${id}.json`),
    ];
    return candidates.find((p) => existsSync(p)) ?? null;
  }
}
