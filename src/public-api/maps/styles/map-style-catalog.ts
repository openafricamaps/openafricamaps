/** Styles proposés par l'API, dans l'ordre d'affichage. */
export type MapStyleId =
  'standard' | 'dark' | 'navigation' | 'realistic' | 'drive';

export interface MapStyleDescriptor {
  id: MapStyleId;
  name: string;
  description: string;
}

export const MAP_STYLES: MapStyleDescriptor[] = [
  {
    id: 'standard',
    name: 'Standard',
    description: 'Carte claire, lisible en plein soleil.',
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Même carte, palette sombre — conduite de nuit.',
  },
  {
    id: 'navigation',
    name: 'Navigation',
    description:
      'Fond de conduite : chaussée bleue, décor effacé, hiérarchie routière lisible à la luminosité.',
  },
  {
    id: 'realistic',
    name: 'Realistic',
    description:
      'Chaussées en relief façon navigation automobile : casing, marquage axial, liserés de voie. Passages piétons et flèches au sol posés mais inertes sans sprite dédié — voir realisticRoadLayers().',
  },
  {
    id: 'drive',
    name: 'Drive',
    description:
      'Vue de navigation façon AutoNavi/Amap : décor plat bleu-gris, aucune extrusion, chaussée en relief, itinéraire actif intégré (source `route`, à alimenter par le client).',
  },
];
