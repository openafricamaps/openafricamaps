import { GeoJobType } from '@prisma/client';
import {
  JOB_STEPS,
  initialSteps,
  progressFromSteps,
  type JobStep,
} from './job-steps';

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
