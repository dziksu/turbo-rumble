import * as T from 'three';
import type { BreakableMaterial } from '../shared/breakables.ts';
import type { Stage, StageId } from './stage.ts';
import type { Vec } from '../shared/types.ts';

const CHUNKS = 320,
  PUFFS = 280,
  FLOATERS = 110,
  GRAVITY = 24;
const COLORS: Record<BreakableMaterial | 'water' | 'metal', readonly string[]> = {
  wood: ['#d39a55', '#8d5a30', '#e8c48a', '#6d4a2f'],
  plant: ['#6fa653', '#e3b448', '#8dbb4f', '#f4d274'],
  rock: ['#8f6a58', '#6d6470', '#b98364', '#57505c'],
  lava: ['#ff7a2c', '#3a2f33', '#ffc04d', '#5b3b36'],
  water: ['#7fd4ea', '#bdeef7', '#4db4d6', '#e8fbff'],
  metal: ['#3a4148', '#ff9b36', '#20262b', '#ffd27b'],
};
const SPARKS = ['#fff3c4', '#ffc34a', '#ff8a2c'] as const;
const DUST: Record<BreakableMaterial | 'water' | 'metal', string> = {
  wood: '#d9c19a',
  plant: '#cfc98c',
  rock: '#c6a68c',
  lava: '#6a5a58',
  water: '#d8f4fb',
  metal: '#55504e',
};
interface Chunk {
  position: T.Vector3;
  velocity: T.Vector3;
  axis: T.Vector3;
  angle: number;
  spin: number;
  size: T.Vector3;
  age: number;
  life: number;
}
interface Puff {
  velocity: T.Vector3;
  size: number;
  growth: number;
  opacity: number;
  age: number;
  life: number;
}
/** Soft camera-facing particles in one draw call; size in metres, one alpha per particle. */
function puffMaterial(texture: T.Texture) {
  return new T.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
      { uMap: { value: texture }, uHeight: { value: 720 } },
    ]),
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
      uniform float uHeight; varying float vAlpha; varying vec3 vColor;
      #include <fog_pars_vertex>
      void main(){vAlpha=aAlpha;vColor=aColor;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        gl_PointSize=aSize*uHeight*projectionMatrix[1][1]*.5/max(.1,-mvPosition.z);
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; varying float vAlpha; varying vec3 vColor;
      #include <fog_pars_fragment>
      void main(){
        float a=texture2D(uMap,gl_PointCoord).a*vAlpha;
        if(a<.004)discard;
        gl_FragColor=vec4(vColor,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
class PointCloud {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  readonly position: T.BufferAttribute;
  readonly size: T.BufferAttribute;
  readonly alpha: T.BufferAttribute;
  readonly color: T.BufferAttribute;
  constructor(count: number, texture: T.Texture, name: string) {
    const geometry = new T.BufferGeometry();
    const attribute = (key: string, items: number) => {
      const value = new T.BufferAttribute(new Float32Array(count * items), items);
      value.setUsage(T.DynamicDrawUsage);
      geometry.setAttribute(key, value);
      return value;
    };
    this.position = attribute('position', 3);
    this.size = attribute('aSize', 1);
    this.alpha = attribute('aAlpha', 1);
    this.color = attribute('aColor', 3);
    this.points = new T.Points(geometry, puffMaterial(texture));
    // merge() clones uniform values; both clouds must share the one owned texture.
    this.points.material.uniforms.uMap.value = texture;
    this.points.frustumCulled = false;
    this.points.name = name;
  }
  upload() {
    for (const attribute of [this.position, this.size, this.alpha, this.color])
      attribute.needsUpdate = true;
  }
}
function softDot() {
  const size = 64,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2,
        i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.max(0, 1 - d) ** 1.4 * 255);
    }
  const texture = new T.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
const FLOATER_STYLE: Record<
  StageId,
  { colors: readonly string[]; drift: [number, number, number]; size: number; alpha: number }
> = {
  desert: { colors: ['#f4d9a4', '#e5b878'], drift: [7, -0.25, 2.4], size: 0.34, alpha: 0.5 },
  forest: {
    colors: ['#e0a13c', '#b8c653', '#d86f36'],
    drift: [1.6, -1.5, 0.9],
    size: 0.42,
    alpha: 0.85,
  },
  volcano: {
    colors: ['#ffab4a', '#8b8684', '#ff7a33'],
    drift: [1.1, -1.1, -0.8],
    size: 0.32,
    alpha: 0.75,
  },
  arena: {
    colors: ['#ffb04a', '#ff7a2c', '#ffe09a'],
    drift: [0.7, 2.1, -0.5],
    size: 0.24,
    alpha: 0.8,
  },
};

/** Pooled splinters, dust and drifting air particles: three draw calls for the whole race. */
export class DebrisEffects {
  readonly chunks: T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly texture = softDot();
  private readonly dust: PointCloud;
  private readonly air: PointCloud;
  private readonly pool: (Chunk | undefined)[] = Array(CHUNKS);
  private readonly puffs: (Puff | undefined)[] = Array(PUFFS);
  private nextChunk = 0;
  private nextPuff = 0;
  private seed = 9127;
  private readonly matrix = new T.Matrix4();
  private readonly rotation = new T.Quaternion();
  private readonly scale = new T.Vector3();
  private readonly tint = new T.Color();

  constructor(
    private readonly scene: T.Scene,
    private stage: Stage,
  ) {
    this.chunks = new T.InstancedMesh(
      new T.BoxGeometry(1, 1, 1),
      new T.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
      CHUNKS,
    );
    this.chunks.name = 'debris-chunks';
    this.chunks.castShadow = true;
    this.chunks.frustumCulled = false;
    this.chunks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.dust = new PointCloud(PUFFS, this.texture, 'debris-dust');
    this.air = new PointCloud(FLOATERS, this.texture, 'map-air-particles');
    for (let i = 0; i < CHUNKS; i++) this.chunks.setColorAt(i, this.tint.set('#ffffff'));
    scene.add(this.chunks, this.dust.points, this.air.points);
    this.setStage(stage);
  }
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  setStage(stage: Stage) {
    this.stage = stage;
    this.clear();
    const style = FLOATER_STYLE[stage.id];
    for (let i = 0; i < FLOATERS; i++) {
      this.tint.set(style.colors[i % style.colors.length]).toArray(this.air.color.array, i * 3);
      this.air.size.setX(i, style.size * (0.6 + ((i * 0.37) % 1) * 0.9));
    }
  }
  setViewport(height: number) {
    this.dust.points.material.uniforms.uHeight.value = height;
    this.air.points.material.uniforms.uHeight.value = height;
  }
  private chunk(position: T.Vector3, velocity: T.Vector3, size: T.Vector3, color: string) {
    const i = this.nextChunk;
    this.nextChunk = (i + 1) % CHUNKS;
    this.pool[i] = {
      position,
      velocity,
      size,
      axis: new T.Vector3(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5)
        .addScalar(0.01)
        .normalize(),
      angle: this.random() * 6,
      spin: 5 + this.random() * 12,
      age: 0,
      life: 1.5 + this.random() * 1.3,
    };
    this.chunks.setColorAt(i, this.tint.set(color));
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
  }
  puff(
    position: Vec,
    velocity: T.Vector3,
    size: number,
    growth: number,
    opacity: number,
    life: number,
    color: string,
  ) {
    const i = this.nextPuff;
    this.nextPuff = (i + 1) % PUFFS;
    this.puffs[i] = { velocity, size, growth, opacity, age: 0, life };
    this.dust.position.setXYZ(i, position.x, position.y, position.z);
    this.tint.set(color).toArray(this.dust.color.array, i * 3);
  }
  /** Something breaks. Splinters inherit the speed of the car that hit it. */
  burst(
    position: Vec,
    material: BreakableMaterial | 'water' | 'metal',
    amount: number,
    power: number,
    velocity: Vec = { x: 0, y: 0, z: 0 },
  ) {
    const flat = material === 'wood' || material === 'metal';
    for (let i = 0; i < amount; i++) {
      const a = this.random() * Math.PI * 2,
        out = power * (0.3 + this.random() * 0.9),
        s = 0.18 + this.random() * 0.3;
      this.chunk(
        new T.Vector3(
          position.x + Math.cos(a) * 0.5,
          position.y + (this.random() - 0.3) * 0.8,
          position.z + Math.sin(a) * 0.5,
        ),
        new T.Vector3(
          Math.cos(a) * out + velocity.x * (0.5 + this.random() * 0.5),
          power * (0.5 + this.random() * 0.9) + 1.5,
          Math.sin(a) * out + velocity.z * (0.5 + this.random() * 0.5),
        ),
        flat
          ? new T.Vector3(s * 0.45, s * 0.35, s * (2 + this.random() * 1.6))
          : new T.Vector3(s, s * (0.7 + this.random() * 0.5), s),
        COLORS[material][Math.floor(this.random() * 4)],
      );
    }
    this.cloud(position, DUST[material], Math.ceil(amount / 3), power * 0.35, velocity);
  }
  /** Short glowing splinters from steel on steel. */
  sparks(position: Vec, amount: number, velocity: Vec = { x: 0, y: 4, z: 0 }) {
    for (let i = 0; i < amount; i++) {
      const a = this.random() * Math.PI * 2,
        out = 3 + this.random() * 7;
      this.chunk(
        new T.Vector3(position.x, position.y + 0.1, position.z),
        new T.Vector3(
          Math.cos(a) * out + velocity.x * this.random(),
          2 + this.random() * 5 + velocity.y * 0.5,
          Math.sin(a) * out + velocity.z * this.random(),
        ),
        new T.Vector3(0.09, 0.09, 0.45 + this.random() * 0.4),
        SPARKS[Math.floor(this.random() * SPARKS.length)],
      );
    }
  }
  /** A low ring of dust, for heavy landings and collapses. */
  cloud(position: Vec, color: string, amount: number, power: number, velocity?: Vec) {
    for (let i = 0; i < amount; i++) {
      const a = (i / amount) * Math.PI * 2 + this.random();
      this.puff(
        {
          x: position.x + Math.cos(a) * 0.6,
          y: position.y + 0.2,
          z: position.z + Math.sin(a) * 0.6,
        },
        new T.Vector3(
          Math.cos(a) * power * (0.7 + this.random() * 0.6) + (velocity?.x ?? 0) * 0.25,
          0.7 + this.random() * 1.3,
          Math.sin(a) * power * (0.7 + this.random() * 0.6) + (velocity?.z ?? 0) * 0.25,
        ),
        1 + this.random() * 0.8,
        2.4 + power * 0.25,
        0.5,
        0.7 + this.random() * 0.7,
        color,
      );
    }
  }
  /** Tyres throw up loose ground at speed. Paved Aloha Inferno and the steel arena stay clean. */
  tyreDust(position: T.Vector3, yaw: number, slot: number) {
    if (this.stage.id === 'volcano' || this.stage.id === 'arena') return;
    const side = slot % 2 ? 0.6 : -0.6;
    this.puff(
      {
        x: position.x - Math.sin(yaw) * 1.7 + Math.cos(yaw) * side,
        y: position.y - 0.4,
        z: position.z - Math.cos(yaw) * 1.7 - Math.sin(yaw) * side,
      },
      new T.Vector3((this.random() - 0.5) * 1.2, 0.7, (this.random() - 0.5) * 1.2),
      0.6,
      2.2,
      0.26,
      0.65,
      this.stage.id === 'desert' ? '#e8c48c' : '#c9b083',
    );
  }
  update(dt: number, seconds: number, focus: T.Vector3, showAir: boolean) {
    for (let i = 0; i < CHUNKS; i++) {
      const c = this.pool[i];
      if (!c) continue;
      c.age += dt;
      if (c.age >= c.life) {
        this.pool[i] = undefined;
        this.chunks.setMatrixAt(i, this.matrix.makeScale(0, 0, 0));
        continue;
      }
      c.velocity.y -= GRAVITY * dt;
      c.position.addScaledVector(c.velocity, dt);
      const floor = this.stage.surfaceHeight(c.position) + c.size.y / 2;
      if (c.position.y < floor && c.position.y > floor - 1.2) {
        c.position.y = floor;
        c.velocity.set(c.velocity.x * 0.6, Math.abs(c.velocity.y) * 0.36, c.velocity.z * 0.6);
        c.spin *= 0.6;
      }
      c.angle += c.spin * dt;
      this.scale.copy(c.size).multiplyScalar(Math.min(1, (c.life - c.age) * 3));
      this.rotation.setFromAxisAngle(c.axis, c.angle);
      this.chunks.setMatrixAt(i, this.matrix.compose(c.position, this.rotation, this.scale));
    }
    this.chunks.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PUFFS; i++) {
      const p = this.puffs[i];
      if (!p) continue;
      p.age += dt;
      const f = p.age / p.life;
      if (f >= 1) {
        this.puffs[i] = undefined;
        this.dust.alpha.setX(i, 0);
        this.dust.size.setX(i, 0);
        continue;
      }
      const drag = Math.exp(-dt * 1.8);
      p.velocity.multiplyScalar(drag);
      this.dust.position.setXYZ(
        i,
        this.dust.position.getX(i) + p.velocity.x * dt,
        this.dust.position.getY(i) + p.velocity.y * dt,
        this.dust.position.getZ(i) + p.velocity.z * dt,
      );
      this.dust.size.setX(i, p.size + p.growth * p.age);
      this.dust.alpha.setX(i, p.opacity * (1 - f) ** 1.5);
    }
    this.dust.upload();
    this.air.points.visible = showAir;
    if (!showAir) return;
    const style = FLOATER_STYLE[this.stage.id],
      box = 84;
    const wrap = (v: number) => ((v % box) + box) % box;
    for (let i = 0; i < FLOATERS; i++) {
      const sway = Math.sin(seconds * 1.3 + i * 2.1);
      const x = wrap(i * 37.7 + seconds * style.drift[0] + sway - focus.x) - box / 2,
        z = wrap(i * 61.3 + seconds * style.drift[2] + sway * 0.7 - focus.z) - box / 2,
        y = (((i * 5.93 + seconds * style.drift[1]) % 14) + 14) % 14;
      this.air.position.setXYZ(
        i,
        focus.x + x,
        this.stage.surfaceHeight(focus) + y + 0.3,
        focus.z + z,
      );
      const edge = Math.min(1, (box / 2 - Math.max(Math.abs(x), Math.abs(z))) / 10);
      this.air.alpha.setX(i, style.alpha * edge * Math.min(1, y * 0.8, (14 - y) * 0.5));
    }
    this.air.upload();
  }
  clear() {
    this.pool.fill(undefined);
    this.puffs.fill(undefined);
    for (let i = 0; i < CHUNKS; i++) this.chunks.setMatrixAt(i, this.matrix.makeScale(0, 0, 0));
    this.chunks.instanceMatrix.needsUpdate = true;
    (this.dust.alpha.array as Float32Array).fill(0);
    this.dust.upload();
  }
  destroy() {
    this.scene.remove(this.chunks, this.dust.points, this.air.points);
    this.chunks.dispose();
    this.chunks.geometry.dispose();
    this.chunks.material.dispose();
    for (const cloud of [this.dust, this.air]) {
      cloud.points.geometry.dispose();
      cloud.points.material.dispose();
    }
    this.texture.dispose();
  }
}
