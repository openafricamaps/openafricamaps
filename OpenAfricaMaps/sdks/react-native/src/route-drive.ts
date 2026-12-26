import type { CoordinateInput, LatLng } from '@openafricamaps/sdk';
import {
  bearingBetween,
  lineCoordinates,
  metersBetween,
  type LineGeometry,
} from './geo';

/**
 * Positions along a line, to try a navigation without moving:
 *
 * ```ts
 * const drive = new RouteDrive(route.geometry);
 * const { point, heading } = drive.at(120);
 * navigation.updatePosition(point.latitude, point.longitude, heading, 10);
 * ```
 */
export class RouteDrive {
  readonly points: readonly LatLng[];
  private readonly cumulative: number[] = [0];

  constructor(line: readonly CoordinateInput[] | LineGeometry) {
    this.points = lineCoordinates(line).map(([longitude, latitude]) => ({
      latitude,
      longitude,
    }));
    if (this.points.length < 2) {
      throw new RangeError('A drive needs two points or more.');
    }
    for (let i = 1; i < this.points.length; i += 1) {
      this.cumulative.push(
        this.cumulative[i - 1] +
          metersBetween(this.points[i - 1], this.points[i]),
      );
    }
  }

  get lengthMeters(): number {
    return this.cumulative[this.cumulative.length - 1];
  }

  /** Where a vehicle is after `meters`, and the way it faces in degrees. */
  at(meters: number): { point: LatLng; heading: number } {
    let i = 0;
    while (i < this.points.length - 2 && this.cumulative[i + 1] < meters) {
      i += 1;
    }
    const from = this.points[i];
    const to = this.points[i + 1];
    const length = this.cumulative[i + 1] - this.cumulative[i];
    const t =
      length > 0
        ? Math.min(1, Math.max(0, (meters - this.cumulative[i]) / length))
        : 0;
    return {
      point: {
        latitude: from.latitude + t * (to.latitude - from.latitude),
        longitude: from.longitude + t * (to.longitude - from.longitude),
      },
      heading: bearingBetween(from, to),
    };
  }
}
