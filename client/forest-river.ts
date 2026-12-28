import * as T from 'three';
import type { ForestRiver } from '../shared/forest-river.ts';
import { BIOME_GROUND_Y } from '../shared/biome-layout.ts';
import { riverLevel, riverMaterial } from './forest-horizon.ts';

const UP = new T.Vector3(0, 1, 0);
/** Three continuous ribbons plus one animated instance batch, without overlapping water tiles. */
export class ForestRiverScenery {
  readonly foam: T.InstancedMesh;
  readonly water = riverMaterial();
  private matrix = new T.Matrix4();
  private position = new T.Vector3();
  private rotation = new T.Quaternion();
  private scale = new T.Vector3();
  constructor(
    root: T.Group,
    private river: ForestRiver,
  ) {
    const waterPositions: number[] = [],
      waterFlow: number[] = [],
      waterIndices: number[] = [];
    const bankPositions: number[] = [],
      bankColors: number[] = [],
      bankIndices: number[] = [];
    const c = new T.Color();
    for (const [i, s] of river.sections.entries()) {
      const level = riverLevel(s.p),
        next = river.sections[Math.min(i + 1, river.sections.length - 1)],
        // White water on the fall itself and in the pool below it.
        white = Math.min(1, Math.max(0, level - riverLevel(next.p)) * 0.5 + pool(s.p));
      for (const side of [-1, -0.7, 0, 0.7, 1]) {
        const p = s.p.clone().addScaledVector(s.n, s.halfWidth * side);
        waterPositions.push(p.x, level, p.z);
        waterFlow.push(s.distance, side * s.halfWidth, Math.abs(side), white);
      }
      if (i)
        for (let lane = 0; lane < 4; lane++) {
          const a = (i - 1) * 5 + lane,
            b = i * 5 + lane;
          waterIndices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      for (const side of [-1, 1]) {
        const edge = s.p.clone().addScaledVector(s.n, side * s.halfWidth);
        for (const [height, offset, color] of [
          [-3.5, 0, '#394f4c'],
          [Math.max(BIOME_GROUND_Y, level + 0.35), 0, '#687b67'],
          [Math.max(BIOME_GROUND_Y + 0.015, level + 0.3), 0.65, '#4b6547'],
        ] as const) {
          const p = edge.clone().addScaledVector(s.n, side * offset);
          bankPositions.push(p.x, height, p.z);
          c.set(color);
          bankColors.push(c.r, c.g, c.b);
        }
      }
      if (i)
        for (let side = 0; side < 2; side++)
          for (let lane = 0; lane < 2; lane++) {
            const a = (i - 1) * 6 + side * 3 + lane,
              b = i * 6 + side * 3 + lane;
            if (side === 0) bankIndices.push(a, a + 1, b, a + 1, b + 1, b);
            else bankIndices.push(a, b, a + 1, a + 1, b, b + 1);
          }
    }
    const geometry = (p: number[], c: number[], idx: number[]) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const surface = new T.BufferGeometry();
    surface.setAttribute('position', new T.Float32BufferAttribute(waterPositions, 3));
    surface.setAttribute('aFlow', new T.Float32BufferAttribute(waterFlow, 4));
    surface.setIndex(waterIndices);
    surface.computeBoundingSphere();
    const water = new T.Mesh(surface, this.water);
    water.name = 'timber-continuous-river';
    root.add(water);
    const banks = new T.Mesh(
      geometry(bankPositions, bankColors, bankIndices),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, side: T.DoubleSide }),
    );
    banks.name = 'timber-meandering-banks';
    banks.receiveShadow = true;
    root.add(banks);
    this.foam = new T.InstancedMesh(
      new T.PlaneGeometry(1, 0.14),
      new T.MeshBasicMaterial({
        color: '#a6d9cd',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
      136,
    );
    this.foam.name = 'timber-river-current';
    this.foam.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.foam.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 520);
    root.add(this.foam);
    this.update(0, false);
  }
  update(seconds: number, reducedMotion: boolean) {
    const time = reducedMotion ? 0 : seconds;
    this.water.uniforms.uTime.value = time;
    for (let i = 0; i < this.foam.count; i++) {
      const u = ((i / this.foam.count) * this.river.length + time * 1.8) % this.river.length;
      let index = 1;
      while (index < this.river.sections.length - 1 && this.river.sections[index].distance < u)
        index++;
      const a = this.river.sections[index - 1],
        b = this.river.sections[index],
        f = (u - a.distance) / (b.distance - a.distance);
      this.position
        .copy(a.p)
        .lerp(b.p, f)
        .addScaledVector(a.n, Math.sin(i * 2.4) * (a.halfWidth * 0.7))
        .setY(riverLevel(this.position) + 0.12);
      // Plane's long local X axis follows the current, with its normal facing up.
      this.rotation.setFromAxisAngle(UP, Math.atan2(-a.t.z, a.t.x));
      this.rotation.multiply(FLOOR_ROTATION);
      this.scale.set(1.4 + (i % 4) * 0.7, 1, 1);
      this.foam.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.scale));
    }
    this.foam.instanceMatrix.needsUpdate = true;
  }
}
const pool = (p: T.Vector3) =>
  p.z < 0 ? Math.max(0, 1 - Math.abs(Math.hypot(p.x, p.z) - 256) / 13) * 0.8 : 0;
const FLOOR_ROTATION = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
