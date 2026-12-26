import {
  dropFoldedAlternatives,
  foldsBackOnItself,
  MAX_SELF_OVERLAP_RATIO,
  selfOverlapRatio,
} from './route-shape';

/**
 * Le contrôle de forme des itinéraires.
 *
 * Un parcours qui se replie sur lui-même est VALIDE — il relie bien A à B par
 * des routes réelles — et pourtant impossible à afficher : aller et retour se
 * superposent, et le client dessine un trait qui s'arrête en pleine carte.
 *
 * Coordonnées en GeoJSON, donc `[longitude, latitude]`.
 */

/** Tracé rectiligne vers le nord, ~1,1 km. */
const straight: [number, number][] = Array.from(
  { length: 60 },
  (_, i) => [-8.0, 12.63 + i * 0.00017] as [number, number],
);

describe('selfOverlapRatio', () => {
  it('ne voit aucun repli sur un trajet normal', () => {
    expect(selfOverlapRatio(straight)).toBeLessThan(MAX_SELF_OVERLAP_RATIO);
  });

  it('repère l’aller-retour qui se lit comme une impasse', () => {
    const spur: [number, number][] = [
      ...straight.slice(0, 20),
      ...Array.from(
        { length: 25 },
        (_, i) => [-8.0 - i * 0.0002, 12.6334] as [number, number],
      ),
      ...Array.from(
        { length: 25 },
        (_, i) => [-8.005 + i * 0.0002, 12.6334] as [number, number],
      ),
      ...straight.slice(20),
    ];
    expect(selfOverlapRatio(spur)).toBeGreaterThan(MAX_SELF_OVERLAP_RATIO);
    expect(foldsBackOnItself(spur)).toBe(true);
  });

  it('ne confond pas un virage serré avec un demi-tour', () => {
    // Une épingle à cheveux ramène le tracé près de lui-même, mais sur quelques
    // dizaines de mètres : l'écart minimal en indices l'écarte.
    const hairpin: [number, number][] = [
      ...Array.from(
        { length: 30 },
        (_, i) => [-8.0, 12.63 + i * 0.0002] as [number, number],
      ),
      ...Array.from(
        { length: 30 },
        (_, i) => [-8.0004, 12.636 - i * 0.0002] as [number, number],
      ),
    ];
    expect(foldsBackOnItself(hairpin)).toBe(false);
  });

  it('reste muet sur une géométrie inexploitable', () => {
    expect(selfOverlapRatio([])).toBe(0);
    expect(selfOverlapRatio([[-8.0, 12.63]])).toBe(0);
  });
});

describe('dropFoldedAlternatives', () => {
  const route = (coordinates: [number, number][]) => ({
    geometry: { coordinates },
  });
  const folded: [number, number][] = [
    ...straight.slice(0, 20),
    ...Array.from(
      { length: 25 },
      (_, i) => [-8.0 - i * 0.0002, 12.6334] as [number, number],
    ),
    ...Array.from(
      { length: 25 },
      (_, i) => [-8.005 + i * 0.0002, 12.6334] as [number, number],
    ),
    ...straight.slice(20),
  ];

  it('retire l’alternative repliée et garde les autres', () => {
    const out = dropFoldedAlternatives([
      route(straight),
      route(folded),
      route(straight),
    ]);
    expect(out).toHaveLength(2);
  });

  it('ne retire JAMAIS le recommandé, même replié', () => {
    // Mieux vaut un itinéraire discutable que pas d'itinéraire : l'appelant a
    // demandé un trajet, pas un avis.
    const out = dropFoldedAlternatives([route(folded)]);
    expect(out).toHaveLength(1);
  });

  it('laisse passer une réponse à un seul itinéraire', () => {
    const single = [route(straight)];
    expect(dropFoldedAlternatives(single)).toBe(single);
  });
});
