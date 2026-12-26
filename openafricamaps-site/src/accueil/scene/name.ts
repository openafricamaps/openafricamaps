import {
  CircleGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Raycaster, Scene, ShadowMaterial, Vector2, WebGLRenderer,
} from 'three';
import { ramp } from './poses';
import { ribbon, unpack, type Line } from './ribbon';
import { pairs, release, shapeOf } from './scene';

/** scripts/nom.py: one em is one unit, each letter around its own middle. */
interface Name { width: number; letters: { x: number; shapes: number[][][] }[] }
interface City { roads: number[][][][]; motorcycle: { line: number[] } }
export interface NameScene { setRunning(running: boolean): void; destroy(): void }

const NIGHT = '#16110f';
const IVORY = '#fbf5f4';
const LATERITE = '#c4502a';
/** The middle of the view, in metres from the client of the trip: east, north. */
const MIDDLE = [-2700, 160];
/** The name, in metres: its length, how far north it stands, how high it is built. */
const NAME = { length: 7400, north: 330, height: 250 };
const VIEW = { field: 26, pitch: 50, length: 8300 };
/** Seconds: the letters come out, then the trip is made again and again. */
const TIME = { rise: 1.8, ride: 9, stay: 2.4, fade: 0.8 };

/** The name of the platform, built over the streets of Bamako; a real trip passes in front. */
export async function createName(canvas: HTMLCanvasElement, still: boolean): Promise<NameScene> {
  const read = async <T>(path: string): Promise<T> => (await fetch(path)).json() as Promise<T>;
  const [name, city] = await Promise.all([read<Name>('/donnees/nom.json'), read<City>('/donnees/bamako.json')]);

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(NIGHT);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(VIEW.field, 1, 500, 60_000);

  scene.add(new HemisphereLight('#ffffff', '#4b3f3a', 0.95));
  const sun = new DirectionalLight('#ffffff', 2.1);
  sun.position.set(-5200, 5200, -1500);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -5200, right: 5200, top: 2600, bottom: -2600, near: 100, far: 16_000 });
  sun.shadow.normalBias = 12;
  scene.add(sun);

  // ── The ground: the streets, the trip, the shadows ───────────────────────
  const moved = (line: Line): Line => line.map((value, i) => value - MIDDLE[i % 2]);
  const streets = city.roads.map((lines, i) => ribbon(lines.flat().map((steps) => moved(unpack(steps))), IVORY, NIGHT, [20, 13, 7][i], [1.7, 1.1, 0.7][i], 3 - i));
  const trip = moved(unpack(city.motorcycle.line));
  const ride = ribbon([trip], LATERITE, NIGHT, 26, 4.5, 6);
  const shade = new Mesh(new CircleGeometry(9000, 32).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.55, depthWrite: false }));
  shade.receiveShadow = true;
  shade.renderOrder = 5;
  scene.add(shade, ride.mesh, ...streets.map(({ mesh }) => mesh));

  // ── The letters ──────────────────────────────────────────────────────────
  const em = NAME.length / name.width;
  const letters = name.letters.map(({ x, shapes }, i) => {
    const solids = shapes.map((rings) => shapeOf(rings.map((ring) => pairs(ring.map((value) => value * em)))));
    const geometry = new ExtrudeGeometry(solids, { depth: NAME.height, bevelEnabled: true, bevelThickness: 8, bevelSize: 6, bevelOffset: -6, bevelSegments: 1, curveSegments: 1 });
    geometry.rotateX(-Math.PI / 2);
    // Drawn after the streets, which do not look at the depth.
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: '#efe5e1', roughness: 0.9, transparent: true }));
    mesh.position.set((x - name.width / 2) * em, 0, MIDDLE[1] - NAME.north);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 7;
    scene.add(mesh);
    return { mesh, x: mesh.position.x, delay: i * 0.06, lift: 0 };
  });

  // ── The point of the logo ────────────────────────────────────────────────
  const point = new Group();
  for (const [size, color, order] of [[1.45, NIGHT, 8], [1, LATERITE, 9]] as const) {
    const disc = new Mesh(new CircleGeometry(size, 40), new MeshBasicMaterial({ color, depthTest: false, transparent: true }));
    disc.renderOrder = order;
    point.add(disc);
  }
  scene.add(point);
  const stops = pairs(trip);
  const lengths = stops.map(() => 0);
  stops.forEach(([x, y], i) => { if (i) lengths[i] = lengths[i - 1] + Math.hypot(x - stops[i - 1][0], y - stops[i - 1][1]); });
  const total = lengths.at(-1)!;
  /** Where the trip is, from 0 to 1. */
  const along = (part: number) => {
    const at = part * total;
    const next = Math.max(1, lengths.findIndex((length) => length >= at));
    const t = (at - lengths[next - 1]) / (lengths[next] - lengths[next - 1] || 1);
    return [0, 1].map((axis) => stops[next - 1][axis] + (stops[next][axis] - stops[next - 1][axis]) * t);
  };

  // ── Time ─────────────────────────────────────────────────────────────────
  const size = { width: 1, height: 1 };
  const pointer = new Vector2();
  const lean = new Vector2();
  const raycaster = new Raycaster();
  let over: Mesh | null = null;
  let moving = false;
  let running = false;
  let frame = 0;
  let last = 0;
  let time = still ? TIME.rise + TIME.ride : 0;

  function draw(step: number) {
    const lap = TIME.ride + TIME.stay + TIME.fade;
    const since = still ? TIME.ride : Math.max(0, time - TIME.rise) % lap;
    const drawn = Math.min(since / TIME.ride, 1);
    const seen = time < TIME.rise ? 0 : 1 - ramp(since, TIME.ride + TIME.stay, lap);
    const [x, y] = along(ramp(drawn, 0, 1));

    lean.lerp(pointer, Math.min(1, step * 3));
    const yaw = still ? -0.08 : Math.sin(time * 0.22) * 0.09 + lean.x * 0.1;
    const pitch = (VIEW.pitch * Math.PI) / 180 - lean.y * 0.06;
    const distance = VIEW.length / (2 * Math.tan((VIEW.field * Math.PI) / 360) * camera.aspect);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);

    const metresPerPixel = VIEW.length / size.width;
    streets.forEach((street, i) => street.set({ width: Math.max(street.metres, street.pixels * metresPerPixel), opacity: [0.36, 0.22, 0.13][i] * ramp(time, 0, 1.2), reveal: 5200 }));
    ride.set({ width: Math.max(ride.metres, ride.pixels * metresPerPixel), opacity: seen, drawn: ramp(drawn, 0, 1) });
    point.position.set(x, 0, -y);
    point.quaternion.copy(camera.quaternion);
    point.scale.setScalar(Math.max(seen, 0.001) * Math.max(62, 6.5 * metresPerPixel));

    // A letter stands up as the trip passes in front of it, or under the pointer.
    for (const letter of letters) {
      const near = still ? 0 : seen * Math.exp(-(((x - letter.x) / 420) ** 2)) * (drawn < 1 ? 1 : 1 - ramp(since, TIME.ride, TIME.ride + 1));
      letter.lift += (Math.max(near, letter.mesh === over ? 1 : 0) - letter.lift) * Math.min(1, step * 7);
      const up = still ? 1 : 1 - (1 - Math.min(Math.max((time - letter.delay) / 1, 0), 1)) ** 4;
      letter.mesh.scale.y = Math.max(0.001, up * (1 + letter.lift * 1.1));
      letter.mesh.visible = up > 0.002;
    }
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    // After a pause, the story goes on from where it stopped.
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += step;
    if (moving) {
      moving = false;
      raycaster.setFromCamera(pointer, camera);
      over = (raycaster.intersectObjects(letters.map(({ mesh }) => mesh), false)[0]?.object as Mesh | undefined) ?? null;
    }
    draw(step);
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    Object.assign(size, { width, height });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw(0);
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    moving = true;
  };
  const onLeave = () => {
    pointer.set(0, 0);
    over = null;
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerleave', onLeave);
  resize();

  return {
    setRunning(next) {
      if (still || next === running) return;
      running = next;
      cancelAnimationFrame(frame);
      last = performance.now();
      if (running) frame = requestAnimationFrame(tick);
    },
    destroy() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      scene.traverse(release);
      renderer.dispose();
    },
  };
}
