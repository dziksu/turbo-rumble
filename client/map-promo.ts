import * as T from 'three';
import type { GameScene } from './scene.ts';
import { COLORS, type CarState, type Snapshot } from '../shared/types.ts';
import type { MapId } from '../shared/maps.ts';

/** Everything is placed along the track, so a shot survives small changes of the circuit. */
interface PromoCar {
  /** Metres after the jump, metres to the left of the centre line, metres above the road. */
  at: number;
  side: number;
  lift: number;
  slot: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  boosted?: boolean;
  steering?: number;
}
interface PromoShot {
  /** Picture size in pixels; defaults to the lobby card. */
  size?: [width: number, height: number];
  /** Track position the shot is built around; defaults to the first jump. */
  s?: number;
  fov: number;
  /** Camera and target as [along the road, to the left, up]. */
  camera: [number, number, number];
  target: [number, number, number];
  cars: PromoCar[];
  blasts: { at: number; side: number; up: number; size: number }[];
  seconds: number;
  /** Warmer or duskier sky than in the race; the scenery itself stays as in the game. */
  sky?: [zenith: string, horizon: string];
  exposure?: number;
}
const SHOTS: Record<MapId, PromoShot> = {
  desert: {
    fov: 42,
    camera: [19, 1, 1.2],
    target: [0, 0.6, 4.4],
    sky: ['#e2703a', '#ffdb98'],
    cars: [
      { at: 9.5, side: 1.6, lift: 2.5, slot: 5, pitch: -0.16, roll: 0.16, yaw: 0.2, boosted: true },
      { at: 2, side: -3.4, lift: 4.6, slot: 3, pitch: -0.16, roll: -0.14, boosted: true },
      { at: 8, side: -4.4, lift: 0, slot: 4, yaw: 0.45, steering: 1, boosted: true },
    ],
    blasts: [{ at: -9, side: 1.5, up: 6, size: 1.8 }],
    seconds: 14,
  },
  forest: {
    fov: 42,
    camera: [14, -15, 2],
    target: [8.6, 0, 4],
    sky: ['#3f93b8', '#f6e2b0'],
    cars: [
      { at: 8.5, side: -5, lift: 3, slot: 4, pitch: -0.16, roll: -0.16, boosted: true },
      { at: 1, side: -1, lift: 5, slot: 3, pitch: -0.24, roll: 0.1, boosted: true },
      { at: 16.4, side: 3.4, lift: 0, slot: 5, yaw: -0.3, steering: -1, boosted: true },
    ],
    blasts: [{ at: -7, side: 9, up: 5.4, size: 1.5 }],
    seconds: 21,
  },
  volcano: {
    fov: 46,
    camera: [11, 15, 1.6],
    target: [6.3, 0, 4.5],
    sky: ['#3d2f66', '#f0945f'],
    cars: [
      { at: 6, side: 6.8, lift: 3.3, slot: 3, pitch: -0.16, roll: 0.16, boosted: true },
      { at: 6, side: -6, lift: 5, slot: 5, pitch: -0.1, roll: -0.12, yaw: 0.2, boosted: true },
      { at: 12.5, side: -1, lift: 0, slot: 0, yaw: 0.35, steering: 1, boosted: true },
    ],
    blasts: [{ at: -6, side: -1, up: 4.6, size: 1.5 }],
    seconds: 34,
  },
};
export const PROMO_SIZE = { width: 1280, height: 720 };

function skyTexture(zenith: string, horizon: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const context = canvas.getContext('2d')!,
    gradient = context.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, zenith);
  gradient.addColorStop(0.62, horizon);
  gradient.addColorStop(1, horizon);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 4, 512);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
