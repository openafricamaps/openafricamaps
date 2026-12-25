/**
 * OpenStreetMap tags of the places a country import reads. Always all of them:
 * places missing from the extracted file are deleted from the database, so a
 * partial list would erase every other kind of place.
 */
export const PLACE_SELECTORS: readonly string[] = [
  // Restaurants and cafes
  'amenity=restaurant',
  'amenity=cafe',
  'amenity=fast_food',
  // Hotels and guest houses
  'tourism=hotel',
  'tourism=guest_house',
  // Shops
  'shop',
  // Banks and cash machines
  'amenity=bank',
  'amenity=atm',
  // Pharmacies
  'amenity=pharmacy',
  // Hospitals and health
  'amenity=hospital',
  'amenity=clinic',
  'amenity=doctors',
  'healthcare',
  // Schools
  'amenity=school',
  'amenity=kindergarten',
  // Universities
  'amenity=university',
  'amenity=college',
  // Public administration
  'office=government',
  'amenity=townhall',
  'amenity=police',
  'amenity=courthouse',
  // Fuel stations
  'amenity=fuel',
  // Markets
  'amenity=marketplace',
  // Places of worship
  'amenity=place_of_worship',
  // Transport
  'amenity=bus_station',
  'highway=bus_stop',
  'public_transport',
  'aeroway=aerodrome',
  'aeroway=terminal',
];
