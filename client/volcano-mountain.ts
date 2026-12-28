import * as T from 'three';
import { BIOME_GROUND_Y, VOLCANO_ISLAND_RADIUS } from '../shared/biome-layout.ts';
import {
  VOLCANO_FOOT,
  VOLCANO_HEIGHT,
  VOLCANO_RIM,
  leveeWidth,
  shoreHeight,
  volcanoProfile,
  type LavaChannel,
} from '../shared/lava-channels.ts';
import type { Track } from '../shared/track.ts';

export const LAKE_LEVEL = VOLCANO_HEIGHT - 14;
export const LAKE_RADIUS = 16;
interface StreamPoint {
  p: T.Vector3;
  n: T.Vector3;
  y: number;
  halfWidth: number;
  distance: number;
}
const wave = (a: number, seed: number) =>
  Math.sin(a + seed) * 0.6 + Math.sin(a * 2.3 + seed * 2) * 0.4;

/** Decorative mountain whose flank rivers continue exactly into the shared, physical channels. */
export class VolcanoMountain {
  readonly center: T.Vector3;
  /** Whole visible course of both rivers: crater lake, flank, channel and ocean. */
  readonly streams: StreamPoint[][];
  private readonly nearMountain: StreamPoint[][];
  readonly cinders: { x: number; z: number }[];

