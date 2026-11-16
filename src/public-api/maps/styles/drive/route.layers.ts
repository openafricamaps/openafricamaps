export function driveRouteLayers(): unknown[] {
  return [
    // ─── Itinéraire actif ──────────────────────────────────────────────────
    //
    // Vide par défaut (`FeatureCollection` sans `features`) : la couche existe
    // et ne dessine rien tant qu'un client n'y a pas déposé un tracé. Posée
    // APRÈS le réseau routier : l'itinéraire doit toujours se voir PAR-DESSUS
    // la chaussée, jamais dessous.
    {
      id: 'route-glow',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#2f7ff5',
        'line-width': ['interpolate', ['linear'], ['zoom'], 15, 8, 19, 22],
        'line-opacity': 0.35,
        'line-blur': 3,
      },
    },
    {
      id: 'route-casing',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 15, 5, 19, 13],
      },
    },
    {
      id: 'route-line',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#2f7ff5',
        'line-width': ['interpolate', ['linear'], ['zoom'], 15, 3, 19, 9],
      },
    },
  ];
}
