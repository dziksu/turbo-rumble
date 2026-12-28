import * as T from 'three';
import type { Track } from '../shared/track.ts';
import { BIOME_GROUND_Y } from '../shared/biome-layout.ts';
import { createVolcanoLayout, type IslandPose } from './volcano-layout.ts';
import { tropicalTree, tropicalPlant, basaltRock, beachFurniture } from './volcano-models.ts';
import { LAKE_LEVEL, VolcanoMountain, lavaBankGeometry, lavaMaterial } from './volcano-mountain.ts';
import { SceneryModel } from './scenery-geometry.ts';
import { VOLCANO_FOOT } from '../shared/lava-channels.ts';

const UP = new T.Vector3(0, 1, 0),
  CELL = 128;
const PLUME = 64,
  STEAM = 48,
  EMBERS = 240,
  SLABS = 34;
function smokeTexture() {
  const data = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4,
        d = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5),
        n = 0.86 + 0.14 * Math.sin(x * 1.7 + y * 2.3);
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.max(0, 1 - d) ** 1.7 * n * 255);
    }
  const tex = new T.DataTexture(data, 32, 32);
  tex.needsUpdate = true;
  return tex;
}
function colouredMesh(pos: number[], colors: number[], indices: number[], material: T.Material) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return new T.Mesh(g, material);
}

