import { GeoJobType } from '@prisma/client';
import {
  DATASET_BY_KEY,
  DATASET_CATALOG,
  defaultDatasetKeys,
  publicDatasetCatalog,
} from './catalog/dataset-catalog';
import {
  JOB_STEPS,
  initialSteps,
  progressFromSteps,
  type JobStep,
} from './jobs/job-steps';

/**
 * Le catalogue et les étapes du pilotage géographique.
 *
 * LE TEST QUI COMPTE LE PLUS vérifie qu'aucun tag OpenStreetMap n'atteint
 * l'interface d'administration. Un administrateur coche « Pharmacies » ; il n'a
 * pas à savoir que cela s'écrit `amenity=pharmacy`, et il ne doit jamais le
 * voir. La correspondance existe — elle est indispensable au moteur — mais elle
 * reste derrière la frontière.
 */

describe('Catalogue des jeux de données', () => {
  it('n’expose AUCUN tag OSM à l’administration', () => {
    const serialized = JSON.stringify(publicDatasetCatalog());

    // Le test qui doit échouer le jour où quelqu'un renvoie l'objet interne.
    expect(serialized).not.toContain('osmSelectors');
    expect(serialized).not.toContain('amenity=');
    expect(serialized).not.toContain('highway=');
    expect(serialized).not.toContain('admin_level');
  });

  it('sert des libellés lisibles par un humain', () => {
    const groups = publicDatasetCatalog();
    const labels = groups.flatMap((g) => g.items.map((i) => i.label));

    expect(labels).toContain('Villes, villages et quartiers');
  });

  it('garde une clé unique par jeu de données', () => {
    const keys = DATASET_CATALOG.flatMap((g) => g.items.map((i) => i.key));
    // Une clé en double ferait silencieusement disparaître un jeu de l'index.
    expect(new Set(keys).size).toBe(keys.length);
    expect(DATASET_BY_KEY.size).toBe(keys.length);
  });

  it('stores localities and places in the database', () => {
    expect(DATASET_BY_KEY.get('localities.osm')?.storage).toBe('database');
    expect(DATASET_BY_KEY.get('places.pharmacies')?.storage).toBe('database');
  });

  it('sélectionne par défaut de quoi faire fonctionner la plateforme', () => {
    const defaults = defaultDatasetKeys();

    // Un administrateur qui valide sans rien décocher doit obtenir une
    // territoire complet. Les routes n'en font pas partie : elles viennent du
    // graphe (IMPORT_GRAPH, étape 2) ; les lieux ne s'importent plus avec le
    // pays.
    expect(defaults).toEqual(
      expect.arrayContaining([
        'localities.osm',
        'boundaries.adm3',
        'places.pharmacies',
        'places.health',
      ]),
    );
  });

  /**
   * LE TEST LE PLUS IMPORTANT DE CE FICHIER.
   *
   * Les découpages administratifs viennent de COD-AB (OCHA), pas d'OSM.
   * Chiffres relevés pour le Mali : COD-AB donne 160 cercles, OSM en donne 49.
   * Un import de « cercles » depuis OSM ne serait pas une approximation, ce
   * serait une destruction de données correctes.
   */
  describe('Provenance des limites administratives', () => {
    const ADMIN_LEVELS = [
      'boundaries.country',
      'boundaries.adm1',
      'boundaries.adm2',
      'boundaries.adm3',
    ];

    it('attribue les découpages à COD-AB, jamais à OSM', () => {
      for (const key of ADMIN_LEVELS) {
        expect(DATASET_BY_KEY.get(key)?.source).toBe('cod_ab');
      }
    });

    it('ne leur donne AUCUN sélecteur OSM', () => {
      // Sans sélecteur, aucun moteur OSM ne peut prétendre savoir les importer.
      // La protection est structurelle, pas déclarative.
      for (const key of ADMIN_LEVELS) {
        expect(DATASET_BY_KEY.get(key)?.osmSelectors).toEqual([]);
      }
    });

    it('ne mélange AUCUNE source dans le groupe administratif', () => {
      // Un groupe à deux sources est incompréhensible pour qui le lit : on ne
      // sait plus ce qui fait autorité. Le découpage administratif est
      // intégralement COD-AB, sans exception.
      const group = DATASET_CATALOG.find((g) => g.key === 'boundaries')!;
      expect(group.items.every((i) => i.source === 'cod_ab')).toBe(true);
    });

    it('déclare une source pour CHAQUE jeu de données', () => {
      for (const item of DATASET_BY_KEY.values()) {
        expect(['osm', 'cod_ab']).toContain(item.source);
      }
    });

    it('donne un sélecteur à tout jeu déclaré OSM, et à eux seuls', () => {
      for (const item of DATASET_BY_KEY.values()) {
        if (item.source === 'osm') {
          expect(item.osmSelectors.length).toBeGreaterThan(0);
        } else {
          expect(item.osmSelectors).toEqual([]);
        }
      }
    });

    it('expose la source à l’administration', () => {
      // Savoir qu'une donnée vient d'une source officielle plutôt que de la
      // cartographie collaborative change la confiance qu'on lui accorde.
      const serialized = JSON.stringify(publicDatasetCatalog());
      expect(serialized).toContain('cod_ab');
    });
  });

  it('lists the groups of a country import, in import order', () => {
    // Boundaries (COD-AB) first, then localities and places (OSM extract).
    expect(DATASET_CATALOG.map((g) => g.key)).toEqual([
      'boundaries',
      'localities',
      'places',
    ]);

    // Chaque groupe est homogène : une seule source par groupe.
    for (const group of DATASET_CATALOG) {
      const sources = new Set(group.items.map((i) => i.source));
      expect(sources.size).toBe(1);
    }
  });
});

