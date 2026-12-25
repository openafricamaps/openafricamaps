import gsap from 'gsap';
import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, InstancedMesh,
  LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Quaternion,
  Raycaster, RingGeometry, Scene, ShadowMaterial, Shape, ShapeGeometry, ShapeUtils, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';
import { METRE, ORIGIN, poseAt, ramp, scaleBar } from './poses';
import { ribbon, unpack, type Line, type Ribbon } from './ribbon';

export interface Country {
  code: string;
  name: string;
  polygons: number[][][][];
}
interface City {
  roads: number[][][][];
  water: number[][][];
  buildings: number[];
  quarter: number[];
  landmark: [number, number];
  motorcycle: { line: number[] };
  driving: { line: number[] };
}
export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** Fewer details, for a phone. */
  light: boolean;
  /** No movement: each step is shown as it ends. */
  still: boolean;
  onHover(country: Country | null, x: number, y: number): void;
  onScale(label: string, pixels: number): void;
}
export interface MapScene {
  /** From 0, the continent, to 4, the trip. */
  goTo(step: number): void;
  setRunning(running: boolean): void;
  destroy(): void;
}

const NIGHT = '#16110f';
const IVORY = '#fbf5f4';
const LATERITE = '#c4502a';
const CLAY = new Color('#a89c97');
const DIMMED = new Color('#3a312d');
const BRIGHT = new Color('#efe5e1');
const GROUND = '#1f1815';
const EARTH = new Color(GROUND);
const BLACK = new Color('#000000');
const DEPTH = 1.1;
const FIELD = 32;

export async function createScene(options: SceneOptions): Promise<MapScene> {
  const read = async <T>(path: string): Promise<T> => (await fetch(path)).json() as Promise<T>;
  const [countries, city] = await Promise.all([read<Country[]>('/donnees/afrique.json'), read<City>('/donnees/bamako.json')]);
  return build(options, countries, city);
}