/** Instanced tropical island, one lava shader and two reused particle buffers. */
export class VolcanoScenery {
  readonly root = new T.Group();
  readonly layout: ReturnType<typeof createVolcanoLayout>;
  readonly lava = lavaMaterial();
  readonly mountain: VolcanoMountain;
  readonly smoke: T.Points;
  readonly steam: T.Points;
  readonly slabs: T.InstancedMesh;
  readonly embers: T.Points;
  readonly surf: T.Mesh[] = [];
  private readonly solid = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    flatShading: true,
  });
  private readonly leaves = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    flatShading: true,
    side: T.DoubleSide,
    shadowSide: T.FrontSide,
  });
  private readonly matrix = new T.Matrix4();
  private readonly rotation = new T.Quaternion();
  private readonly scale = new T.Vector3();
  private readonly position = new T.Vector3();
  private readonly smokePositions = new Float32Array(PLUME * 3);
  private readonly smokeColors = new Float32Array(PLUME * 4);
  private readonly steamPositions = new Float32Array(STEAM * 3);
  private readonly steamColors = new Float32Array(STEAM * 4);
  private readonly emberPositions = new Float32Array(EMBERS * 3);
  private readonly emberColors = new Float32Array(EMBERS * 4);
  private readonly center: T.Vector3;

  private instances(
    geometry: T.BufferGeometry,
    poses: IslandPose[],
    name: string,
    cast = true,
    leaves = false,
  ) {
    if (!poses.length) {
      geometry.dispose();
      return;
    }
    const cells = new Map<string, IslandPose[]>();
    for (const p of poses) {
      const key = `${Math.floor(p.position.x / CELL)}/${Math.floor(p.position.z / CELL)}`;
      const cell = cells.get(key) ?? [];
      cell.push(p);
      cells.set(key, cell);
    }
    for (const cell of cells.values()) {
      const mesh = new T.InstancedMesh(geometry, leaves ? this.leaves : this.solid, cell.length);
      for (const [i, p] of cell.entries()) {
        this.scale.setScalar(p.scale);
        this.rotation.setFromAxisAngle(UP, p.yaw);
        mesh.setMatrixAt(i, this.matrix.compose(p.position, this.rotation, this.scale));
        mesh.setColorAt(i, new T.Color().setScalar(0.88 + (p.variant % 4) * 0.07));
      }
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
    }
  }
  constructor(parent: T.Group, track: Track) {
    this.layout = createVolcanoLayout(track);
    this.center = track.OVERVIEW_CENTER.clone();
    this.mountain = new VolcanoMountain(track);
    this.root.name = 'aloha-tropical-island';
    parent.add(this.root);
    // Jungle climbs the lower slopes, so the mountain grows out of the island.
    const jungle: IslandPose[] = [];
    for (let i = 0; i < 260 && jungle.length < 90; i++) {
      const a = i * 2.399,
        r = 72 + ((i * 7.31) % 27),
        position = this.center.clone().add(new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
      if (this.onFlank(position)) continue;
      if (this.mountain.cinders.some((c) => Math.hypot(c.x - position.x, c.z - position.z) < 12))
        continue;
      position.y = this.mountain.height(position.x, position.z) - 0.3;
      if (position.y > 13) continue;
      jungle.push({ position, yaw: a * 5, scale: 0.75 + (i % 4) * 0.14, variant: i % 3 });
    }
    for (let kind = 0; kind < 3; kind++)
      this.instances(
        tropicalTree(kind),
        [...this.layout.trees, ...jungle].filter((p) => p.variant === kind),
        'aloha-tree-' + kind,
        true,
        true,
      );
    const crags: IslandPose[] = [];
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399,
        r = 30 + ((i * 17.3) % (VOLCANO_FOOT - 34)),
        scale = 1 + (i % 5) * 0.32;
      const position = this.center.clone().add(new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
      if (this.layout.inLava(position, scale) || this.onFlank(position)) continue;
      position.y = this.mountain.height(position.x, position.z) - scale * 0.5;
      crags.push({ position, yaw: i * 1.7, scale, variant: i % 3 });
    }
    this.instances(
      basaltRock(),
      [...this.layout.rocks.filter((p) => p.variant === 0), ...crags],
      'aloha-basalt-0',
    );
    this.instances(
      basaltRock(true),
      this.layout.rocks.filter((p) => p.variant === 1),
      'aloha-basalt-1',
    );
    this.instances(basaltRock(), this.layout.reef, 'aloha-offshore-rocks', false);
    this.instances(
      tropicalPlant(),
      this.layout.plants.filter((p) => p.variant !== 0),
      'aloha-banana-plants',
      false,
      true,
    );
    this.instances(
      tropicalPlant(true),
      this.layout.plants.filter((p) => p.variant === 0),
      'aloha-hibiscus',
      false,
      true,
    );
    this.instances(beachFurniture(), this.layout.furniture, 'aloha-beach-furniture');
    const add = (geometry: T.BufferGeometry, material: T.Material, name: string) => {
      const mesh = new T.Mesh(geometry, material);
      mesh.name = name;
      this.root.add(mesh);
      return mesh;
    };
    const mountain = add(this.mountain.geometry(), this.solid, 'aloha-volcano');
    mountain.castShadow = mountain.receiveShadow = true;
    const banks = add(lavaBankGeometry(track.biome!.lava), this.leaves, 'aloha-lava-banks');
    banks.receiveShadow = true;
    add(this.mountain.flowGeometry(), this.lava, 'aloha-lava-flows');
    // Solid slabs ride the current from the crater to the sea.
    const slab = new SceneryModel();
    slab.rock(1, 0.22, 0.72, 0, 0.06, 0, '#33292c');
    slab.rock(0.6, 0.18, 0.5, 0.35, 0.2, 0.1, '#54423f');
    slab.rock(1.08, 0.1, 0.8, 0, -0.02, 0, '#ff6d20');
    this.slabs = new T.InstancedMesh(slab.finish(), this.solid, SLABS);
    this.slabs.name = 'aloha-lava-slabs';
    this.slabs.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.slabs.boundingSphere = new T.Sphere(this.center.clone().setY(20), 280);
    this.root.add(this.slabs);
    this.coast(track);
    const particles = (
      positions: Float32Array,
      colors: Float32Array,
      material: T.PointsMaterial,
      name: string,
    ) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage));
      g.setAttribute('color', new T.BufferAttribute(colors, 4).setUsage(T.DynamicDrawUsage));
      g.boundingSphere = new T.Sphere(this.center.clone().setY(60), 340);
      const points = new T.Points(g, material);
      points.name = name;
      this.root.add(points);
      return points;
    };
    const map = smokeTexture();
    const puffs = (size: number) =>
      new T.PointsMaterial({
        map,
        size,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      });
    this.smoke = particles(
      this.smokePositions,
      this.smokeColors,
      puffs(38),
      'aloha-volcanic-plume',
    );
    this.steam = particles(this.steamPositions, this.steamColors, puffs(9), 'aloha-lava-steam');
    const spark = puffs(1.5);
    spark.toneMapped = false;
    this.embers = particles(this.emberPositions, this.emberColors, spark, 'aloha-lava-embers');
    this.update(0, false);
  }
  private onFlank(p: T.Vector3) {
    return this.mountain.streams.some((stream) =>
      stream.some((s) => Math.hypot(s.p.x - p.x, s.p.z - p.z) < s.halfWidth + 5),
    );
  }
  private coast(track: Track) {
    const pos: number[] = [],
      col: number[] = [],
      idx: number[] = [],
      c = new T.Color();
    const rings = [240, 247, 267, 300, 1200],
      colors = ['#36b9b5', '#269ea9', '#167c94', '#125c79', '#125c79'];
    for (let ring = 0; ring < rings.length; ring++)
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2,
          r = rings[ring];
        pos.push(Math.sin(a) * r, -1.8, Math.cos(a) * r);
        c.set(colors[ring]);
        col.push(c.r, c.g, c.b);
        if (ring && i) {
          const a = (ring - 1) * 97 + i - 1,
            b = ring * 97 + i - 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    const ocean = colouredMesh(pos, col, idx, new T.MeshBasicMaterial({ vertexColors: true }));
    ocean.name = 'aloha-turquoise-ocean';
    this.root.add(ocean);
    const beachPos: number[] = [],
      beachCol: number[] = [],
      beachIdx: number[] = [];
    const wet = new T.Color('#75b3a0');
    for (const shore of track.biome!.shores)
      for (let i = 1; i < shore.length; i++) {
        const v = beachPos.length / 3;
        for (const p of [shore[i - 1], shore[i]])
          for (const u of [0, 1]) {
            const r = 1 + (u * 6) / Math.hypot(p.x, p.z);
            beachPos.push(p.x * r, u ? -1.74 : BIOME_GROUND_Y, p.z * r);
            c.set('#dbc48b').lerp(wet, u);
            beachCol.push(c.r, c.g, c.b);
          }
        beachIdx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    const beach = colouredMesh(
      beachPos,
      beachCol,
      beachIdx,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    );
    beach.name = 'aloha-sandy-shore';
    beach.receiveShadow = true;
    this.root.add(beach);
    for (let i = 0; i < 3; i++) {
      const surf = new T.Mesh(
        new T.RingGeometry(246 + i * 3, 246.4 + i * 3, 96),
        new T.MeshBasicMaterial({
          color: '#c0e3d0',
          transparent: true,
          opacity: 0.3 - i * 0.05,
          depthWrite: false,
        }),
      );
      surf.rotation.x = -Math.PI / 2;
      surf.position.y = -1.68 + i * 0.015;
      surf.name = 'aloha-shore-break';
      this.root.add(surf);
      this.surf.push(surf);
    }
  }
  update(seconds: number, reducedMotion: boolean) {
    const t = reducedMotion ? 0 : seconds;
    this.lava.uniforms.uTime.value = t;
    // Every few seconds the crater throws up a taller fountain.
    const eruption = Math.max(0, Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1)) ** 2;
    for (let i = 0; i < PLUME; i++) {
      const f = (t * 0.045 + i * 0.271) % 1,
        a = i * 2.399 + f * 1.6,
        spread = 4 + f * 26;
      this.smokePositions[i * 3] = this.center.x + Math.sin(a) * spread + f * f * 46;
      this.smokePositions[i * 3 + 1] = LAKE_LEVEL + 6 + f * 78;
      this.smokePositions[i * 3 + 2] = this.center.z + Math.cos(a) * spread + f * f * 18;
      const warm = Math.max(0, 1 - f * 5),
        grey = 0.13 + f * 0.3 + (i % 3) * 0.03;
      this.smokeColors.set(
        [
          grey + warm * 0.65,
          grey + warm * 0.18,
          grey * 0.98,
          Math.min(1, f * 9) * (1 - f) ** 1.1 * 0.9,
        ],
        i * 4,
      );
    }
    for (let i = 0; i < STEAM; i++) {
      const f = (t * 0.21 + i * 0.271) % 1,
        vent = this.layout.vents[i % this.layout.vents.length],
        a = i * 2.399;
      this.steamPositions[i * 3] = vent.x + Math.sin(a) * (2 + f * 4) + f * 2;
      this.steamPositions[i * 3 + 1] = vent.y + 0.6 + f * 9;
      this.steamPositions[i * 3 + 2] = vent.z + Math.cos(a) * (2 + f * 4);
      this.steamColors.set([0.86, 0.83, 0.8, Math.min(1, f * 6) * (1 - f) * 0.42], i * 4);
    }
    for (let i = 0; i < EMBERS; i++) {
      const a = i * 2.399;
      if (i % 5 === 0) {
        // Sparks along the rivers, not only above the summit.
        const f = (t * 0.33 + i * 0.137) % 1,
          stream = this.mountain.streams[(i / 5) % this.mountain.streams.length],
          at = stream[(i * 7) % stream.length];
        this.emberPositions.set(
          [
            at.p.x + Math.sin(a) * at.halfWidth * 0.7 + f,
            at.y + 0.3 + f * 4.5,
            at.p.z + Math.cos(a) * at.halfWidth * 0.7,
          ],
          i * 3,
        );
        this.emberColors.set([1, 0.45, 0.08, (1 - f) * 0.9], i * 4);
        continue;
      }
      const f = (t * 0.34 + i * 0.137) % 1,
        power = 0.55 + ((i * 0.618) % 1) * 0.6 + eruption * 0.75,
        reach = 2 + f * 17 * power * (0.35 + ((i * 0.37) % 1));
      this.emberPositions.set(
        [
          this.center.x + Math.sin(a) * reach,
          LAKE_LEVEL + 1 + 4 * f * (1 - f) * 34 * power - f * 5,
          this.center.z + Math.cos(a) * reach,
        ],
        i * 3,
      );
      this.emberColors.set([1, 0.66 - f * 0.5, 0.16 - f * 0.14, Math.min(1, (1 - f) * 2.4)], i * 4);
    }
    for (let i = 0; i < SLABS; i++) {
      const stream = this.mountain.streams[i % this.mountain.streams.length],
        length = stream.length - 14;
      const f = 12 + ((((t * 0.75 + i * 7.31) % length) + length) % length),
        k = Math.floor(f),
        a = stream[k],
        b = stream[k + 1],
        u = f - k,
        lane = Math.sin(i * 2.4) * 0.62;
      const size = (0.7 + (i % 4) * 0.28) * Math.min(1, (f - 12) / 3, (length + 12 - f) / 5);
      this.position
        .copy(a.p)
        .lerp(b.p, u)
        .addScaledVector(a.n, lane * a.halfWidth)
        .setY(a.y + (b.y - a.y) * u + 0.2 + Math.sin(t * 1.4 + i) * 0.07);
      this.rotation.setFromAxisAngle(UP, i * 1.3 + Math.sin(t * 0.2 + i) * 0.5);
      this.scale.setScalar(Math.max(0.001, size));
      this.slabs.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.scale));
    }
    this.slabs.instanceMatrix.needsUpdate = true;
    for (const points of [this.smoke, this.steam, this.embers])
      for (const key of ['position', 'color']) points.geometry.getAttribute(key).needsUpdate = true;
    for (const [i, s] of this.surf.entries())
      s.scale.setScalar(1 + Math.sin(t * 0.35 + i * 1.9) * 0.002);
  }
}