describe('Étapes d’un travail', () => {
  it('déclare des étapes pour CHAQUE type de travail', () => {
    for (const type of Object.values(GeoJobType)) {
      // Un type sans étapes afficherait une progression vide à l'utilisateur.
      expect(JOB_STEPS[type]?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('démarre toutes les étapes en attente', () => {
    const steps = initialSteps(GeoJobType.IMPORT_COUNTRY);

    expect(steps.every((s) => s.status === 'pending')).toBe(true);
    expect(steps.map((s) => s.key)).toContain('localities');
  });

  it('dérive l’avancement des étapes, jamais d’une saisie', () => {
    const steps: JobStep[] = [
      { key: 'a', label: 'A', status: 'done' },
      { key: 'b', label: 'B', status: 'done' },
      { key: 'c', label: 'C', status: 'running' },
      { key: 'd', label: 'D', status: 'pending' },
    ];

    // Un pourcentage arbitraire finit toujours par contredire la liste
    // affichée juste en dessous.
    expect(progressFromSteps(steps)).toBe(50);
  });

  it('compte une étape sautée comme franchie', () => {
    const steps: JobStep[] = [
      { key: 'a', label: 'A', status: 'done' },
      { key: 'b', label: 'B', status: 'skipped' },
    ];

    // Sauter le décor non demandé ne doit pas bloquer la barre à 50 %.
    expect(progressFromSteps(steps)).toBe(100);
  });

  it('ne compte pas une étape en échec', () => {
    const steps: JobStep[] = [
      { key: 'a', label: 'A', status: 'done' },
      { key: 'b', label: 'B', status: 'failed' },
    ];

    expect(progressFromSteps(steps)).toBe(50);
  });

  it('rend 0 sans étapes plutôt que de diviser par zéro', () => {
    expect(progressFromSteps([])).toBe(0);
  });

  it('orders the country import: boundaries, then localities, then places', () => {
    const keys = JOB_STEPS.IMPORT_COUNTRY.map((s) => s.key);

    // Localities and places attach to boundaries: importing them first would
    // leave their administrative attachment empty.
    expect(keys[0]).toBe('boundaries');
    expect(keys.indexOf('staging')).toBeLessThan(keys.indexOf('localities'));
    expect(keys.indexOf('localities')).toBeLessThan(keys.indexOf('places'));
    expect(keys[keys.length - 1]).toBe('stats');
  });
});
