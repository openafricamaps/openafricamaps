/**
 * Où atterrit un jeu de données.
 *
 * La distinction n'est pas cosmétique, c'est la décision de stockage la plus
 * lourde du système :
 *
 * - `database` — ce qu'on INTERROGE par nom, attribut ou proximité. Va en
 *   PostgreSQL/PostGIS, coûte des index, se synchronise finement.
 * - `tiles` — ce qu'on AFFICHE seulement. Les bâtiments d'un pays entier
 *   représentent de très loin le plus gros volume d'OSM et ne sont jamais
 *   interrogés par attribut : leur place est dans des tuiles vectorielles.
 *
 * Mettre le décor en base ferait exploser le stockage pour zéro requête utile.
 */
export type DatasetStorage = 'database' | 'tiles';

/**
 * D'où vient réellement un jeu de données.
 *
 * ⚠️ TOUT NE VIENT PAS D'OPENSTREETMAP, et confondre les deux sources
 * détruirait des données correctes. Chiffres relevés pour le Mali en
 * septembre 2026 (en-tête de l'ancien script `import-cod-ab.ts`) :
 *
 *                officiel   COD-AB     OSM
 *     régions      19+1      20  ✅    11 ⚠️
 *     cercles     159+1     160  ✅    49 ❌
 *
 * Importer les découpages administratifs depuis OSM remplacerait 160 cercles
 * exacts par 49 approximatifs. La source qui FAIT AUTORITÉ sur le découpage du
 * territoire est COD-AB — les *Common Operational Datasets* d'OCHA, produits
 * avec les instituts statistiques nationaux.
 *
 * OSM garde toute sa valeur là où COD-AB ne descend pas : les localités et les
 * quartiers, qu'aucun organisme ne publie.
 */
export type DatasetSource = 'osm' | 'cod_ab';

export interface DatasetItem {
  key: string;
  label: string;
  source: DatasetSource;
  /**
   * Sélecteurs OSM correspondants. DÉTAIL INTERNE : consommé par le moteur
   * d'import, jamais renvoyé par l'API d'administration.
   *
   * VIDE pour un jeu qui ne vient pas d'OSM — c'est ce qui rend structurellement
   * impossible qu'un moteur OSM prétende savoir importer des découpages
   * administratifs.
   */
  osmSelectors: string[];
  storage: DatasetStorage;
  /**
   * Coché par défaut parce que OpenAfricaMaps ne fonctionne pas sans. Un administrateur
   * qui valide le formulaire sans rien changer doit obtenir une plateforme qui
   * marche, pas un squelette à compléter.
   */
  essential: boolean;
}

export interface DatasetGroup {
  key: string;
  label: string;
  description: string;
  items: DatasetItem[];
}