function build({ canvas, light, still, onHover, onScale }: SceneOptions, countries: Country[], city: City): MapScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(NIGHT);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD, 1, 1, 1000);

  scene.add(new HemisphereLight('#ffffff', '#5c504b', 1.15));
  const sun = new DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  scene.add(sun, sun.target);

  const slabs = countries.map((country) => slab(country));
  const mali = slabs.find((item) => item.country.code === 'ML')!;
  const land = new Group();
  land.add(grid(), ...slabs.map((item) => item.mesh));
  scene.add(land);

  const town = createCity(city, light);
  scene.add(town.group);
  const point = createPoint();
  scene.add(point.group);

  // ── State ──────────────────────────────────────────────────────────────
  const state = { step: 0, rise: still ? 1 : 0 };
  const pointer = new Vector2(9, 9);
  const lean = { x: 0, y: 0 };
  let hovered: Slab | null = null;
  let running = true;
  let dirty = true;
  const size = { width: 1, height: 1 };

  const rising = gsap.to(state, { rise: 1, duration: still ? 0 : 1.7, ease: 'none', onUpdate: invalidate });
  const leanX = gsap.quickTo(lean, 'x', { duration: 0.6, ease: 'power3', onUpdate: invalidate });
  const leanY = gsap.quickTo(lean, 'y', { duration: 0.8, ease: 'power3', onUpdate: invalidate });

  function invalidate() {
    dirty = true;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    Object.assign(size, { width, height });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, light ? 1.5 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The text has the left of a wide screen and the bottom of a tall one.
    if (width >= 900) camera.setViewOffset(width, height, -width * 0.21, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.17, width, height);
    invalidate();
  }

  function draw() {
    const { step } = state;
    const pose = poseAt(step);
    const narrow = Math.max(1, 1.12 / camera.aspect);
    const distance = pose.distance * (size.width >= 900 ? 1 : narrow);
    const pitch = ((pose.pitch - lean.y * 2.5) * Math.PI) / 180;
    const yaw = ((pose.yaw + lean.x * 4) * Math.PI) / 180;
    const away = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.set(pose.x, 0, pose.z).addScaledVector(away, distance);
    camera.lookAt(pose.x, 0, pose.z);
    camera.near = distance * 0.05;
    camera.far = distance * 6;
    camera.updateProjectionMatrix();

    // The light and its shadows follow the scale.
    sun.target.position.set(pose.x, 0, pose.z);
    sun.position.set(pose.x - distance * 0.55, distance * 0.9, pose.z - distance * 0.35);
    const reach = distance * 0.55;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: distance * 0.1, far: distance * 3 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = distance * 0.0009;

    const metresPerPixel = (2 * distance * Math.tan((FIELD * Math.PI) / 360)) / size.height / METRE;
    placeSlabs(step);
    town.update(step, metresPerPixel);
    point.update(step, distance, camera, still ? 1 : ramp(state.rise, 0.75, 1));
    land.children[0].visible = step < 1.9;
    const bar = scaleBar(metresPerPixel, 120);
    onScale(bar.label, bar.pixels);
    renderer.render(scene, camera);
  }

  function placeSlabs(step: number) {
    const sink = ramp(step, 0.15, 0.9);
    const dive = ramp(step, 1.1, 1.5);
    for (const item of slabs) {
      const up = ramp(state.rise, item.delay, item.delay + 0.45);
      const isMali = item === mali;
      item.mesh.position.y = (1 - up) * -9 + (isMali ? 0 : -0.55 * sink) + item.lift.y;
      item.mesh.visible = up > 0.01 && (isMali || step < 1.95);
      item.material.color.copy(CLAY).lerp(isMali ? BRIGHT : DIMMED, isMali ? Math.max(0.55, sink) : sink);
      if (isMali) {
        // Down in the city the ground is a plain colour, whatever the light.
        item.material.color.lerp(BLACK, dive);
        item.material.emissive.copy(BLACK).lerp(EARTH, dive);
      }
      item.border.opacity = isMali ? 1 - dive : 1;
      if (item === hovered) item.material.color.lerp(BRIGHT, 0.7);
    }
  }

  // ── Pointer ────────────────────────────────────────────────────────────
  const raycaster = new Raycaster();
  function onMove(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || still) return;
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    leanX(pointer.x);
    leanY(pointer.y);
    let found: Slab | null = null;
    if (state.step < 0.12 && state.rise === 1 && (event.target as Element).closest?.('[data-stage]') && !(event.target as Element).closest('a, button')) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(slabs.map((item) => item.mesh), false)[0];
      found = slabs.find((item) => item.mesh === hit?.object && item.country.code) ?? null;
    }
    hover(found, event.clientX - box.left, event.clientY - box.top);
  }
  function hover(found: Slab | null, x = 0, y = 0) {
    if (found !== hovered) {
      if (hovered) gsap.to(hovered.lift, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: true, onUpdate: invalidate });
      if (found) gsap.to(found.lift, { y: 0.9, duration: 0.3, ease: 'power2.out', overwrite: true, onUpdate: invalidate });
      hovered = found;
      invalidate();
    }
    onHover(found?.country ?? null, x, y);
  }

  function tick() {
    if (running && dirty) {
      dirty = false;
      draw();
    }
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  window.addEventListener('pointermove', onMove, { passive: true });
  gsap.ticker.add(tick);
  resize();

  return {
    goTo(step) {
      if (step === state.step) return;
      state.step = still ? Math.round(step) : step;
      if (step > 0.12 && hovered) hover(null);
      invalidate();
    },
    setRunning(next) {
      running = next;
      invalidate();
    },
    destroy() {
      rising.kill();
      gsap.killTweensOf([lean, ...slabs.map((item) => item.lift)]);
      gsap.ticker.remove(tick);
      watcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      scene.traverse(release);
      renderer.dispose();
    },
  };
}

// ── The continent ──────────────────────────────────────────────────────────

interface Slab {
  country: Country;
  mesh: Mesh<ExtrudeGeometry, MeshStandardMaterial>;
  material: MeshStandardMaterial;
  border: LineBasicMaterial;
  delay: number;
  lift: { y: number };
}

