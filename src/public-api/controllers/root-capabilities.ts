/**
 * Découverte de fonctionnalités — SANS clé, comme `/` et `/health`.
 *
 * POURQUOI UN OBJET DE BOOLÉENS ET NON UNE LISTE
 * Une liste (`["places","search",…]`) oblige un SDK à faire
 * `features.includes('places')` ; un objet permet `features.places`,
 * lisible, et surtout : une clé ABSENTE d'un objet vaut `undefined`
 * (faux dans un `if`) là où elle ferait planter un accès de liste mal
 * anticipé. C'est aussi ce qui rend la structure EXTENSIBLE sans rupture —
 * voir la note sur `trafficFlow` ci-dessous.
 *
 * CES BOOLÉENS DÉCRIVENT L'API, PAS VOTRE CLÉ. `offlineMaps: true` signifie
 * que l'endpoint existe et répond, pas que des régions y sont déjà publiées
 * — voir `GET /offline/regions`, qui peut légitimement être vide.
 *
 * `trafficFlow: false` n'est pas un oubli : OpenAfricaMaps n'a aujourd'hui aucune
 * source fiable de trafic en temps réel, et cet endpoint n'existe donc pas
 * encore. Le jour où une source existera, ce booléen bascule et
 * `/public/v1/traffic/flow` apparaît — un SDK qui teste déjà ce champ n'a
 * rien à changer pour en profiter.
 */
export const PUBLIC_API_FEATURES = {
  places: true,
  search: true,
  geocoding: true,
  routing: true,
  navigation: true,
  eta: true,
  matrix: true,
  mapMatching: true,
  snapToRoad: true,
  isochrone: true,
  offlineMaps: true,
  // Aucune source de trafic temps réel fiable aujourd'hui — voir la note
  // ci-dessus. Ni /traffic/flow ni /traffic/incidents n'existent tant que ce
  // champ vaut `false`.
  trafficFlow: false,
  tracking: true,
  trackingWebsocket: true,
} as const;
