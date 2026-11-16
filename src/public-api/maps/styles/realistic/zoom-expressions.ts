/** `[z0, v0, z1, v1]` vers une expression `interpolate` MapLibre. */
export function zoomInterp([z0, v0, z1, v1]: [
  number,
  number,
  number,
  number,
]): unknown {
  return ['interpolate', ['linear'], ['zoom'], z0, v0, z1, v1];
}

/** Même paire de bornes, réduite d'un facteur — pour les liserés de voie décalés du centre. */
export function scaled(
  bounds: [number, number, number, number],
  factor: number,
): [number, number, number, number] {
  return [bounds[0], bounds[1] * factor, bounds[2], bounds[3] * factor];
}