function slab(country: Country): Slab {
  const shapes = country.polygons.map((rings) => shapeOf(rings.map((ring) => ring.map(([lng, lat]) => [lng - ORIGIN.longitude, lat - ORIGIN.latitude]))));
  const geometry = new ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.05, bevelSize: -0.05, bevelOffset: 0, bevelSegments: 1, curveSegments: 1 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -DEPTH - 0.05, 0);
  const material = new MeshStandardMaterial({ color: CLAY, roughness: 0.95, metalness: 0 });
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const border = new LineBasicMaterial({ color: NIGHT, transparent: true });
  mesh.add(new LineSegments(outline(shapes), border));
  geometry.computeBoundingSphere();
  const { x, z } = geometry.boundingSphere!.center;
  // The countries rise one after the other, starting from Mali.
  return { country, mesh, material, border, delay: Math.min(0.5, Math.hypot(x, z) / 110), lift: { y: 0 } };
}

function shapeOf([outer, ...holes]: number[][][]): Shape {
  const points = (ring: number[][]) => ring.map(([x, y]) => new Vector2(x, y));
  const shape = new Shape(points(outer));
  // Simplified data leaves a few islets without any surface.
  shape.holes.push(...holes.map(points).filter((ring) => Math.abs(ShapeUtils.area(ring)) > 0).map((ring) => new Shape(ring)));
  return shape;
}

/** The borders, just above the slab. */
function outline(shapes: Shape[]): BufferGeometry {
  const points: number[] = [];
  for (const shape of shapes) {
    for (const ring of [shape, ...shape.holes].map((path) => path.getPoints())) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        points.push(a.x, 0.02, -a.y, b.x, 0.02, -b.y);
      });
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

/** Parallels and meridians, every ten degrees. */
function grid(): LineSegments {
  const points: number[] = [];
  for (let lng = -40; lng <= 80; lng += 10) points.push(lng - ORIGIN.longitude, 0, -(50 - ORIGIN.latitude), lng - ORIGIN.longitude, 0, -(-50 - ORIGIN.latitude));
  for (let lat = -50; lat <= 50; lat += 10) points.push(-40 - ORIGIN.longitude, 0, -(lat - ORIGIN.latitude), 80 - ORIGIN.longitude, 0, -(lat - ORIGIN.latitude));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({ color: '#2f2723' }));
  lines.position.y = -DEPTH - 0.6;
  return lines;
}

// ── The city ───────────────────────────────────────────────────────────────

const STREETS = [{ metres: 20, pixels: 2.4 }, { metres: 13, pixels: 1.5 }, { metres: 7, pixels: 0.85 }];