  constructor(track: Track) {
    this.center = track.OVERVIEW_CENTER.clone().setY(0);
    const channels = track.biome!.lava;
    this.streams = channels.map((channel, index) => this.flank(channel, index));
    this.nearMountain = this.streams.map((stream) =>
      stream.filter((s) => s.p.distanceTo(this.center) < VOLCANO_FOOT + 14),
    );
    const angles = channels.map((channel) => {
      const p = channel.sections[0].p;
      return Math.atan2(p.x - this.center.x, p.z - this.center.z);
    });
    // Side vents sit between the rivers, on the slopes the road passes closest to.
    this.cinders = [
      [angles[0] + 1.15, 66],
      [angles[0] - 1.25, 71],
      [angles[1] + 1.05, 69],
    ].map(([a, r]) => ({
      x: this.center.x + Math.sin(a) * r,
      z: this.center.z + Math.cos(a) * r,
    }));
  }
  private flank(channel: LavaChannel, index: number): StreamPoint[] {
    const first = channel.sections[0],
      dx = first.p.x - this.center.x,
      dz = first.p.z - this.center.z,
      reach = Math.hypot(dx, dz),
      angle = Math.atan2(dx, dz);
    const steps = 26,
      inner = LAKE_RADIUS - 5;
    const points = Array.from({ length: steps }, (_, i) => {
      const r = inner + ((reach - inner) * i) / steps;
      const window = Math.sin((i / steps) * Math.PI) ** 2;
      const a = angle + window * 0.2 * Math.sin(r * 0.13 + index * 2);
      return this.center.clone().add(new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
    });
    let distance = -points.reduce((sum, p, i) => sum + p.distanceTo(points[i + 1] ?? first.p), 0);
    const flank = points.map((p, i): StreamPoint => {
      const next = points[i + 1] ?? first.p,
        t = next.clone().sub(p).normalize(),
        r = p.distanceTo(this.center);
      const at = distance;
      distance += p.distanceTo(next);
      return {
        p,
        n: new T.Vector3(t.z, 0, -t.x),
        y: Math.min(LAKE_LEVEL, volcanoProfile(r) - 1),
        halfWidth: 3.6 + (first.halfWidth - 3.6) * Math.min(1, i / steps),
        distance: at,
      };
    });
    return [...flank, ...channel.sections];
  }
  /** Nearest molten surface around a point on the mountain. */
  private stream(x: number, z: number) {
    let best = Infinity,
      y = 0,
      width = 0;
    for (const stream of this.nearMountain)
      for (let i = 1; i < stream.length; i++) {
        const a = stream[i - 1],
          b = stream[i],
          dx = b.p.x - a.p.x,
          dz = b.p.z - a.p.z;
        const u = T.MathUtils.clamp(
          ((x - a.p.x) * dx + (z - a.p.z) * dz) / (dx * dx + dz * dz),
          0,
          1,
        );
        const w = a.halfWidth + (b.halfWidth - a.halfWidth) * u;
        const d = Math.hypot(x - a.p.x - dx * u, z - a.p.z - dz * u) - w;
        if (d < best) {
          best = d;
          y = a.y + (b.y - a.y) * u;
          width = w;
        }
      }
    return { distance: best, y, width };
  }
  height(x: number, z: number) {
    const dx = x - this.center.x,
      dz = z - this.center.z,
      a = Math.atan2(dx, dz);
    const foot = VOLCANO_FOOT + 4 * wave(a * 3, 1) + 2 * wave(a * 7, 4);
    const r = (Math.hypot(dx, dz) * VOLCANO_FOOT) / foot;
    const down = T.MathUtils.clamp((r - VOLCANO_RIM) / (VOLCANO_FOOT - VOLCANO_RIM), 0, 1);
    let y: number;
    if (r < VOLCANO_RIM) {
      const wall = T.MathUtils.smoothstep(r, LAKE_RADIUS - 1, VOLCANO_RIM);
      y = LAKE_LEVEL - 1.5 + (VOLCANO_HEIGHT - LAKE_LEVEL + 1.5) * wall;
      y += wall * (3.2 * wave(a * 3, 2) + 1.6 * wave(a * 9, 5));
    } else {
      // Erosion gullies deepen below the rim and fade out on the apron.
      const ridge = Math.abs(Math.sin(a * 8 + 1.4 * Math.sin(a * 3 + r * 0.03)));
      const body = Math.sin(Math.PI * Math.min(1, down * 1.08)) ** 0.8;
      y =
        volcanoProfile(r) +
        (3.2 * wave(a * 3, 2) + 1.6 * wave(a * 9, 5)) * (1 - down) ** 3 -
        body * (1 - ridge) ** 1.6 * 8 +
        body * 1.8 * wave(a * 13 + r * 0.2, 3);
      if (down >= 1) y = -0.45;
    }
    for (const cinder of this.cinders ?? []) {
      const d = Math.hypot(x - cinder.x, z - cinder.z);
      if (d < 14) y += 10 * (1 - d / 14) ** 1.2 - (d < 3.2 ? (3.2 - d) * 2.6 : 0);
    }
    const lava = this.stream(x, z);
    if (lava.distance < 11 && r > LAKE_RADIUS - 2) {
      const bank = lava.distance < 0 ? lava.y - 1.8 : lava.y + 0.3;
      y = T.MathUtils.lerp(bank, y, T.MathUtils.smoothstep(lava.distance, 0.8, 11));
    }
    return y;
  }
  geometry() {
    const radii = [14.5, 16.5, 18.5, 20, 21, 22.2, 24.5, 27.5];
    for (let r = 31; r < VOLCANO_FOOT + 9; r += 3.4) radii.push(r);
    const sectors = 160,
      position: number[] = [],
      color: number[] = [],
      index: number[] = [],
      c = new T.Color(),
      tint = new T.Color();
    for (const [ring, r] of radii.entries())
      for (let i = 0; i <= sectors; i++) {
        const a = (i / sectors) * Math.PI * 2,
          x = this.center.x + Math.sin(a) * r,
          z = this.center.z + Math.cos(a) * r,
          y = this.height(x, z);
        position.push(x, y, z);
        const grain =
          0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2.1) * Math.cos(z * 0.27 + y * 0.12);
        c.set('#37333a').lerp(tint.set('#5e4c47'), grain * 0.55);
        // Oxidised summit, dark basalt flanks, jungle climbing the apron.
        c.lerp(tint.set('#7d3f2b'), T.MathUtils.smoothstep(y, 38, 74) * (0.45 + grain * 0.3));
        const jungle = 1 - T.MathUtils.smoothstep(y, 0.5, 17);
        c.lerp(tint.set('#4a6d43'), Math.min(1, jungle * (1 + grain * 0.25)));
        if (r < 20.5) c.lerp(tint.set('#ff6a1e'), 0.72 - (r - 14) * 0.07);
        const lava = this.stream(x, z);
        c.lerp(
          tint.set('#2a2224'),
          (1 - T.MathUtils.smoothstep(lava.distance, 1, 10)) *
            0.85 *
            T.MathUtils.smoothstep(y, -0.2, 5),
        );
        c.lerp(tint.set('#e4501a'), (1 - T.MathUtils.smoothstep(lava.distance, 0, 3.4)) * 0.8);
        for (const cinder of this.cinders) {
          const d = Math.hypot(x - cinder.x, z - cinder.z);
          if (d < 12) c.lerp(tint.set(d < 3.4 ? '#ff7a26' : '#6d3427'), d < 3.4 ? 0.9 : 0.5);
        }
        color.push(c.r, c.g, c.b);
        if (ring && i) {
          const p = (ring - 1) * (sectors + 1) + i - 1,
            q = ring * (sectors + 1) + i - 1;
          index.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    return finish(position, color, index);
  }
  /** Crater lake outlets, both rivers and thin glowing streaks, as one flow-aligned surface. */
  flowGeometry() {
    const position: number[] = [],
      flow: number[] = [],
      index: number[] = [];
    const lanes = [-1, -0.62, 0, 0.62, 1];
    const ribbon = (points: StreamPoint[], heat: (i: number) => number, drape = false) => {
      const v = position.length / 3;
      for (const [i, s] of points.entries())
        for (const lane of lanes) {
          const p = s.p.clone().addScaledVector(s.n, s.halfWidth * lane);
          const y = drape ? this.height(p.x, p.z) + 0.3 : s.y + (1 - lane * lane) * 0.28;
          position.push(p.x, y, p.z);
          flow.push(s.distance, lane * s.halfWidth, Math.abs(lane), heat(i));
        }
      for (let i = 1; i < points.length; i++)
        for (let lane = 0; lane < lanes.length - 1; lane++) {
          const a = v + (i - 1) * lanes.length + lane,
            b = a + lanes.length;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
    };
    for (const stream of this.streams)
      ribbon(stream, (i) => {
        const steep = i ? (stream[i - 1].y - stream[i].y) / 3 : 0;
        return Math.min(0.82, 0.58 - (i / stream.length) * 0.28 + Math.min(0.32, steep * 0.45));
      });
    const taken = this.streams.map((s) => {
      const p = s[20].p;
      return Math.atan2(p.x - this.center.x, p.z - this.center.z);
    });
    for (let k = 0; k < 9; k++) {
      const angle = k * 0.698 + 0.2;
      if (taken.some((a) => Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) < 0.34))
        continue;
      const length = 12 + (k % 4) * 5,
        points: StreamPoint[] = [];
      for (let i = 0; i <= length; i++) {
        const r = 22.5 + i * 1.8,
          a = angle + 0.09 * Math.sin(r * 0.21 + k * 2);
        const p = this.center.clone().add(new T.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
        points.push({
          p,
          n: new T.Vector3(Math.cos(a), 0, -Math.sin(a)),
          y: 0,
          halfWidth: 1.25 * (1 - i / length) + 0.12,
          distance: i * 1.8 + k * 31,
        });
      }
      ribbon(points, (i) => 0.8 - (i / length) * 0.5, true);
    }
    // The lake turns slowly; it uses the same coordinates, so the outlets show no seam.
    const v = position.length / 3,
      rings = 5,
      sides = 40;
    for (let ring = 0; ring <= rings; ring++)
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2,
          r = (ring / rings) * (LAKE_RADIUS + 1.2);
        position.push(
          this.center.x + Math.sin(a) * r,
          LAKE_LEVEL - 0.12,
          this.center.z + Math.cos(a) * r,
        );
        flow.push(Math.sin(a) * r, Math.cos(a) * r, (ring / rings) ** 3, 1);
        if (ring) {
          const p = v + (ring - 1) * sides,
            q = p + sides,
            j = (i + 1) % sides;
          index.push(p + i, q + i, p + j, p + j, q + i, q + j);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 4));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  }
}
/** Cut walls, levees and scorched verges, following the exact physical channel. */
export function lavaBankGeometry(channels: readonly LavaChannel[]) {
  const position: number[] = [],
    color: number[] = [],
    index: number[] = [],
    c = new T.Color();
  for (const { sections } of channels)
    for (const side of [-1, 1]) {
      const v = position.length / 3;
      for (const [i, s] of sections.entries()) {
        const outer = leveeWidth(s, BIOME_GROUND_Y),
          ground = shoreHeight(s.p, VOLCANO_ISLAND_RADIUS, BIOME_GROUND_Y),
          rough = 0.12 * Math.sin(i * 2.7 + side),
          low = s.crest <= ground + 0.05;
        for (const [offset, height, tone] of [
          [0, -3.6, '#1d1719'],
          [0, s.y + 0.08, '#ff6a20'],
          [0.02, Math.min(s.crest, s.y + 0.5), '#8e3018'],
          [0.12, s.crest + (low ? 0.012 : rough), '#3a2f33'],
          [low ? 1.5 : outer * 0.45, low ? ground + 0.018 : s.crest * 0.62, '#2f2a2e'],
          [low ? 3.4 : outer, ground + 0.014, '#3f4a3c'],
        ] as const) {
          const p = s.p.clone().addScaledVector(s.n, side * (s.halfWidth + offset));
          position.push(p.x, height, p.z);
          c.set(tone).multiplyScalar(0.9 + 0.1 * Math.sin(i * 1.9 + offset * 3));
          color.push(c.r, c.g, c.b);
        }
        if (i)
          for (let lane = 0; lane < 5; lane++) {
            const a = v + (i - 1) * 6 + lane,
              b = a + 6;
            if (side > 0) index.push(a, b, a + 1, a + 1, b, b + 1);
            else index.push(a, a + 1, b, a + 1, b + 1, b);
          }
      }
    }
  return finish(position, color, index);
}
function finish(position: number[], color: number[], index: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function lavaMaterial() {
  return new T.ShaderMaterial({
    fog: true,
    toneMapped: false,
    side: T.DoubleSide,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `attribute vec4 aFlow; uniform float uTime; varying vec4 vFlow;
      #include <fog_pars_vertex>
      void main(){
        vFlow=aFlow;
        vec3 q=position;
        // Heavy, slow swells travel downstream; edges stay attached to the banks.
        q.y+=(1.-aFlow.z)*(.16*sin(aFlow.x*.55-uTime*1.5+aFlow.y*.4)+.09*sin(aFlow.x*1.3-uTime*2.4-aFlow.y));
        vec4 mvPosition=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; varying vec4 vFlow;
      #include <fog_pars_fragment>
      vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i).x,hash(i+vec2(1,0)).x,f.x),mix(hash(i+vec2(0,1)).x,hash(i+vec2(1,1)).x,f.x),f.y);}
      vec2 plates(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=hash(i+g);float d=length(g+o-f);
          if(d<a){b=a;a=d;}else if(d<b)b=d;}
        return vec2(a,b-a);}
      void main(){
        float heat=vFlow.w,edge=vFlow.z;
        vec2 p=vec2(vFlow.x-uTime*(1.7+heat*1.5),vFlow.y);
        vec2 warp=vec2(noise(p*.33),noise(p*.33+17.))*2.2;
        // Plates stretch along the current like cooling skin on a real flow.
        vec2 cell=plates(vec2(p.x*.24,p.y*.42)+warp*.5);
        float grain=noise(p*1.7+warp),broad=noise(p*.16+5.);
        float crack=1.-smoothstep(.03,.24,cell.y);
        float skin=smoothstep(.30,.62,broad*.55+(1.-heat)*.62+pow(edge,4.)*.45+grain*.18-.12);
        vec3 molten=mix(vec3(.80,.09,.008),vec3(1.,.50,.05),grain*.6+heat*.42);
        molten=mix(molten,vec3(1.,.83,.32),smoothstep(.66,1.3,heat+grain*.35-cell.x*.5));
        // Rounded plates catch light from one side, which gives the surface real bulk.
        float relief=.72+.5*smoothstep(0.,.7,cell.y)+.28*(noise(p*1.7+warp+vec2(.35,-.3))-grain);
        vec3 crust=mix(vec3(.055,.032,.034),vec3(.20,.085,.062),grain)*relief;
        vec3 color=mix(molten,crust,skin*(1.-crack));
        color+=vec3(1.,.28,.03)*crack*skin*.35;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
