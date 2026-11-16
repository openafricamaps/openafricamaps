/**
 * Cette liste est le PREMIER contact d'un développeur avec l'API : un
 * endpoint absent d'ici est un endpoint qui n'existe pas, pour lui. Toute
 * route publique ajoutée doit y figurer le jour même.
 */
export const PUBLIC_API_RESOURCES = {
  places: '/public/v1/places',
  categories: '/public/v1/places/categories',
  countries: '/public/v1/countries',
  areas: '/public/v1/countries/{iso2}/areas',
  localities: '/public/v1/localities',
  geocode: '/public/v1/geocode?q=',
  autocomplete: '/public/v1/geocode/autocomplete?q=',
  reverseGeocode: '/public/v1/geocode/reverse?at=lat,lng',
  search: '/public/v1/search?q=',
  directions: '/public/v1/directions?from=lat,lng&to=lat,lng',
  eta: '/public/v1/eta?from=lat,lng&to=lat,lng',
  matrix: '/public/v1/matrix?origins=lat,lng;lat,lng',
  mapMatching: '/public/v1/map-matching?path=lat,lng;lat,lng',
  snapToRoad: 'POST /public/v1/snap-to-road',
  isochrone:
    '/public/v1/isochrone?center=lat,lng&contours=5,10,15&mode=driving',
  navigation: '/public/v1/navigation?from=lat,lng&to=lat,lng',
  roads: '/public/v1/roads?near=lat,lng&radius=2000',
  road: '/public/v1/roads/{id}',
  roadsNearby: '/public/v1/roads/nearby?at=lat,lng&radius=1000',
  mapStyles: '/public/v1/maps/styles',
  mapsMetadata: '/public/v1/maps/metadata',
  trafficElements: '/public/v1/traffic-elements?bbox=w,s,e,n',
  offlineRegions: '/public/v1/offline/regions',
  offlineManifest: '/public/v1/offline/regions/{id}/manifest',
  capabilities: '/public/v1/capabilities',
  // Tracking. Le token d'appareil
  // et le lien public ne sont JAMAIS des clés d'API : voir la documentation
  // dédiée avant d'intégrer ces endpoints.
  trackingTrips: 'POST /public/v1/tracking/trips',
  trackingTrip: '/public/v1/tracking/trips/{id}',
  trackingLive: '/public/v1/tracking/trips/{id}/live',
  trackingHistory: '/public/v1/tracking/trips/{id}/history',
  trackingEta: '/public/v1/tracking/trips/{id}/eta',
  trackingDeviceToken: 'POST /public/v1/tracking/trips/{id}/device-token',
  trackingPublicLink: 'POST /public/v1/tracking/trips/{id}/public-link',
  trackingWsTicket: 'POST /public/v1/tracking/ws-ticket',
  trackingMatrix: 'POST /public/v1/tracking/matrix',
  publicTrackingLink: '/track/{token} — sans clé d’API, voir la documentation',
} as const;
