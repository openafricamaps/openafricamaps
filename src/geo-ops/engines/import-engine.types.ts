import type { DatasetItem } from '../catalog/dataset.types';

/** Ce qu'une étape d'import rapporte. */
export interface ImportOutcome {
  processed: number;
  created: number;
  updated: number;
  /** Rows removed because OSM no longer contains them. */
  deleted: number;
  /** Objets écartés : géométrie inexploitable, type non servi. */
  skipped: number;
  failed: number;
  /** Détail court affiché sous l'étape dans l'interface. */
  detail?: string;
}

export function emptyOutcome(): ImportOutcome {
  return {
    processed: 0,
    created: 0,
    updated: 0,
    deleted: 0,
    skipped: 0,
    failed: 0,
  };
}

/** Emprise de travail, en degrés. */
export interface ImportBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface ImportContext {
  countryId: string;
  countryCode: string;
  /** Région du fournisseur, ex. « mali ». */
  osmRegion: string | null;
  /** Geofabrik region of the extract, e.g. "africa/mali". */
  region: string;
  bounds: ImportBounds;
  /** Jeux de données demandés par l'administrateur, déjà validés. */
  datasets: DatasetItem[];
  /** Début de l'exécution — sert de repère de fraîcheur. */
  runStartedAt: Date;
  /** Remonte un message lisible dans le journal du travail. */
  log: (message: string, level?: 'info' | 'warn' | 'error') => Promise<void>;
}
