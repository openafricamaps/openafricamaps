/**
 * Decodes a Google/Valhalla encoded polyline string into GeoJSON `[lng, lat]` coordinates.
 * Valhalla defaults to precision 6 (`1e6`), whereas OSRM uses precision 5 (`1e5`).
 */
export function decodeValhallaPolyline(
  encoded: string,
  precision = 1e6,
): [number, number][] {
  const coordinates: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    coordinates.push([lng / precision, lat / precision]);
  }

  return coordinates;
}

/** Encodes `[lng, lat]` coordinates as a Valhalla/Google polyline (primarily for tests). */
export function encodeValhallaPolyline(
  coordinates: ReadonlyArray<readonly [number, number]>,
  precision = 1e6,
): string {
  let prevLat = 0;
  let prevLng = 0;
  let out = '';

  for (const [lng, lat] of coordinates) {
    const iLat = Math.round(lat * precision);
    const iLng = Math.round(lng * precision);
    out += encodeSigned(iLat - prevLat);
    out += encodeSigned(iLng - prevLng);
    prevLat = iLat;
    prevLng = iLng;
  }
  return out;
}

function encodeSigned(value: number): string {
  let sgn = value << 1;
  if (value < 0) sgn = ~sgn;
  let out = '';
  while (sgn >= 0x20) {
    out += String.fromCharCode((0x20 | (sgn & 0x1f)) + 63);
    sgn >>= 5;
  }
  return out + String.fromCharCode(sgn + 63);
}
