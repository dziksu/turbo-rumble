import * as T from 'three';
import {
  SAW,
  STAMP,
  SUPPLY,
  SWEEPER,
  BARREL,
  sawPosition,
  stampHeight,
  stampEnd,
  stampImpact,
  supplyHeight,
  sweeperPose,
  type ArenaHazard,
  type ArenaState,
  type HazardKind,
} from '../shared/arena-hazards.ts';
import { ARENA_RADIUS, floorRadius } from '../shared/arena-layout.ts';
import {
  glowTexture,
  laneTexture,
  ringTexture,
  stripeTexture,
  targetTexture,
} from './arena-textures.ts';
import type { DebrisEffects } from './debris.ts';
import { disposeResources } from './resources.ts';

const FLOOR = 0.045;
interface HazardVisual {
  root: T.Group;
  update(age: number, seconds: number, ringsLeft: number): void;
}
interface BarrelVisual {
  root: T.Group;
  body: T.Group;
  skin: T.MeshStandardMaterial;
  spark: T.Sprite;
  position: T.Vector3;
  rotation: T.Quaternion;
}
const shadowed = <Item extends T.Object3D>(object: Item) => {
  object.traverse((node) => {
    if (node instanceof T.Mesh) node.castShadow = node.receiveShadow = true;
  });
  return object;
};
/** Draws whatever the server lists. Poses come from the same functions the server uses. */
export class ArenaHazardVisuals {
  readonly root = new T.Group();
  private readonly shown = new Map<number, HazardVisual>();
  private readonly barrels = new Map<number, BarrelVisual>();
  private readonly textures = {
    glow: glowTexture(),
    target: targetTexture(),
    ring: ringTexture(),
    stripe: stripeTexture(),
    danger: stripeTexture('#ff5a3c', '#2a1016'),
  };
  /** Materials and geometry kept for the whole visit, because hazards come and go all the time. */
  private readonly library = new T.Group();
  private readonly prototypes: Record<HazardKind | 'barrel', T.Group>;
  private lastSpark = 0;