function createCity(city: City, light: boolean) {
  const group = new Group();
  group.scale.setScalar(METRE);

  const water = new Mesh(
    new ShapeGeometry(city.water.map((rings) => shapeOf(rings.map((ring) => pairs(unpack(ring)))))).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#2c4046', transparent: true, depthTest: false, depthWrite: false }),
  );
  water.renderOrder = 1;

  const streets = city.roads.map((kinds, i) => kinds.map((lines, unnamed) => ({
    unnamed: unnamed === 1,
    line: ribbon(lines.map(unpack), IVORY, GROUND, STREETS[i].metres, STREETS[i].pixels, 2 + (2 - i)),
  })));
  const quarter = ribbon([unpack(city.quarter)], IVORY, GROUND, 3.5, 3.5, 6);
  const car = ribbon([unpack(city.driving.line)], '#a89c97', GROUND, 14, 3, 7);
  const ride = ribbon([unpack(city.motorcycle.line)], LATERITE, GROUND, 18, 5.5, 8);
  const mark = new Mesh(new RingGeometry(9, 13, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: IVORY, transparent: true, depthTest: false }));
  mark.position.set(city.landmark[0], 0, -city.landmark[1]);
  mark.renderOrder = 9;

  const houses = createHouses(city.buildings, light ? 420 : Infinity);
  const ribbons: Ribbon[] = [...streets.flat().map(({ line }) => line), quarter, car, ride];
  const shade = new Mesh(new CircleGeometry(4000, 32).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.45, depthTest: false, depthWrite: false }));
  shade.receiveShadow = true;
  shade.renderOrder = 9;
  group.add(water, shade, mark, houses.mesh, ...ribbons.map(({ mesh }) => mesh));

  return {
    group,
    update(step: number, metresPerPixel: number) {
      group.visible = step > 1.2;
      if (!group.visible) return;
      for (const item of ribbons) item.set({ width: Math.max(item.metres, item.pixels * metresPerPixel) });
      const shown = ramp(step, 1.5, 1.85);
      // Once in the city, the streets that have a name step back.
      const sorted = ramp(step, 1.86, 2) * (1 - ramp(step, 2.15, 2.5));
      const near = ramp(step, 2.3, 2.8);
      const trip = ramp(step, 3.2, 3.5);
      const reveal = 900 + ramp(step, 1.5, 1.98) * 13_000;
      for (const { unnamed, line } of streets.flat()) {
        line.set({ opacity: shown * (unnamed ? 0.8 : 0.8 - 0.64 * sorted) * (1 - 0.5 * near) * (1 - 0.6 * trip), reveal });
      }
      water.material.opacity = shown;
      quarter.set({ opacity: ramp(step, 2.08, 2.2) * (1 - trip), drawn: ramp(step, 2.08, 2.5) });
      const close = ramp(step, 2.6, 2.95) * (1 - ramp(step, 3.05, 3.4));
      shade.visible = houses.mesh.visible;
      houses.grow(ramp(step, 2.45, 2.92) * (1 - ramp(step, 3.1, 3.5)));
      mark.material.opacity = close;
      mark.visible = close > 0.01;
      car.set({ opacity: 0.95 * ramp(step, 3.45, 3.6), drawn: ramp(step, 3.45, 3.98) });
      ride.set({ opacity: ramp(step, 3.4, 3.5), drawn: ramp(step, 3.4, 3.98) });
    },
  };
}

/** Real footprints; the heights are made up, since almost none is on the map. */
function createHouses(values: number[], most: number) {
  const count = Math.min(values.length / 5, most);
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mesh = new InstancedMesh(box, new MeshStandardMaterial({ color: '#cfc3be', roughness: 1 }), count);
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const [x, y, width, depth, angle] = values.slice(i * 5, i * 5 + 5);
    const height = 3.4 + ((i * 37) % 11) * 0.28 + (width * depth > 260 ? 3.2 : 0);
    matrix.compose(new Vector3(x, 0, -y), new Quaternion().setFromAxisAngle(up, (angle * Math.PI) / 180), new Vector3(width, height, depth));
    mesh.setMatrixAt(i, matrix);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return {
    mesh,
    grow(amount: number) {
      mesh.visible = amount > 0.01;
      mesh.scale.y = Math.max(amount, 0.01);
    },
  };
}

const pairs = (line: Line): number[][] => Array.from({ length: line.length / 2 }, (_, i) => [line[2 * i], line[2 * i + 1]]);

// ── The point of the logo ──────────────────────────────────────────────────

/** Always the same size on screen, from the continent to the street. */
function createPoint() {
  const group = new Group();
  const flat = (geometry: BufferGeometry, color: string, order: number) => {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ color, transparent: true, depthTest: false }));
    mesh.renderOrder = order;
    return mesh;
  };
  const halo = flat(new CircleGeometry(1.5, 48), NIGHT, 20);
  const dot = flat(new CircleGeometry(1, 48), LATERITE, 21);
  group.add(halo, dot);
  return {
    group,
    update(step: number, distance: number, camera: PerspectiveCamera, shown: number) {
      group.quaternion.copy(camera.quaternion);
      group.scale.setScalar(Math.max(shown, 0.001) * distance * (0.0085 + 0.006 * ramp(step, 2.4, 3) * (1 - ramp(step, 3.05, 3.5))));
      halo.material.opacity = 0.9;
    },
  };
}

function release(object: Object3D): void {
  const { geometry, material } = object as Partial<Mesh>;
  geometry?.dispose();
  for (const item of [material].flat() as (Material | undefined)[]) item?.dispose();
}
