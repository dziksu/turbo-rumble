import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { platePose, type PlateDrop } from '../shared/arena-hazards.ts';
import {
  ARENA_SIDES,
  BUMPER,
  BUMPERS,
  CORE_RADIUS,
  HUB,
  PADS,
  PAD_RADIUS,
  PLATES,
  PLATE_THICKNESS,
  polar,
  sectorAngle,
  type Point,
} from '../shared/arena-layout.ts';
import {
  PLATE_WALL,
  coreTexture,
  glowTexture,
  plateTexture,
  stripeTexture,
} from './arena-textures.ts';

const EDGE_GLOW = ['#46d9ff', '#ff9d3c', '#ffc34a'] as const;
const ALARM = new T.Color('#ff2410');
/** A flat-shaded prism. Corners run around the outline as seen from above. */
function prism(corners: readonly Point[], uv: (p: Point) => [number, number]) {
  const position: number[] = [],
    uvs: number[] = [];
  const vertex = (p: Point, y: number, u: number, v: number) => {
    position.push(p.x, y, p.z);
    uvs.push(u, v);
  };
  for (let i = 1; i < corners.length - 1; i++)
    for (const p of [corners[0], corners[i], corners[i + 1]]) vertex(p, 0, ...uv(p));
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length],
      low = -PLATE_THICKNESS,
      wall = PLATE_WALL * 0.92;
    vertex(a, 0, 0, wall);
    vertex(a, low, 0, 0.004);
    vertex(b, 0, 1, wall);
    vertex(b, 0, 1, wall);
    vertex(a, low, 0, 0.004);
    vertex(b, low, 1, 0.004);
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
interface PlateVisual {
  group: T.Group;
  material: T.MeshStandardMaterial;
  glow: T.Color;
}
/** The breakable floor with everything bolted to it. */
export class ArenaFloor {
  readonly root = new T.Group();
  /** Flat stand-in used to project skid marks and scorches. Never drawn. */
  readonly surface: T.Mesh;
  private readonly plates: PlateVisual[] = [];
  private readonly padRings: { mesh: T.Mesh; phase: number }[] = [];
  private readonly bumperCaps: T.MeshStandardMaterial[] = [];
  private readonly bumperHit: number[] = BUMPERS.map(() => -9);
  private readonly beacon = new T.Group();

