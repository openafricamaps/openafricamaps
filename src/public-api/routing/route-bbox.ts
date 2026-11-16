/** Emprise rectangulaire d'un tracé, avec une marge de ~300 m. */
export function boundingBoxOf(coordinates: [number, number][]): {
  west: number;
  south: number;
  east: number;
  north: number;
} {
  let west = coordinates[0][0];
  let east = west;
  let south = coordinates[0][1];
  let north = south;
  for (const [lng, lat] of coordinates) {
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  const pad = 0.003;
  return {
    west: west - pad,
    south: south - pad,
    east: east + pad,
    north: north + pad,
  };
}
