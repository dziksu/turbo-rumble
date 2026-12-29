import * as T from 'three';
import {
  SAW,
  STAMP,
  stampImpact,
  type ArenaHazard,
  type PlateDrop,
} from '../shared/arena-hazards.ts';
import { ARENA_PICKUPS, ARENA_SIDES } from '../shared/arena-layout.ts';
import { DEFAULT_SETTINGS } from '../shared/maps.ts';
import { PHYSICS_HZ } from '../shared/rules.ts';
import { COLORS, type CarState, type Snapshot, type Weapon } from '../shared/types.ts';
import { fireball } from './map-promo.ts';
import { GameScene } from './scene.ts';

type Triple = [x: number, y: number, z: number];
interface PromoCar {
  slot: number;
  at: Triple;
  yaw: number;
  pitch?: number;
  roll?: number;
  boosted?: boolean;
  steering?: number;
  weapon?: Weapon;
}
/** World coordinates: the floor is at y = 0, +Z points towards the camera side of the arena. */
interface ArenaShot {
  size: [width: number, height: number];
  fov: number;
  camera: Triple;
  target: Triple;
  cars: PromoCar[];
  /** Height of the falling press above the floor. */
  stamps: { x: number; z: number; height: number }[];
  /** `along` is the way from the middle of the lane, `angle` its direction. */
  saws: { x: number; z: number; angle: number; along: number }[];
  rockets: { at: Triple; yaw: number; slot: number }[];
  barrels: { at: Triple; tilt: number; burning?: boolean }[];
  blasts: { at: Triple; size: number }[];
  /** Plates that already fell, and plates that still blink. */
  fallen: number[];
  blinking: number[];
  screen: string;
}
/** The last car dives off the edge, a press comes down and a saw cuts through. */
const ACTION: ArenaShot = {
  size: [1672, 941],
  fov: 46,
  camera: [-1.5, 3.7, 36],
  target: [0.6, 3.9, 12],
  cars: [
    { slot: 4, at: [3.4, 2.3, 26], yaw: -0.75, pitch: 0.06, roll: 0.24, boosted: true },
    { slot: 2, at: [9.6, 3.3, 21.5], yaw: 0.9, pitch: 0.3, roll: -0.5, boosted: true },
    { slot: 1, at: [-4.6, 0, 19.5], yaw: 0.75, steering: -1, boosted: true },
    { slot: 3, at: [0.4, 0, 14.5], yaw: -0.7, steering: 1 },
  ],
  stamps: [{ x: 9.6, z: 7, height: 5.4 }],
  saws: [{ x: -6, z: 2, angle: 1.2, along: -6 }],
  rockets: [{ at: [-0.6, 1.3, 22.6], yaw: 1.15, slot: 1 }],
  barrels: [
    { at: [5.6, 6.6, 20], tilt: 0.8, burning: true },
    { at: [-9.5, 0.75, 17], tilt: 0 },
  ],
  blasts: [{ at: [15.5, 2.6, 15], size: 1.5 }],
  fallen: [24, 25, 35],
  blinking: [26, 27, 34],
  screen: 'TURBO RUMBLE',
};
const SHOTS: Record<string, ArenaShot> = {
  menu: ACTION,
  card: { ...ACTION, size: [1280, 720], camera: [2.4, 3.7, 36], target: [4.4, 4.3, 12] },
  tall: { ...ACTION, size: [1080, 1920], fov: 66, camera: [2, 3.7, 37], target: [4, 7, 12] },
};

function carState(car: PromoCar): CarState {
  const [x, y, z] = car.at,
    q = new T.Quaternion().setFromEuler(new T.Euler(car.pitch ?? 0, car.yaw, car.roll ?? 0, 'YXZ'));
  return {
    id: `promo-${car.slot}`,
    name: '',
    color: COLORS[car.slot],
    slot: car.slot,
    bot: true,
    connected: true,
    ready: true,
    alive: true,
    score: 0,
    wins: 0,
    weapon: car.weapon ?? null,
    progress: 0,
    position: { x, y: y + 0.62, z },
    yaw: car.yaw,
    speed: 24,
    frozen: false,
    boosted: !!car.boosted,
    invulnerable: false,
    rotation: { x: q.x, y: q.y, z: q.z, w: q.w },
    steering: car.steering ?? 0,
    drift: car.steering ?? 0,
    slip: car.steering ? 0.5 : 0,
    grounded: !y,
  };
}
/** Frames before the picture is taken: effects, wheels and shadows need a moment to settle. */
const FRAMES = 34;

