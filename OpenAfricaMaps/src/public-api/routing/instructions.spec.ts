import { phraseManeuver } from './instructions';
import { withInstructions } from './route-instructions-enrich';
import type { RouteManeuver } from './route-maneuver.types';
import type { RouteResult } from './routing.types';

/**
 * La formulation est une fonction pure : c'est ce qui la rend vérifiable ligne
 * à ligne, et ce qui a permis de la remonter de l'application vers l'API sans
 * rien casser.
 *
 * Ce qui est vérifié ici n'est pas « le texte est joli » mais des propriétés
 * qui, si elles cassent, trompent un conducteur.
 */

function maneuver(overrides: Partial<RouteManeuver> = {}): RouteManeuver {
  return {
    type: 'turn',
    modifier: 'right',
    streetName: 'Avenue Modibo Keïta',
    distanceMeters: 300,
    durationSeconds: 40,
    location: { latitude: 12.6392, longitude: -8.0028 },
    importance: 'normal',
    ...overrides,
  };
}

describe('formulation des manœuvres', () => {
  it('annonce la distance, l’action et la rue', () => {
    const { text } = phraseManeuver(maneuver());
    expect(text).toBe(
      'Dans 300 mètres, tu tournes à droite sur Avenue Modibo Keïta',
    );
  });

  it('nomme la sortie d’un rond-point', () => {
    const { text } = phraseManeuver(
      maneuver({ type: 'roundabout', modifier: undefined, exit: 3 }),
    );
    expect(text).toContain('troisième sortie');
  });

  it('reste compréhensible quand le rond-point n’a pas de numéro de sortie', () => {
    const { text } = phraseManeuver(
      maneuver({ type: 'roundabout', modifier: undefined, exit: undefined }),
    );
    expect(text).toContain('rond-point');
    expect(text).not.toContain('undefined');
  });

  it('omet la rue quand elle est inconnue, sans laisser de blanc', () => {
    const { text } = phraseManeuver(maneuver({ streetName: null }));
    expect(text).toBe('Dans 300 mètres, tu tournes à droite');
  });

  it('dit les deux virages d’une manœuvre combinée', () => {
    const { text, voice } = phraseManeuver(
      maneuver({
        secondary: { type: 'turn', modifier: 'left', streetName: 'Rue 224' },
      }),
    );

    // Annoncer seulement le premier ferait manquer le second, qui arrive trop
    // vite pour être annoncé à son tour.
    expect(text).toContain('à droite');
    expect(text).toContain('puis tout de suite à gauche');
    expect(voice).toBe('à droite puis à gauche');
  });

  it('nomme la destination à l’arrivée, quand elle est connue', () => {
    const { text } = phraseManeuver(
      maneuver({ type: 'arrive', modifier: undefined }),
      'fr',
      'Pharmacie du Point G',
    );
    expect(text).toContain('Pharmacie du Point G');
  });

  it('arrive sans destination nommée, sans deux-points orphelin', () => {
    const { text } = phraseManeuver(
      maneuver({ type: 'arrive', modifier: undefined }),
    );
    expect(text).toBe('Dans 300 mètres, tu arrives à destination');
  });

  describe('distances dites à voix haute', () => {
    it.each([
      [1500, '1,5 kilomètres'],
      [420, '400 mètres'],
      [347, '350 mètres'],
      [80, '80 mètres'],
      [3, '10 mètres'],
    ])('%i m se dit « %s »', (meters, expected) => {
      // Une distance au mètre près serait fausse — le GPS n'a pas cette
      // précision — et impossible à retenir au volant.
      expect(
        phraseManeuver(maneuver({ distanceMeters: meters })).text,
      ).toContain(expected);
    });
  });

  it('la version parlée est toujours plus courte que l’affichée', () => {
    const cases: RouteManeuver[] = [
      maneuver(),
      maneuver({ type: 'roundabout', modifier: undefined, exit: 2 }),
      maneuver({ type: 'arrive', modifier: undefined }),
      maneuver({
        secondary: { type: 'turn', modifier: 'left', streetName: null },
      }),
    ];

    // C'est ce qui empêche une annonce de se terminer APRÈS le virage.
    for (const m of cases) {
      const { text, voice } = phraseManeuver(m);
      expect(voice.length).toBeLessThanOrEqual(text.length);
    }
  });
});

describe('enrichissement d’un itinéraire', () => {
  const result: RouteResult = {
    engine: 'osrm',
    routes: [
      {
        distanceMeters: 1000,
        durationSeconds: 120,
        geometry: { type: 'LineString', coordinates: [[-8.0, 12.6]] },
        legs: [
          {
            distanceMeters: 1000,
            durationSeconds: 120,
            maneuvers: [
              maneuver({ type: 'depart', modifier: undefined }),
              maneuver(),
            ],
          },
        ],
      },
    ],
  };

  it('ajoute le texte sans rien retirer de la structure', () => {
    const enriched = withInstructions(result);
    const [first] = enriched.routes[0].legs[0].maneuvers;

    // Un client qui ignore `instruction` doit recevoir exactement ce que
    // /directions lui aurait donné.
    expect(first.type).toBe('depart');
    expect(first.location).toEqual({ latitude: 12.6392, longitude: -8.0028 });
    expect(first.importance).toBe('normal');
    expect(first.instruction).toBeTruthy();
    expect(first.voiceInstruction).toBeTruthy();
  });

  it('conserve la géométrie et le moteur', () => {
    const enriched = withInstructions(result);
    expect(enriched.engine).toBe('osrm');
    expect(enriched.language).toBe('fr');
    expect(enriched.routes[0].geometry.coordinates).toHaveLength(1);
  });

  describe.each(['en', 'ar', 'pt', 'sw'] as const)(
    'multilingual guidance (%s)',
    (lang) => {
      it('produces non-empty display and shorter voice instructions without undefined', () => {
        const cases: RouteManeuver[] = [
          maneuver({ type: 'depart', modifier: undefined }),
          maneuver(),
          maneuver({ type: 'roundabout', modifier: undefined, exit: 2 }),
          maneuver({
            secondary: { type: 'turn', modifier: 'left', streetName: null },
          }),
          maneuver({ type: 'arrive', modifier: undefined }),
        ];

        for (const m of cases) {
          const { text, voice } = phraseManeuver(m, lang, 'Central Market');
          expect(text.length).toBeGreaterThan(0);
          expect(voice.length).toBeGreaterThan(0);
          expect(text).not.toContain('undefined');
          expect(voice).not.toContain('undefined');
          expect(voice.length).toBeLessThanOrEqual(text.length);
        }
      });
    },
  );
});
