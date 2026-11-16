import type { DatasetGroup, DatasetItem } from './dataset.types';
import { PLACES_DATASETS } from './places.datasets';
import { BOUNDARY_DATASETS, LOCALITY_DATASETS } from './territory.datasets';

/**
 * Le vocabulaire du pilotage géographique.
 *
 * RÈGLE QUI GOUVERNE CE FICHIER — un administrateur ne connaît pas
 * OpenStreetMap, et ne doit pas avoir à l'apprendre. Il coche « Pharmacies »,
 * jamais `amenity=pharmacy`. Il choisit « Routes nationales », jamais
 * `highway=trunk`.
 *
 * La correspondance vers les sélecteurs OSM existe — elle est indispensable au
 * moteur d'import — mais elle vit ICI, dans une couche de traduction, et ne
 * franchit jamais la frontière de l'API d'administration. C'est la même
 * doctrine que `roads.types.ts` pour l'API publique : le tag est un détail de
 * provenance, pas un élément du contrat.
 *
 * Catalogue de l'import d'un pays (IMPORT_COUNTRY) : découpage administratif,
 * villes et quartiers, lieux. Les rues nommées sont importées avec les
 * localités ; l'eau, la verdure et le réseau routier complet relèvent du fond
 * de carte et du routage, construits depuis l'extrait OSM.
 */
export const DATASET_CATALOG: DatasetGroup[] = [
  BOUNDARY_DATASETS,
  LOCALITY_DATASETS,
  PLACES_DATASETS,
];

/** Index plat des jeux de données, pour valider une sélection en O(1). */
export const DATASET_BY_KEY = new Map<string, DatasetItem>(
  DATASET_CATALOG.flatMap((group) =>
    group.items.map((item) => [item.key, item]),
  ),
);

/**
 * Sélection par défaut : tout ce sans quoi OpenAfricaMaps ne fonctionne pas.
 *
 * Un administrateur qui valide le formulaire sans rien décocher doit obtenir
 * une plateforme opérationnelle. Le décor, lui, reste à cocher explicitement —
 * il multiplie le volume traité sans rien rendre interrogeable.
 */
export function defaultDatasetKeys(): string[] {
  return [...DATASET_BY_KEY.values()]
    .filter((item) => item.essential)
    .map((item) => item.key);
}

/**
 * Vue du catalogue destinée à l'API d'administration.
 *
 * `osmSelectors` en est RETIRÉ : c'est ce qui garantit qu'aucun tag OSM
 * n'atteint l'interface, même si quelqu'un renvoie un jour l'objet entier par
 * mégarde.
 */
export function publicDatasetCatalog() {
  return DATASET_CATALOG.map((group) => ({
    key: group.key,
    label: group.label,
    description: group.description,
    // `source` EST exposée, contrairement aux sélecteurs : savoir qu'une donnée
    // vient d'une source officielle plutôt que de la cartographie collaborative
    // change la confiance qu'on lui accorde. C'est une information
    // d'administration, pas un détail d'implémentation.
    items: group.items.map(({ key, label, source, storage, essential }) => ({
      key,
      label,
      source,
      storage,
      essential,
    })),
  }));
}
