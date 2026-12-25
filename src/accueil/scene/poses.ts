/** One degree is one unit; the origin is the client, in Bougouba, Bamako. */
export const METRE = 1 / 111_320;
export const ORIGIN = { longitude: -7.95334, latitude: 12.64814 };

export interface Pose {
  /** Point looked at: east and south of the client. */
  x: number;
  z: number;
  distance: number;
  /** Degrees above the ground, and around it. */
  pitch: number;
  yaw: number;
}

/** What the camera sees at each step of the story. */
export const POSES: Pose[] = [
  { x: 27.5, z: 12.5, distance: 138, pitch: 54, yaw: -8 },
  { x: 3.4, z: -3.6, distance: 42, pitch: 50, yaw: 8 },
  { x: -2600 * METRE, z: 500 * METRE, distance: 12_500 * METRE, pitch: 66, yaw: 0 },
  { x: 0, z: 0, distance: 640 * METRE, pitch: 42, yaw: 32 },
  { x: -2700 * METRE, z: 300 * METRE, distance: 12_000 * METRE, pitch: 56, yaw: -5 },
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The view between two steps: `at` is 1.5 halfway from step 1 to step 2. */
export function poseAt(at: number): Pose {
  const from = Math.min(Math.floor(at), POSES.length - 2);
  const t = Math.min(Math.max(at - from, 0), 1);
  const a = POSES[from];
  const b = POSES[from + 1];
  // Each moment of the zoom multiplies the scale by the same amount.
  const distance = Math.exp(mix(Math.log(a.distance), Math.log(b.distance), t));
  // The aim follows the scale: the target never leaves the screen on the way.
  const moved = (a.distance - distance) / (a.distance - b.distance);
  return { x: mix(a.x, b.x, moved), z: mix(a.z, b.z, moved), distance, pitch: mix(a.pitch, b.pitch, t), yaw: mix(a.yaw, b.yaw, t) };
}

/** 0 before `from`, 1 after `to`, smooth in between. */
export function ramp(value: number, from: number, to: number): number {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
}

/** A round length for the scale bar, at most `room` pixels wide. */
export function scaleBar(metresPerPixel: number, room: number, locale: string): { label: string; pixels: number } {
  const most = metresPerPixel * room;
  const ten = 10 ** Math.floor(Math.log10(most));
  const metres = [5, 2, 1].map((n) => n * ten).find((length) => length <= most) ?? ten;
  const label = metres >= 1000 ? `${(metres / 1000).toLocaleString(locale)} km` : `${metres} m`;
  return { label, pixels: metres / metresPerPixel };
}