  constructor(
    parent: T.Group,
    private readonly debris: DebrisEffects,
  ) {
    this.root.name = 'arena-hazards';
    parent.add(this.root, this.library);
    this.library.visible = false;
    this.prototypes = {
      stamp: this.stampModel(),
      saw: this.sawModel(),
      sweeper: this.sweeperModel(),
      supply: this.supplyModel(),
      barrel: this.barrelModel(),
    };
    this.library.add(...Object.values(this.prototypes));
  }
  private decal(map: T.Texture, size: number, color = '#ffffff') {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map,
        color,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -4,
        toneMapped: false,
      }),
    );
    mesh.position.y = FLOOR;
    mesh.renderOrder = 2;
    return mesh;
  }
  private halo(color: string, size: number) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: this.textures.glow,
        color,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    sprite.scale.setScalar(size);
    return sprite;
  }
  private stampModel() {
    const group = new T.Group(),
      press = new T.Group(),
      steel = new T.MeshStandardMaterial({ color: '#8b9bab', roughness: 0.42, metalness: 0.55 }),
      dark = new T.MeshStandardMaterial({ color: '#2c3a49', roughness: 0.6, metalness: 0.4 });
    const head = new T.Mesh(new T.CylinderGeometry(STAMP.radius, STAMP.radius, 2.2, 36), steel),
      face = new T.Mesh(new T.CylinderGeometry(STAMP.radius * 0.94, STAMP.radius, 0.5, 36), dark),
      bandMap = this.textures.stripe,
      band = new T.Mesh(
        new T.CylinderGeometry(STAMP.radius + 0.05, STAMP.radius + 0.05, 1, 36, 1, true),
        new T.MeshStandardMaterial({ map: bandMap, roughness: 0.55 }),
      ),
      shaft = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 7, 20), dark),
      collar = new T.Mesh(new T.CylinderGeometry(2.3, 3, 1.4, 24), steel);
    const uv = band.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 14);
    head.position.y = 1.5;
    face.position.y = 0.25;
    band.position.y = 1.6;
    collar.position.y = 3.2;
    shaft.position.y = 7;
    press.add(head, face, band, collar, shaft);
    press.name = 'press';
    shadowed(press);
    const target = this.decal(this.textures.target, STAMP.radius * 2.25);
    target.name = 'target';
    const closing = this.decal(this.textures.ring, STAMP.radius * 2.25, '#fff1d8');
    closing.name = 'closing';
    closing.position.y = FLOOR + 0.02;
    group.add(target, closing, press);
    return group;
  }
  private sawModel() {
    const group = new T.Group(),
      blade = new T.Group(),
      teeth = 18,
      shape = new T.Shape();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2,
        b = ((i + 0.72) / teeth) * Math.PI * 2,
        inner = SAW.radius * 0.84;
      if (i === 0) shape.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      else shape.lineTo(Math.cos(a) * inner, Math.sin(a) * inner);
      shape.lineTo(Math.cos(b) * SAW.radius, Math.sin(b) * SAW.radius);
    }
    shape.closePath();
    const disc = new T.Mesh(
      new T.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1),
      new T.MeshStandardMaterial({
        color: '#d9e3ec',
        roughness: 0.25,
        metalness: 0.7,
        emissive: '#ff5a1c',
        emissiveIntensity: 0.35,
      }),
    );
    const plate = new T.Mesh(
      new T.CylinderGeometry(SAW.radius * 0.45, SAW.radius * 0.45, 0.34, 24).rotateX(Math.PI / 2),
      new T.MeshStandardMaterial({ map: this.textures.danger, roughness: 0.5 }),
    );
    blade.add(disc, plate);
    blade.name = 'blade';
    shadowed(blade);
    const carrier = new T.Group();
    carrier.name = 'carrier';
    // The disc lies in the XY plane; the saw travels along +Z.
    const upright = new T.Group();
    upright.rotation.y = Math.PI / 2;
    upright.add(blade);
    const hot = this.halo('#ff8a2c', 7);
    hot.name = 'hot';
    carrier.add(upright, hot);
    const laneMap = laneTexture(),
      lane = new T.Mesh(
        new T.PlaneGeometry(SAW.halfWidth * 2.2, 1).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({
          map: laneMap,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -3,
          toneMapped: false,
        }),
      );
    lane.name = 'lane';
    lane.position.y = FLOOR;
    lane.renderOrder = 2;
    group.add(carrier, lane);
    return group;
  }
  private sweeperModel() {
    const group = new T.Group(),
      arm = new T.Group(),
      map = this.textures.stripe;
    const bar = new T.Mesh(
        new T.BoxGeometry(SWEEPER.reach * 2, SWEEPER.halfHeight * 2, SWEEPER.halfWidth * 2),
        new T.MeshStandardMaterial({
          map,
          roughness: 0.45,
          emissive: '#ff9a2c',
          emissiveIntensity: 0.12,
        }),
      ),
      uv = bar.geometry.getAttribute('uv'),
      normal = bar.geometry.getAttribute('normal');
    for (let i = 0; i < uv.count; i++)
      if (Math.abs(normal.getX(i)) < 0.5) uv.setX(i, uv.getX(i) * 24);
    arm.add(bar);
    for (const side of [-1, 1]) {
      const weight = new T.Mesh(
        new T.SphereGeometry(0.85, 18, 12),
        new T.MeshStandardMaterial({
          color: '#ff4a2c',
          emissive: '#ff2a10',
          emissiveIntensity: 0.6,
          roughness: 0.4,
        }),
      );
      weight.position.x = side * SWEEPER.reach;
      const light = this.halo('#ff5a2c', 4);
      light.position.copy(weight.position);
      arm.add(weight, light);
    }
    arm.name = 'arm';
    shadowed(arm);
    const circle = new T.Mesh(
      new T.RingGeometry(SWEEPER.reach - 0.12, SWEEPER.reach + 0.22, 72).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: '#ff6a3c',
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    circle.name = 'circle';
    circle.position.y = FLOOR;
    group.add(arm, circle);
    return group;
  }
  private supplyModel() {
    const group = new T.Group(),
      crate = new T.Group(),
      box = new T.Mesh(
        new T.BoxGeometry(2, 1.5, 2),
        new T.MeshStandardMaterial({
          color: '#ffc34a',
          roughness: 0.45,
          emissive: '#c97a10',
          emissiveIntensity: 0.35,
        }),
      );
    box.position.y = 0.95;
    crate.add(box);
    const strap = new T.MeshStandardMaterial({ color: '#17212c', roughness: 0.7 });
    for (const turned of [0, Math.PI / 2]) {
      const band = new T.Mesh(new T.BoxGeometry(2.06, 1.56, 0.34), strap);
      band.position.y = 0.95;
      band.rotation.y = turned;
      crate.add(band);
    }
    const parachute = new T.Group();
    const canopy = new T.Mesh(
      new T.SphereGeometry(2.6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.4),
      new T.MeshStandardMaterial({
        color: '#ff5a3c',
        roughness: 0.9,
        side: T.DoubleSide,
        flatShading: true,
      }),
    );
    canopy.position.y = 3.6;
    parachute.add(canopy);
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? 0.8 : -0.8,
        z = i < 2 ? 0.8 : -0.8,
        rope = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 3, 4), strap);
      rope.position.set(x * 1.35, 3, z * 1.35);
      rope.rotation.set(z * 0.34, 0, -x * 0.34);
      parachute.add(rope);
    }
    parachute.name = 'parachute';
    crate.add(parachute);
    crate.name = 'crate';
    shadowed(crate);
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.9, 1.5, 30, 20, 1, true).translate(0, 15, 0),
      new T.MeshBasicMaterial({
        color: '#ffd26b',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
    beam.name = 'beam';
    const spot = this.decal(this.textures.ring, 5.4, '#ffc34a');
    spot.name = 'spot';
    group.add(crate, beam, spot);
    return group;
  }
  private barrelModel() {
    const group = new T.Group(),
      body = new T.Group(),
      skin = new T.MeshStandardMaterial({
        color: '#e2432b',
        emissive: '#ff2a10',
        emissiveIntensity: 0.15,
        roughness: 0.45,
      }),
      dark = new T.MeshStandardMaterial({ color: '#1a2430', roughness: 0.6 }),
      drum = new T.Mesh(
        new T.CylinderGeometry(BARREL.radius, BARREL.radius, BARREL.height, 18),
        skin,
      ),
      label = new T.Mesh(
        new T.CylinderGeometry(BARREL.radius + 0.02, BARREL.radius + 0.02, 0.42, 18, 1, true),
        new T.MeshStandardMaterial({ map: this.textures.stripe, roughness: 0.5 }),
      );
    const uv = label.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 6);
    body.add(drum, label);
    for (const y of [-0.42, 0.42]) {
      const hoop = new T.Mesh(new T.TorusGeometry(BARREL.radius + 0.01, 0.055, 6, 18), dark);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = y * BARREL.height;
      body.add(hoop);
    }
    body.name = 'body';
    drum.name = 'skin';
    shadowed(body);
    const spark = this.halo('#ffb13c', 3.4);
    spark.name = 'spark';
    group.add(body, spark);
    return group;
  }
  /** Own materials per instance only where the look changes over time. */
  private spawn(kind: HazardKind | 'barrel') {
    const root = this.prototypes[kind].clone();
    this.root.add(root);
    return root;
  }
  private own<Item extends T.Mesh | T.Sprite>(root: T.Group, name: string): Item {
    const object = root.getObjectByName(name) as Item;
    object.material = (object.material as T.Material).clone();
    return object;
  }
  private make(hazard: ArenaHazard): HazardVisual {
    const root = this.spawn(hazard.kind);
    if (hazard.kind === 'stamp') {
      root.position.set(hazard.x, 0, hazard.z);
      const press = root.getObjectByName('press')!,
        target = this.own<T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>(root, 'target'),
        closing = this.own<T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>(root, 'closing');
      return {
        root,
        update: (age, seconds) => {
          const height = stampHeight(age),
            close = Math.max(0, 1 - age / STAMP.warning);
          press.visible = height !== null;
          press.position.y = height ?? 0;
          // It folds away before it could fly into the camera.
          const leaving = Math.max(0, (age - stampEnd + STAMP.rise * 0.45) / (STAMP.rise * 0.45));
          press.scale.setScalar(Math.max(0.01, 1 - leaving ** 2));
          target.visible = closing.visible = age >= 0 && age < stampImpact + 6;
          target.material.opacity = 0.55 + Math.sin(seconds * 16) * 0.25 + (1 - close) * 0.2;
          closing.scale.setScalar(1 + close * 1.5);
          closing.material.opacity = 1 - close * 0.7;
        },
      };
    }
    if (hazard.kind === 'saw') {
      const carrier = root.getObjectByName('carrier')!,
        blade = root.getObjectByName('blade')!,
        lane = this.own<T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>(root, 'lane'),
        map = lane.material.map!.clone();
      map.needsUpdate = true;
      lane.material.map = map;
      carrier.rotation.y = lane.rotation.y = hazard.angle;
      return {
        root,
        update: (age, seconds, ringsLeft) => {
          const at = sawPosition(hazard, age);
          carrier.visible = !!at;
          if (at) {
            carrier.position.set(at.x, at.y, at.z);
            blade.rotation.z = -seconds * 24;
          }
          const reach = ringsLeft === 3 ? ARENA_RADIUS * 0.96 : floorRadius(ringsLeft),
            half = Math.sqrt(
              Math.max(1, reach * reach - hazard.x * hazard.x - hazard.z * hazard.z),
            );
          lane.position.set(hazard.x, FLOOR, hazard.z);
          lane.scale.z = half * 2;
          map.repeat.y = (half * 2) / 2.8;
          map.offset.y = -seconds * 2.6;
          lane.visible = age >= 0;
          lane.material.opacity = at
            ? 0.4
            : Math.min(1, age / 8) * (0.7 + Math.sin(seconds * 18) * 0.25);
        },
      };
    }
    if (hazard.kind === 'sweeper') {
      const arm = root.getObjectByName('arm')!,
        circle = this.own<T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>(root, 'circle');
      return {
        root,
        update: (age, seconds) => {
          const pose = sweeperPose(hazard, age);
          arm.position.y = pose.y;
          arm.rotation.y = pose.yaw;
          arm.visible = pose.y > -1;
          circle.material.opacity = 0.35 + Math.sin(seconds * 9) * 0.2;
        },
      };
    }
    root.position.set(hazard.x, 0, hazard.z);
    const crate = root.getObjectByName('crate')!,
      parachute = root.getObjectByName('parachute')!,
      spot = root.getObjectByName('spot')!;
    return {
      root,
      update: (age, seconds) => {
        const height = supplyHeight(age);
        crate.position.y = height + (height ? 0 : Math.abs(Math.sin(seconds * 3)) * 0.35);
        crate.rotation.y = seconds * (height ? 0.8 : 1.6);
        parachute.visible = age < SUPPLY.fall;
        spot.scale.setScalar(1 + Math.sin(seconds * 6) * 0.08);
      },
    };
  }
  private remove(root: T.Group) {
    this.root.remove(root);
    disposeResources([root], [this.library]);
  }
  update(state: ArenaState | undefined, tick: number, seconds: number, dt: number, live: boolean) {
    const hazards = state?.hazards ?? [],
      ids = new Set(hazards.map((hazard) => hazard.id));
    for (const [id, visual] of this.shown)
      if (!ids.has(id)) {
        this.remove(visual.root);
        this.shown.delete(id);
      }
    const sparkling = live && seconds - this.lastSpark > 0.05;
    if (sparkling) this.lastSpark = seconds;
    for (const hazard of hazards) {
      let visual = this.shown.get(hazard.id);
      if (!visual) this.shown.set(hazard.id, (visual = this.make(hazard)));
      const age = tick - hazard.tick;
      visual.root.visible = age >= 0;
      visual.update(age, seconds, state?.ringsLeft ?? 3);
      const at = hazard.kind === 'saw' && sparkling ? sawPosition(hazard, age) : null;
      if (at && at.y > 0.5)
        this.debris.sparks({ x: at.x, y: 0.2, z: at.z }, 4, {
          x: -Math.sin(hazard.angle) * 12,
          y: 6,
          z: -Math.cos(hazard.angle) * 12,
        });
    }
    this.updateBarrels(state, tick, seconds, dt, sparkling);
  }
  private updateBarrels(
    state: ArenaState | undefined,
    tick: number,
    seconds: number,
    dt: number,
    sparkling: boolean,
  ) {
    const barrels = state?.barrels ?? [],
      ids = new Set(barrels.map((barrel) => barrel.id));
    for (const [id, visual] of this.barrels)
      if (!ids.has(id)) {
        this.remove(visual.root);
        this.barrels.delete(id);
      }
    for (const barrel of barrels) {
      let visual = this.barrels.get(barrel.id);
      if (!visual) {
        const root = this.spawn('barrel');
        visual = {
          root,
          body: root.getObjectByName('body') as T.Group,
          skin: this.own<T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>(root, 'skin').material,
          spark: root.getObjectByName('spark') as T.Sprite,
          position: new T.Vector3().copy(barrel.position),
          rotation: new T.Quaternion().copy(barrel.rotation),
        };
        root.position.copy(barrel.position);
        visual.body.quaternion.copy(barrel.rotation);
        this.barrels.set(barrel.id, visual);
      }
      visual.position.copy(barrel.position);
      visual.rotation.copy(barrel.rotation);
      const follow = 1 - Math.exp(-dt * 23);
      visual.root.position.lerp(visual.position, follow);
      visual.body.quaternion.slerp(visual.rotation, follow);
      const left = barrel.fuse ? Math.max(0, barrel.fuse - tick) / BARREL.fuse : 1,
        pulse = barrel.fuse ? 0.5 + 0.5 * Math.sin(seconds * (18 + (1 - left) * 40)) : 0;
      visual.skin.emissiveIntensity = barrel.fuse ? 0.8 + pulse * 3 : 0.15;
      visual.spark.visible = barrel.fuse > 0;
      visual.body.scale.setScalar(1 + pulse * 0.12);
      if (barrel.fuse && sparkling) this.debris.sparks(visual.root.position, 1);
    }
  }
}
