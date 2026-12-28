import * as T from 'three';
import type { ForestRiver } from '../shared/forest-river.ts';
import { BIOME_GROUND_Y } from '../shared/biome-layout.ts';

export const WATER_Y = -1.6;
const HILLS = 254,
  CLIFF = 263,
  FALL_HEIGHT = 17;
const smooth = T.MathUtils.smoothstep;

/** The river starts on a mountain shelf, so it visibly comes from somewhere. */
export function riverLevel(p: { x: number; z: number }) {
  return p.z < 0 ? WATER_Y + FALL_HEIGHT * smooth(Math.hypot(p.x, p.z), CLIFF, CLIFF + 7) : WATER_Y;
}

/** Decorative mountains beyond every place a car can reach. They hide the edge of the map. */
export class ForestHorizon {
  constructor(private readonly river: ForestRiver) {}

  height(x: number, z: number) {
    const r = Math.hypot(x, z),
      a = Math.atan2(x, z);
    const rise = smooth(r, HILLS, HILLS + 74);
    const peaks =
      34 +
      15 * Math.sin(a * 5 + 1) +
      11 * Math.sin(a * 11 + 2.4) +
      7 * Math.sin(a * 23 + r * 0.05) +
      5 * Math.sin(x * 0.11) * Math.cos(z * 0.13);
    let y = BIOME_GROUND_Y - 0.3 + rise * Math.max(12, peaks) * (1 + smooth(r, 320, 400) * 0.45);
    let best = Infinity,
      level = WATER_Y;
    for (const s of this.river.sections) {
      if (Math.hypot(s.p.x, s.p.z) < HILLS - 14) continue;
      const d = Math.hypot(s.p.x - x, s.p.z - z) - s.halfWidth;
      if (d < best) {
        best = d;
        level = riverLevel(s.p);
      }
    }
    if (best < 34) {
      const bed = best < 1 ? level - 1.2 : Math.max(BIOME_GROUND_Y - 0.3, level + 0.9);
      y = T.MathUtils.lerp(bed, y, smooth(best, 2, 34));
    }
    return y;
  }
  geometry() {
    const radii = [HILLS, 259, 263, 266.5, 270, 276, 284, 294, 306, 320, 338, 360, 388, 420];
    const sectors = 144,
      position: number[] = [],
      color: number[] = [],
      index: number[] = [],
      c = new T.Color(),
      tint = new T.Color();
    for (const [ring, r] of radii.entries())
      for (let i = 0; i <= sectors; i++) {
        const a = (i / sectors) * Math.PI * 2,
          x = Math.sin(a) * r,
          z = Math.cos(a) * r,
          y = this.height(x, z),
          grain = 0.5 + 0.5 * Math.sin(i * 12.9 + ring * 78.2);
        position.push(x, y, z);
        c.set('#46653f').lerp(tint.set('#5f7a49'), grain * 0.6);
        c.lerp(tint.set('#6d756c'), smooth(y + grain * 6, 24, 42));
        c.lerp(tint.set('#e9eee9'), smooth(y + grain * 5, 52, 60));
        color.push(c.r, c.g, c.b);
        if (ring && i) {
          const p = (ring - 1) * (sectors + 1) + i - 1,
            q = ring * (sectors + 1) + i - 1;
          index.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }
}

/** Flow-aligned water: streaks run downstream, foam hugs the banks and boils under the fall. */
export function riverMaterial() {
  return new T.ShaderMaterial({
    fog: true,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `attribute vec4 aFlow; uniform float uTime; varying vec4 vFlow;
      #include <fog_pars_vertex>
      void main(){
        vFlow=aFlow;
        vec3 q=position;
        q.y+=(1.-aFlow.z)*(.07*sin(aFlow.x*.8-uTime*2.6+aFlow.y*.5)+.05*sin(aFlow.x*1.9-uTime*3.7-aFlow.y));
        vec4 mvPosition=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; varying vec4 vFlow;
      #include <fog_pars_fragment>
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        float edge=vFlow.z,white=vFlow.w;
        vec2 p=vec2(vFlow.x-uTime*(2.6+white*7.),vFlow.y);
        float ripple=noise(vec2(p.x*.55,p.y*1.5)+noise(p*.4)*1.6);
        float streak=smoothstep(.70,.86,noise(vec2(p.x*.24,p.y*1.9)+3.));
        float rim=smoothstep(.80,1.,edge+(noise(p*1.4)-.5)*.34);
        vec3 deep=vec3(.030,.170,.235),shallow=vec3(.120,.430,.430);
        vec3 color=mix(deep,shallow,edge*edge*.8+ripple*.28);
        color+=vec3(.25,.36,.34)*smoothstep(.74,.95,ripple)*.5;
        float foam=max(max(streak*.38,rim*.7),white*smoothstep(.25,.7,noise(vec2(p.x*.5,p.y*2.2))+white*.25));
        color=mix(color,vec3(.80,.92,.90),clamp(foam,0.,.95));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
