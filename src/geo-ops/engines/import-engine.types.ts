/**
 * Les points de remplacement du pipeline géographique.
 *
 * POURQUOI DES INTERFACES PLUTÔT QUE DU CODE DIRECT
 * OpenAfricaMaps possède sa base officielle ; OSM n'y entre qu'à l'import (la future
 * comparaison OSM proposera des corrections, sans jamais écrire). Changer de moteur (osmium,
 * osm2pgsql…) doit rester un CHANGEMENT DE CLASSE, jamais une réécriture.
 *
 * Aucun type propre à un fournisseur ne franchit cette frontière. C'est la même
 * règle que `RoutingProvider` pour le moteur d'itinéraires, et elle a déjà
 * prouvé sa valeur : brancher un OSRM auto-hébergé y est une variable
 * d'environnement.
 */

import type { DatasetItem } from '../catalog/dataset.types';

/** Ce qu'une étape d'import rapporte, quel que soit le moteur. */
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

/**
 * Un moteur d'import.
 *
 * Implémentation actuelle : extrait `.osm.pbf` lu par osmium, à l'échelle d'un
 * pays. Overpass a été retiré — quota partagé, limite d'emprise, résultats
 * divergents. `osm2pgsql` reste envisageable si le volume l'impose un jour.
 *
 * `supports()` existe pour que le pipeline SAUTE proprement un jeu de données
 * qu'aucun moteur ne sait traiter, avec un message explicite — plutôt que de
 * faire croire à un import qui n'a pas eu lieu.
 */
export interface CountryImportEngine {
  readonly name: string;
  supports(datasetKey: string): boolean;
  /**
   * Le moteur peut-il tourner dans cet environnement ?
   *
   * Facultatif — un moteur sans prérequis ne l'implémente pas. Il existe pour
   * l'import hors ligne, qui exige Docker : mieux vaut sauter l'étape avec un
   * message clair QUE d'échouer au milieu d'un import, après le téléchargement
   * de 173 Mo.
   */
  isAvailable?(): Promise<boolean>;
  run(context: ImportContext, datasets: DatasetItem[]): Promise<ImportOutcome>;
}