  constructor(parent: T.Group) {
    this.root.name = 'arena-floor';
    parent.add(this.root);
    const outline = Array.from({ length: ARENA_SIDES }, (_, i) =>
      polar(CORE_RADIUS, sectorAngle(i + 0.5)),
    );
    const core = new T.Mesh(
      prism(outline, (p) => [p.x / CORE_RADIUS / 2 + 0.5, -p.z / CORE_RADIUS / 2 + 0.5]),
      new T.MeshStandardMaterial({
        map: coreTexture(false),
        emissiveMap: coreTexture(true),
        emissive: '#46d9ff',
        emissiveIntensity: 1.1,
        roughness: 0.62,
        metalness: 0.15,
      }),
    );
    core.receiveShadow = core.castShadow = true;
    this.root.add(core);
    this.surface = new T.Mesh(
      new T.CircleGeometry(PLATES[24].corners[2].z * 1.2, 24).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ visible: false }),
    );
    this.surface.updateMatrixWorld();
    this.root.add(this.surface);
    this.buildPlates();
    this.buildHub();
  }
  private buildPlates() {
    const looks = new Map<string, { map: T.Texture; glow: T.Texture }>(),
      steel = new T.MeshStandardMaterial({ color: '#2b3b4c', roughness: 0.55, metalness: 0.4 }),
      railStripes = new T.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6 }),
      neon = new T.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false });
    const geometries = [0, 1, 2].map((ring) => {
      const plate = PLATES[ring * ARENA_SIDES],
        [a, b, c, d] = plate.corners,
        local = (p: Point): Point => ({ x: p.x, z: p.z - plate.center.z }),
        depth = c.z - a.z;
      return prism([a, c, d, b].map(local), (p) => [
        p.x / (d.x - c.x) + 0.5,
        PLATE_WALL + ((p.z + plate.center.z - a.z) / depth) * (1 - PLATE_WALL),
      ]);
    });
    for (const plate of PLATES) {
      const key = plate.ring + (plate.gate ? 'g' : '');
      let look = looks.get(key);
      if (!look) {
        look = { map: plateTexture(plate, false), glow: plateTexture(plate, true) };
        looks.set(key, look);
      }
      const glow = new T.Color(plate.gate ? '#ff5436' : EDGE_GLOW[plate.ring]),
        material = new T.MeshStandardMaterial({
          map: look.map,
          emissiveMap: look.glow,
          emissive: glow.clone(),
          emissiveIntensity: 0.9,
          roughness: 0.68,
          metalness: 0.12,
        }),
        group = new T.Group(),
        mesh = new T.Mesh(geometries[plate.ring], material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      group.rotation.order = 'YXZ';
      group.position.set(plate.center.x, 0, plate.center.z);
      group.rotation.y = sectorAngle(plate.sector);
      if (plate.ring === 2 && !plate.gate) {
        const width = Math.hypot(
            plate.corners[2].x - plate.corners[3].x,
            plate.corners[2].z - plate.corners[3].z,
          ),
          edge = PLATES[24].corners[2].z - PLATES[24].center.z - 0.35;
        const rail = new T.Mesh(new T.BoxGeometry(width - 0.5, 0.75, 0.56), railStripes);
        const uv = rail.geometry.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 9);
        rail.position.set(0, 0.55, edge);
        rail.castShadow = rail.receiveShadow = true;
        const strip = new T.Mesh(new T.BoxGeometry(width - 0.5, 0.12, 0.2), neon);
        strip.position.set(0, 1.0, edge);
        group.add(rail, strip);
        for (const side of [-1, 1]) {
          const post = new T.Mesh(new T.BoxGeometry(0.5, 1.5, 0.8), steel);
          post.position.set(side * (width / 2 - 0.25), 0.75, edge);
          post.castShadow = true;
          group.add(post);
        }
      }
      this.root.add(group);
      this.plates.push({ group, material, glow });
    }
    for (const pad of PADS) this.addPad(pad);
    BUMPERS.forEach((bumper) => this.addBumper(bumper, steel));
  }
  private local(plate: number, p: Point) {
    const center = PLATES[plate].center;
    return new T.Vector3(0, 0, Math.hypot(p.x, p.z) - Math.hypot(center.x, center.z));
  }
  private addPad(pad: (typeof PADS)[number]) {
    const at = this.local(pad.sector, pad),
      group = this.plates[pad.sector].group;
    const base = new T.Mesh(
      new T.CylinderGeometry(PAD_RADIUS, PAD_RADIUS + 0.25, 0.14, 24),
      new T.MeshStandardMaterial({ color: '#0f2b3c', roughness: 0.5 }),
    );
    base.position.copy(at).setY(0.06);
    base.receiveShadow = true;
    group.add(base);
    for (let i = 0; i < 3; i++) {
      const mesh = new T.Mesh(
        new T.RingGeometry(PAD_RADIUS * 0.78, PAD_RADIUS * 0.98, 32).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({
          color: '#5df2ff',
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
          toneMapped: false,
        }),
      );
      mesh.position.copy(at).setY(0.16);
      group.add(mesh);
      this.padRings.push({ mesh, phase: i / 3 });
    }
  }
  private addBumper(bumper: (typeof BUMPERS)[number], steel: T.Material) {
    const at = this.local(bumper.sector, bumper),
      group = this.plates[bumper.sector].group,
      cap = new T.MeshStandardMaterial({
        color: '#ff4fa0',
        emissive: '#ff2f8d',
        emissiveIntensity: 0.9,
        roughness: 0.35,
      });
    this.bumperCaps.push(cap);
    const body = new T.Mesh(
        new T.CylinderGeometry(BUMPER.radius * 0.86, BUMPER.radius * 0.95, BUMPER.height, 20),
        steel,
      ),
      band = new T.Mesh(new T.TorusGeometry(BUMPER.radius * 0.95, 0.24, 8, 28), cap),
      top = new T.Mesh(new T.CylinderGeometry(BUMPER.radius * 0.7, BUMPER.radius, 0.35, 20), cap);
    body.position.copy(at).setY(BUMPER.height / 2);
    band.position.copy(at).setY(BUMPER.height * 0.55);
    band.rotation.x = Math.PI / 2;
    top.position.copy(at).setY(BUMPER.height + 0.1);
    body.castShadow = top.castShadow = true;
    group.add(body, band, top);
  }
  private buildHub() {
    const steel = new T.MeshStandardMaterial({ color: '#25384b', roughness: 0.5, metalness: 0.4 }),
      gold = new T.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.55 }),
      neon = new T.MeshBasicMaterial({ color: '#5df2ff', toneMapped: false });
    const drum = new T.Mesh(new T.CylinderGeometry(HUB.radius, HUB.radius, 1.6, 24), steel);
    drum.position.y = 0.8;
    const band = new T.Mesh(
      new T.CylinderGeometry(HUB.radius + 0.06, HUB.radius + 0.06, 0.55, 24, 1, true),
      gold,
    );
    const uv = band.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 12);
    band.position.y = 1.25;
    const collar = new T.Mesh(new T.TorusGeometry(HUB.radius * 0.93, 0.09, 6, 40), neon);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.65;
    const dome = new T.Mesh(
      new T.SphereGeometry(HUB.radius * 0.88, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      steel,
    );
    dome.position.y = 1.6;
    dome.scale.y = 0.55;
    for (const mesh of [drum, band, dome]) mesh.castShadow = mesh.receiveShadow = true;
    const halo = new T.SpriteMaterial({
      map: glowTexture(),
      color: '#ffb13c',
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const lamps = [0, 1].map((side) => {
      const lamp = new T.Mesh(
        new T.BoxGeometry(0.55, 0.4, 0.3),
        new T.MeshBasicMaterial({ color: '#ffd07a', toneMapped: false }),
      );
      lamp.position.set(side ? 0.75 : -0.75, 0.3, 0);
      const light = new T.Sprite(halo);
      light.position.copy(lamp.position);
      light.scale.setScalar(2.4);
      return [lamp, light];
    });
    this.beacon.add(...lamps.flat());
    this.beacon.position.y = 2.65;
    this.root.add(drum, band, collar, dome, this.beacon);
  }
  bumped(position: Point, time: number) {
    BUMPERS.forEach((bumper, i) => {
      if (Math.hypot(bumper.x - position.x, bumper.z - position.z) < 1) this.bumperHit[i] = time;
    });
  }
  update(drops: readonly PlateDrop[], tick: number, seconds: number, calm: boolean) {
    const byPlate = new Map(drops.map((drop) => [drop[0], drop]));
    this.plates.forEach(({ group, material, glow }, id) => {
      const pose = platePose(byPlate.get(id), tick);
      group.visible = pose.visible;
      group.position.y = pose.y;
      group.rotation.x = pose.tilt * (id % 2 ? 1 : 0.7);
      group.rotation.z = pose.tilt * ((id * 0.37) % 1) * 0.5;
      const blink = pose.warning
        ? calm
          ? 0.7
          : 0.35 + 0.65 * Math.max(0, Math.sin(tick * (0.35 + pose.warning * 0.5)))
        : 0;
      material.emissive.copy(glow).lerp(ALARM, pose.warning ? 0.6 + blink * 0.4 : 0);
      material.emissiveIntensity = pose.warning ? 1 + blink * 6 : 0.7;
    });
    for (const { mesh, phase } of this.padRings) {
      const a = (seconds * 0.9 + phase) % 1;
      mesh.position.y = 0.16 + (calm ? 0 : a * 1.5);
      mesh.scale.setScalar(1 - a * 0.35);
      (mesh.material as T.MeshBasicMaterial).opacity = (1 - a) * 0.95;
    }
    this.bumperCaps.forEach((cap, i) => {
      const hit = Math.max(0, 1 - (seconds - this.bumperHit[i]) * 3);
      cap.emissiveIntensity = 0.75 + Math.sin(seconds * 3 + i) * 0.2 + hit * 5;
    });
    if (!calm) this.beacon.rotation.y = seconds * 3.2;
  }
}
/** Shared by stands and pit walls: one ring of flat panels between two outlines. */
export function ringPanels(
  sides: number,
  inner: number,
  outer: number,
  innerY: number,
  outerY: number,
) {
  const parts: T.BufferGeometry[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((i - 0.5) / sides) * Math.PI * 2,
      b = ((i + 0.5) / sides) * Math.PI * 2,
      at = (radius: number, angle: number, y: number) => {
        const p = polar(radius, angle);
        return [p.x, y, p.z];
      };
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          ...at(inner, a, innerY),
          ...at(outer, a, outerY),
          ...at(outer, b, outerY),
          ...at(inner, a, innerY),
          ...at(outer, b, outerY),
          ...at(inner, b, innerY),
        ],
        3,
      ),
    );
    geometry.setAttribute(
      'uv',
      new T.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2),
    );
    geometry.computeVertexNormals();
    parts.push(geometry);
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
