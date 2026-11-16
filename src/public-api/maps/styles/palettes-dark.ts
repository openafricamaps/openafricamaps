import type { Palette } from './palette';

export const DARK_PALETTE: Palette = {
  background: '#111620',
  water: '#10263c',
  waterLabel: '#38bdf8',
  landcover: '#161c26',
  park: '#14241d',
  building: '#181f2a',
  buildingOutline: '#232d3d',
  roadMinor: '#313d50',
  roadMajor: '#445166',
  roadMotorway: '#5a687d',
  roadCasing: '#1a222e',
  boundary: '#334155',
  label: '#cbd5e1',
  labelHalo: '#111620',
};

/**
 * Fond de conduite : la chaussee est BLEUE, tout le reste s'efface.
 *
 * Ce n'est pas une variante sombre de plus. Un fond de carte de navigation
 * repond a une question unique — ou passe la route ? — et tout ce qui ne
 * sert pas cette question lui prend de la place. D'ou trois partis pris :
 *
 *  1. La hierarchie routiere se lit a la LUMINOSITE : autoroute plus claire
 *     que grand axe, plus clair que rue. Au volant on suit une intensite, pas
 *     un nom de couleur.
 *  2. Le lisere est plus SOMBRE que la chaussee qu'il borde. C'est lui qui
 *     detache deux rues qui se touchent a un carrefour.
 *  3. L'eau vire au vert-bleu. Deux bleus voisins, et un fleuve devient une
 *     avenue.
 *
 * Le halo des libelles est tres sombre : ils passent au-dessus de chaussees
 * claires, ou un halo pale les effacerait.
 */
export const NAVIGATION_PALETTE: Palette = {
  background: '#1a2028',
  water: '#16414f',
  waterLabel: '#6fb3c0',
  landcover: '#1d242c',
  park: '#1e2a2a',
  building: '#262c36',
  buildingOutline: '#2f3742',
  roadMinor: '#33628f',
  roadMajor: '#4a86c4',
  roadMotorway: '#5c9ad8',
  roadCasing: '#1d3b5c',
  boundary: '#3a4855',
  label: '#dbe6f0',
  labelHalo: '#101820',
};
