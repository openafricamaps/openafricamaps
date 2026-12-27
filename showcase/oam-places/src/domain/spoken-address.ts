import { distanceBetween, type Position } from './place';

const DIRECTIONS = ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'];

/** De quel côté du repère se trouve le lieu. */
export function sideOf(landmark: Position, place: Position): string {
  const radians = Math.PI / 180;
  const x = (place.longitude - landmark.longitude) * Math.cos(landmark.latitude * radians);
  const y = place.latitude - landmark.latitude;
  const bearing = (Math.atan2(x, y) / radians + 360) % 360;
  return DIRECTIONS[Math.round(bearing / 45) % 8]!;
}

const of = (name: string) => (/^[aeiouyàâéèêëîïôûœæ]/i.test(name) ? `d’${name}` : `de ${name}`);

/** « À 40 m au nord de Pharmacie Coura », comme on indique un lieu à Bamako. */
export function fromLandmark(landmark: { name: string; position: Position }, place: Position): string {
  const meters = distanceBetween(landmark.position, place);
  if (meters < 12) return `Juste à côté ${of(landmark.name)}`;
  // Au-delà de 100 m, une précision au mètre serait trompeuse.
  const rounded = meters < 100 ? Math.round(meters / 5) * 5 : Math.round(meters / 10) * 10;
  return `À ${rounded} m ${sideOf(landmark.position, place)} ${of(landmark.name)}`;
}
