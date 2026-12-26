import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';

/** Flat points `x, y, x, y…` in metres, east and north of the origin. */
export type Line = number[];

/** Turns "first point, then steps" into points. */
export function unpack(steps: number[]): Line {
  const points = steps.slice(0, 2);
  for (let i = 2; i < steps.length; i += 2) points.push(points[i - 2] + steps[i], points[i - 1] + steps[i + 1]);
  return points;
}

export interface Ribbon {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** Width on the ground, in metres, and the least width on screen, in pixels. */
  metres: number;
  pixels: number;
  set(values: { width?: number; opacity?: number; reveal?: number; drawn?: number }): void;
}

const VERTEX = `
attribute vec2 side;
attribute float along;
uniform float width;
varying vec2 place;
varying float done;
void main() {
  vec3 p = position;
  p.x += side.x * width * 0.5;
  p.z -= side.y * width * 0.5;
  place = position.xz;
  done = along;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAGMENT = `
uniform vec3 color;
uniform vec3 ground;
uniform float opacity;
uniform float reveal;
uniform float drawn;
varying vec2 place;
varying float done;
void main() {
  if (done > drawn) discard;
  float near = 1.0 - smoothstep(reveal * 0.72, reveal, length(place));
  // Mixed with the ground rather than transparent: crossings stay even.
  gl_FragColor = vec4(mix(ground, color, opacity * near), 1.0);
  #include <colorspace_fragment>
}`;

/** Lines drawn on the ground, which stay visible from far away. */
export function ribbon(lines: Line[], color: string, ground: string, metres: number, pixels: number, order: number): Ribbon {
  const position: number[] = [];
  const side: number[] = [];
  const along: number[] = [];
  const index: number[] = [];
  for (const line of lines) addLine(line, position, side, along, index);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('side', new BufferAttribute(new Float32Array(side), 2));
  geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide,
    uniforms: { width: { value: metres }, color: { value: new Color(color) }, ground: { value: new Color(ground) }, opacity: { value: 0 }, reveal: { value: 1e6 }, drawn: { value: 1 } },
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return {
    mesh, metres, pixels,
    set(values) {
      for (const [name, value] of Object.entries(values)) material.uniforms[name].value = value;
      mesh.visible = material.uniforms.opacity.value > 0.004;
    },
  };
}

function addLine(line: Line, position: number[], side: number[], along: number[], index: number[]): void {
  const count = line.length / 2;
  const lengths = [0];
  for (let i = 1; i < count; i++) lengths.push(lengths[i - 1] + Math.hypot(line[2 * i] - line[2 * i - 2], line[2 * i + 1] - line[2 * i - 1]));
  const total = lengths[count - 1] || 1;
  const start = position.length / 3;
  for (let i = 0; i < count; i++) {
    const before = direction(line, Math.max(i - 1, 0));
    const after = direction(line, Math.min(i, count - 2));
    let nx = -(before[1] + after[1]);
    let ny = before[0] + after[0];
    const size = Math.hypot(nx, ny) || 1;
    // Longer at the corners, so that the line keeps its width; never a spike.
    const stretch = Math.min(1.8, 2 / size);
    nx = (nx / size) * stretch;
    ny = (ny / size) * stretch;
    position.push(line[2 * i], 0, -line[2 * i + 1], line[2 * i], 0, -line[2 * i + 1]);
    side.push(nx, ny, -nx, -ny);
    along.push(lengths[i] / total, lengths[i] / total);
    if (i) {
      const at = start + 2 * i;
      index.push(at - 2, at - 1, at, at - 1, at + 1, at);
    }
  }
}

function direction(line: Line, i: number): [number, number] {
  const x = line[2 * i + 2] - line[2 * i];
  const y = line[2 * i + 3] - line[2 * i + 1];
  const size = Math.hypot(x, y) || 1;
  return [x / size, y / size];
}
