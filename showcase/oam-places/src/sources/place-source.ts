import type { Bounds, Place, Position, SourceId } from '@/domain/place';

/** Une recherche, toujours du plus proche au plus loin de `near`. */
export interface PlaceQuery {
  near: Position;
  bounds?: Bounds;
  radiusMeters?: number;
  localityId?: string;
  category?: string;
  text?: string;
  openNow?: boolean;
  limit: number;
}

export interface PlacePage {
  places: Place[];
  /** À rendre tel quel pour la page suivante ; null sur la dernière. */
  nextCursor: string | null;
}

/** Endroit où l'on compte : un rectangle de la carte. */
export interface CountQuery {
  bounds: Bounds;
}

/**
 * Une source de lieux du guide. Le guide en a deux : OpenAfricaMaps et sa
 * propre base. Une troisième s'ajoute dans `directory.ts`, sans toucher à
 * l'interface ni aux pages.
 */
export interface PlaceSource {
  readonly id: SourceId;
  list(query: PlaceQuery, cursor?: string): Promise<PlacePage>;
  /** Null quand la source ne connaît pas ce lieu. */
  get(id: string): Promise<Place | null>;
  /** Nombre de lieux par catégorie. */
  count(query: CountQuery): Promise<Record<string, number>>;
  /**
   * Parmi ces lieux d'une autre source, ceux que celle-ci remplace : leur
   * version d'origine disparaît des résultats.
   */
  replaced?(ids: string[]): Promise<Set<string>>;
}

/** La source ne répond pas : les autres continuent sans elle. */
export class SourceUnavailable extends Error {
  constructor(
    readonly source: SourceId,
    cause: unknown,
  ) {
    super(`La source « ${source} » ne répond pas`, { cause });
    this.name = 'SourceUnavailable';
  }
}