/** Real cars, hazards and scenery of the game, frozen at one staged moment. */
async function renderArenaPromo(scene: GameScene, shot: ArenaShot) {
  await scene.ready;
  const first = 1000,
    last = first + FRAMES - 1;
  let id = 1;
  const hazards: ArenaHazard[] = [
    ...shot.stamps.map(({ x, z, height }): ArenaHazard => {
      const fallen = STAMP.fall * Math.sqrt(Math.max(0, 1 - height / STAMP.start));
      return {
        id: id++,
        kind: 'stamp',
        tick: last - Math.min(stampImpact - 1, STAMP.warning + fallen),
        x,
        z,
        angle: 0,
      };
    }),
    ...shot.saws.map(({ x, z, angle, along }): ArenaHazard => {
      const age = SAW.warning + ((along + SAW.reach) / SAW.speed) * PHYSICS_HZ;
      return { id: id++, kind: 'saw', tick: last - age, x, z, angle };
    }),
  ];
  const drops: PlateDrop[] = [
    ...shot.fallen.map((plate): PlateDrop => [plate, last - 200, 0]),
    ...shot.blinking.map((plate): PlateDrop => [plate, last + 25, 0]),
  ];
  const quaternion = (x: number, y: number, z: number) => {
    const q = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
    return { x: q.x, y: q.y, z: q.z, w: q.w };
  };
  const snapshot = (tick: number): Snapshot => ({
    settings: { ...DEFAULT_SETTINGS, mode: 'arena' },
    code: 'PROMO',
    phase: 'racing',
    tick,
    seconds: 0,
    summaryAt: 0,
    lap: 1,
    lapLimit: 1,
    cameraProgress: 0,
    cars: shot.cars.map(carState),
    projectiles: shot.rockets.map(({ at: [x, y, z], yaw, slot }, i) => ({
      id: 500 + i,
      owner: `promo-${slot}`,
      kind: 'rocket',
      position: { x, y, z },
      yaw,
    })) as Snapshot['projectiles'],
    pickups: ARENA_PICKUPS.map(({ id: pickup, position }) => ({
      id: pickup,
      position,
      active: !shot.fallen.includes(2 * ARENA_SIDES + (pickup % ARENA_SIDES)),
    })),
    events: [],
    results: [],
    round: 1,
    message: '',
    canStart: false,
    arena: {
      goAt: 0,
      rounds: 5,
      ringsLeft: 3,
      nextCollapse: 0,
      drops,
      hazards,
      barrels: shot.barrels.map(({ at: [x, y, z], tilt, burning }, i) => ({
        id: 700 + i,
        fuse: burning ? last + 12 : 0,
        position: { x, y, z },
        rotation: quaternion(tilt, tilt * 0.6, tilt * 0.4),
      })),
    },
  });
  cancelAnimationFrame(scene.raf);
  const [width, height] = shot.size;
  scene.resizeObserver.disconnect();
  scene.renderer.setPixelRatio(1);
  scene.renderer.setSize(width, height);
  scene.camera.aspect = width / height;
  scene.camera.fov = shot.fov;
  scene.camera.updateProjectionMatrix();
  scene.debris.setViewport(height);
  scene.inspectionPose = {
    position: new T.Vector3(...shot.camera),
    target: new T.Vector3(...shot.target),
  };
  for (const { at, size } of shot.blasts) scene.scene.add(fireball(new T.Vector3(...at), size));
  const start = performance.now();
  for (let i = 0; i < FRAMES; i++) {
    scene.setState(snapshot(first + i));
    scene.arena?.stadium.show(shot.screen, '#ffc34a');
    scene.arena?.stadium.cheer(1000, 1);
    for (const car of scene.cars.values()) car.label.visible = car.ring.visible = false;
    scene.frame(start + i * 20);
    cancelAnimationFrame(scene.raf);
  }
  return new Promise<Blob>((resolve, reject) => {
    scene.renderer.domElement.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas export failed'))),
      'image/png',
    );
  });
}

/** Development only: /map-check?map=arena&shot=menu, or shot={"base":"menu","fov":40}. */
export async function mountArenaPromo(app: HTMLElement, wanted: string) {
  const change = wanted.startsWith('{')
      ? (JSON.parse(wanted) as Partial<ArenaShot> & { base?: string })
      : { base: wanted },
    shot = { ...(SHOTS[change.base ?? ''] ?? ACTION), ...change };
  document.title = 'Arena · promo picture';
  app.innerHTML = '<main id="map-world" style="height:100svh"></main><p id="map-status"></p>';
  const scene = new GameScene(document.querySelector('#map-world')!, () => {}, 'arena');
  await document.fonts.load("132px 'Bungee'");
  const save = document.createElement('a');
  save.id = 'promo-file';
  save.href = URL.createObjectURL(await renderArenaPromo(scene, shot));
  save.download = `arena-${change.base || 'menu'}.png`;
  save.textContent = 'Save the picture';
  document.querySelector('#map-status')!.replaceChildren(save);
  window.addEventListener('pagehide', () => scene.destroy(), { once: true });
}