/** Faceted fire in the low-poly style: a white-hot core, orange lobes and dark smoke on top. */
export function fireball(center: T.Vector3, size: number) {
  const group = new T.Group();
  group.position.copy(center);
  const lobes = 46;
  for (let i = 0; i < lobes; i++) {
    const a = i * 2.399,
      height = 1 - (2 * (i + 0.5)) / lobes,
      ring = Math.sqrt(1 - height * height),
      grain = (i * 0.618) % 1,
      smoke = height > 0.15 && grain > 0.52,
      reach = size * (smoke ? 2.5 : 1.5 + grain * 0.8);
    const lobe = new T.Mesh(
      new T.IcosahedronGeometry(size * (smoke ? 0.95 : 0.7 + grain * 0.45), 1),
      smoke
        ? new T.MeshStandardMaterial({ color: '#4a3b3d', flatShading: true, roughness: 1 })
        : new T.MeshStandardMaterial({
            color: '#ff8a1f',
            emissive: ['#ff5a0a', '#ff8412', '#ffb52e'][i % 3],
            emissiveIntensity: 1.1,
            flatShading: true,
          }),
    );
    lobe.position.set(
      Math.sin(a) * ring * reach,
      height * reach + (smoke ? size * 0.9 : 0),
      Math.cos(a) * ring * reach,
    );
    lobe.rotation.set(i, a, 0);
    group.add(lobe);
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399,
      distance = size * (2.9 + ((i * 0.37) % 1) * 2.6);
    const spark = new T.Mesh(
      new T.TetrahedronGeometry(size * (0.1 + ((i * 0.618) % 1) * 0.14)),
      new T.MeshBasicMaterial({ color: i % 3 ? '#ffb02e' : '#ffe08a' }),
    );
    spark.position.set(
      Math.sin(a) * distance,
      (((i * 0.23) % 1) * 1.5 - 0.35) * distance,
      Math.cos(a) * distance,
    );
    group.add(spark);
  }
  return group;
}
/** Real cars, effects and scenery of the game, frozen at the best moment of a jump. */
export async function renderPromo(scene: GameScene, mapId: MapId, overrides: Partial<PromoShot>) {
  const shot = { ...SHOTS[mapId], ...overrides },
    track = scene.track,
    origin = shot.s ?? track.GAPS[0].s;
  const point = ([along, side, up]: [number, number, number]) => {
    // A straight local frame keeps the framing independent of the next corner.
    const at = track.trackAt(origin);
    return at.p
      .clone()
      .addScaledVector(at.t, along)
      .addScaledVector(at.n, side)
      .setY(at.p.y + up);
  };
  const cars = shot.cars.map((car): CarState => {
    const at = track.trackAt(origin + car.at),
      yaw = at.yaw + (car.yaw ?? 0);
    const position = at.p.clone().addScaledVector(at.n, car.side);
    position.y = (car.lift ? at.p.y : track.surfaceHeight(position)) + 0.62 + car.lift;
    const q = new T.Quaternion().setFromEuler(
      new T.Euler(car.pitch ?? 0, yaw, car.roll ?? 0, 'YXZ'),
    );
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
      weapon: null,
      progress: origin + car.at,
      position,
      yaw,
      speed: 24,
      frozen: false,
      boosted: !!car.boosted,
      invulnerable: false,
      rotation: { x: q.x, y: q.y, z: q.z, w: q.w },
      steering: car.steering ?? 0,
      drift: car.steering ?? 0,
      slip: car.steering ? 0.5 : 0,
      grounded: !car.lift,
    };
  });
  const snapshot = (tick: number): Snapshot => ({
    settings: { mapId } as Snapshot['settings'],
    code: 'PROMO',
    phase: 'racing',
    tick,
    seconds: tick / 50,
    summaryAt: 0,
    lap: 1,
    lapLimit: 3,
    cameraProgress: origin,
    cars,
    projectiles: [],
    pickups: [],
    events: [],
    results: [],
    round: 1,
    message: '',
    canStart: false,
  });
  cancelAnimationFrame(scene.raf);
  const [width, height] = shot.size ?? [PROMO_SIZE.width, PROMO_SIZE.height];
  scene.resizeObserver.disconnect();
  scene.renderer.setPixelRatio(1);
  scene.renderer.setSize(width, height);
  scene.camera.aspect = width / height;
  scene.camera.fov = shot.fov;
  scene.camera.updateProjectionMatrix();
  scene.debris.setViewport(height);
  if (shot.sky) {
    scene.scene.background = skyTexture(...shot.sky);
    scene.scene.fog?.color.set(shot.sky[1]);
  }
  scene.renderer.toneMappingExposure = shot.exposure ?? scene.renderer.toneMappingExposure;
  const position = point(shot.camera),
    aim = point(shot.target).sub(position).normalize();
  // Aiming far away selects the long fog of the overview, so mountains stay visible.
  scene.inspectionPose = { position, target: position.clone().addScaledVector(aim, 118) };
  for (const b of shot.blasts) scene.scene.add(fireball(point([b.at, b.side, b.up]), b.size));
  const frame = (now: number) => {
    scene.frame(now);
    cancelAnimationFrame(scene.raf);
  };
  // Signs would be cut by the crop of the lobby card.
  scene.scene.traverse((node) => {
    if (node instanceof T.Sprite) node.visible = false;
  });
  const start = performance.now(),
    first = Math.round(shot.seconds * 50),
    count = 34;
  for (let i = 0; i < count; i++) {
    scene.setState(snapshot(first + i));
    for (const car of scene.cars.values()) {
      car.label.visible = car.ring.visible = false;
      const stripe = car.lean.getObjectByName('player-stripe');
      if (stripe) stripe.visible = false;
    }
    frame(start + i * 20);
  }
  const canvas = scene.renderer.domElement;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas export failed'))),
      'image/png',
    );
  });
}
