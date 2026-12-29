import * as T from 'three';
import { ARENA_RADIUS, ARENA_SIDES, SLAG_Y, polar } from '../shared/arena-layout.ts';
import { ringPanels } from './arena-floor.ts';
import { glowTexture } from './arena-textures.ts';

const PIT = ARENA_RADIUS + 12,
  FRONT_Y = 3.5,
  ROWS = 9,
  ROW_DEPTH = 2.7,
  ROW_RISE = 1.75,
  JETS = 12;
const CROWD_COLORS = ['#ffc34a', '#ff6b4a', '#46d9ff', '#f4f1e6', '#9a7bff', '#5fd38a', '#ff4fa0'];

/** Molten slag: two layers of drifting noise, bright where the crust cracks. */
function slagMaterial() {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 0 } },
    vertexShader: `varying vec2 vAt;
      void main(){vAt=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime; uniform float uHeat; varying vec2 vAt;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+7.1;a*=.5;}return v;}
      void main(){
        vec2 p=vAt*.12;
        float warp=fbm(p*.7+vec2(uTime*.05,-uTime*.035));
        float n=fbm(p*1.5+warp*2.4+vec2(-uTime*.04,uTime*.06));
        float vein=1.-smoothstep(0.,.17,abs(n-.47));
        float pool=smoothstep(.56,.84,n);
        vec3 color=mix(vec3(.05,.008,.008),vec3(.36,.035,.008),smoothstep(.25,.62,n));
        color=mix(color,vec3(.85,.2,.015),vein*.8);
        color=mix(color,vec3(.95,.33,.03),pool*.7);
        color+=vec3(1.,.8,.35)*pow(vein,6.)*.22;
        float rim=smoothstep(26.,46.,length(vAt));
        color*=1.05-rim*.4+uHeat*.6;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** A gas flame: soft at the silhouette, at the nozzle and at the tip. */
function flameMaterial(seed: number) {
  return new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uSeed: { value: seed * 1.7 } },
    vertexShader: `varying float vUp; varying float vFace; varying vec2 vSide;
      void main(){
        vUp=position.y/14.; vSide=position.xz;
        vec4 at=modelViewMatrix*vec4(position,1.);
        vFace=abs(dot(normalize(normalMatrix*normal),normalize(-at.xyz)));
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader: `uniform float uTime; uniform float uPower; uniform float uSeed;
      varying float vUp; varying float vFace; varying vec2 vSide;
      void main(){
        // Here and not per vertex: the tip has no direction, and that would spoil the whole cone.
        float turn=atan(vSide.x,vSide.y+1e-4);
        float lick=.72+.28*sin(turn*3.+vUp*13.-uTime*24.+uSeed)*sin(turn*5.-vUp*8.-uTime*17.);
        float body=smoothstep(0.,.16,vUp)*pow(1.-vUp,1.3)*smoothstep(.12,.95,vFace)*lick;
        vec3 color=mix(vec3(1.,.2,.02),vec3(1.,.72,.26),body*1.2);
        gl_FragColor=vec4(color*body*uPower*1.25,1.);
      }`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
}
/** Everything around the floor: slag, pit wall, stands with a crowd, floodlights and flame jets. */
export class ArenaStadium {
  readonly root = new T.Group();
  private readonly slag = slagMaterial();
  private readonly crowdTime = { value: 0 };
  private readonly crowdCheer = { value: 0 };
  private readonly beams: { pivot: T.Group; phase: number; side: number }[] = [];
  private readonly jets: T.Mesh<T.ConeGeometry, T.ShaderMaterial>[] = [];
  private readonly neon: T.MeshBasicMaterial[] = [];
  private readonly glow = glowTexture();
  private readonly screen: { canvas: HTMLCanvasElement; texture: T.CanvasTexture };
  private cheerUntil = 0;
  private flameUntil = 0;
  private shown = '';

  constructor(parent: T.Group) {
    this.root.name = 'arena-stadium';
    parent.add(this.root);
    const slag = new T.Mesh(new T.CircleGeometry(PIT + 1, 48).rotateX(-Math.PI / 2), this.slag);
    slag.position.y = SLAG_Y;
    this.root.add(slag);
    this.buildPit();
    this.buildStands();
    this.buildCrowd();
    this.buildLights();
    this.screen = this.buildScreen();
    this.show('TURBO RUMBLE', '#ffc34a');
  }
  private buildPit() {
    const wall = ringPanels(ARENA_SIDES * 2, PIT, PIT + 0.6, SLAG_Y - 0.5, FRONT_Y),
      colors: number[] = [],
      position = wall.getAttribute('position'),
      low = new T.Color('#6a1c09'),
      high = new T.Color('#16222f');
    for (let i = 0; i < position.count; i++) {
      const color = position.getY(i) < 0 ? low : high;
      colors.push(color.r, color.g, color.b);
    }
    wall.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    this.root.add(
      new T.Mesh(
        wall,
        new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false }),
      ),
    );
    this.strip(PIT + 0.4, FRONT_Y + 0.25, '#ffb13c', 0.55);
  }
  private strip(radius: number, y: number, color: string, height: number) {
    const material = new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false });
    const mesh = new T.Mesh(
      ringPanels(ARENA_SIDES * 2, radius, radius + 0.05, y - height / 2, y + height / 2),
      material,
    );
    this.root.add(mesh);
    this.neon.push(material);
  }
  private buildStands() {
    const concrete = new T.MeshStandardMaterial({
        color: '#26364a',
        roughness: 0.95,
        side: T.DoubleSide,
      }),
      riser = new T.MeshStandardMaterial({
        color: '#192636',
        roughness: 0.95,
        side: T.DoubleSide,
      });
    const sides = ARENA_SIDES * 2;
    for (let row = 0; row < ROWS; row++) {
      const radius = PIT + 1.2 + row * ROW_DEPTH,
        y = FRONT_Y - 0.4 + row * ROW_RISE;
      this.root.add(
        new T.Mesh(ringPanels(sides, radius, radius + ROW_DEPTH, y, y), concrete),
        new T.Mesh(ringPanels(sides, radius, radius + 0.02, y - ROW_RISE, y), riser),
      );
    }
    const top = PIT + 1.2 + ROWS * ROW_DEPTH,
      topY = FRONT_Y + ROWS * ROW_RISE;
    this.root.add(new T.Mesh(ringPanels(sides, top, top + 1, topY - 4, topY + 6), riser));
    this.root.add(new T.Mesh(ringPanels(sides, top - 6, top + 1.2, topY + 7.4, topY + 6), riser));
    this.strip(top - 6, topY + 7.2, '#46d9ff', 0.6);
    this.strip(top - 0.2, topY + 1.2, '#ff4fa0', 0.45);
    this.strip(PIT + 1.2 + 4 * ROW_DEPTH - 0.05, FRONT_Y - 0.6 + 4 * ROW_RISE, '#ffc34a', 0.28);
  }
  private buildCrowd() {
    const seats: { position: T.Vector3; yaw: number }[] = [];
    let seed = 90210;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sides = ARENA_SIDES * 2,
      half = Math.PI / sides;
    for (let row = 0; row < ROWS; row++) {
      const radius = PIT + 1.2 + (row + 0.55) * ROW_DEPTH,
        count = Math.floor((radius * Math.PI * 2) / 1.55);
      for (let i = 0; i < count; i++) {
        if (random() < 0.13) continue;
        const angle = ((i + random() * 0.3) / count) * Math.PI * 2,
          sector = Math.round(angle / (half * 2)) * half * 2;
        // Aisles between the blocks of seats.
        if (Math.abs(Math.abs(angle - sector) - half) < 0.9 / radius) continue;
        const p = polar((radius * Math.cos(half)) / Math.cos(angle - sector), angle);
        seats.push({
          position: new T.Vector3(p.x, FRONT_Y - 0.4 + row * ROW_RISE, p.z),
          yaw: angle + Math.PI,
        });
      }
    }
    const bounce = (material: T.MeshLambertMaterial) => {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uCrowd = this.crowdTime;
        shader.uniforms.uCheer = this.crowdCheer;
        shader.vertexShader =
          'uniform float uCrowd; uniform float uCheer;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float seat=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);
            float mexican=pow(max(0.,sin(atan(instanceMatrix[3].x,instanceMatrix[3].z)-uCrowd*1.1)),14.);
            transformed.y+=abs(sin(uCrowd*(3.+seat*3.)+seat*40.))*(.1+uCheer*.75)+mexican*.8;`,
          );
      };
      return material;
    };
    const body = new T.InstancedMesh(
        new T.BoxGeometry(0.72, 0.95, 0.5).translate(0, 0.5, 0),
        bounce(new T.MeshLambertMaterial()),
        seats.length,
      ),
      head = new T.InstancedMesh(
        new T.BoxGeometry(0.42, 0.42, 0.42).translate(0, 1.22, 0),
        bounce(new T.MeshLambertMaterial()),
        seats.length,
      );
    const matrix = new T.Matrix4(),
      turn = new T.Quaternion(),
      up = new T.Vector3(0, 1, 0),
      size = new T.Vector3(),
      color = new T.Color(),
      skin = ['#f0c6a0', '#c98f63', '#8a5a3a', '#e3ad80'];
    seats.forEach(({ position, yaw }, i) => {
      matrix.compose(
        position,
        turn.setFromAxisAngle(up, yaw + (random() - 0.5) * 0.5),
        size.setScalar(0.9 + random() * 0.35),
      );
      body.setMatrixAt(i, matrix);
      head.setMatrixAt(i, matrix);
      body.setColorAt(i, color.set(CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)]));
      head.setColorAt(i, color.set(skin[Math.floor(random() * skin.length)]));
    });
    body.name = 'arena-crowd';
    this.root.add(body, head);
  }
  private buildLights() {
    const metal = new T.MeshStandardMaterial({ color: '#2b3a4b', roughness: 0.7 }),
      flare = new T.SpriteMaterial({
        map: this.glow,
        color: '#dfeaff',
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        fog: false,
      });
    const cone = new T.ConeGeometry(9, 62, 28, 1, true).translate(0, -31, 0),
      shade: number[] = [],
      position = cone.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const strength = position.getY(i) > -1 ? 1 : 0;
      shade.push(strength, strength, strength);
    }
    cone.setAttribute('color', new T.Float32BufferAttribute(shade, 3));
    const tints = ['#ffd28a', '#7fd8ff', '#ff8fc4', '#ffd28a', '#7fd8ff', '#ff8fc4'];
    for (let i = 0; i < 6; i++) {
      const angle = ((i + 0.5) / 6) * Math.PI * 2,
        at = polar(PIT + 27, angle);
      const mast = new T.Mesh(new T.CylinderGeometry(0.5, 0.9, 20, 8), metal);
      mast.position.set(at.x, FRONT_Y + 24, at.z);
      const head = new T.Group();
      head.position.set(at.x, FRONT_Y + 35, at.z);
      const frame = new T.Mesh(new T.BoxGeometry(8, 3.4, 0.8), metal);
      head.add(frame);
      for (let lamp = 0; lamp < 8; lamp++) {
        const light = new T.Sprite(flare);
        light.position.set(-3 + (lamp % 4) * 2, lamp < 4 ? 0.8 : -0.8, 0.7);
        light.scale.setScalar(4.2);
        head.add(light);
      }
      head.lookAt(0, 0, 0);
      const pivot = new T.Group();
      pivot.position.copy(head.position);
      const beam = new T.Mesh(
        cone,
        new T.MeshBasicMaterial({
          color: tints[i],
          vertexColors: true,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
          fog: false,
        }),
      );
      pivot.add(beam);
      this.beams.push({ pivot, phase: i * 1.7, side: angle });
      this.root.add(mast, head, pivot);
    }
    const flame = new T.ConeGeometry(2.3, 14, 18, 1, true).translate(0, 7, 0);
    for (let i = 0; i < JETS; i++) {
      const p = polar(PIT - 1.4, ((i + 0.5) / JETS) * Math.PI * 2),
        jet = new T.Mesh(flame, flameMaterial(i));
      jet.position.set(p.x, FRONT_Y - 5, p.z);
      jet.visible = false;
      this.jets.push(jet);
      this.root.add(jet);
    }
  }
  private buildScreen() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const group = new T.Group(),
      frame = new T.Mesh(
        new T.BoxGeometry(34, 13.6, 1),
        new T.MeshStandardMaterial({ color: '#0e1823', roughness: 0.6 }),
      ),
      picture = new T.Mesh(
        new T.PlaneGeometry(32, 12),
        new T.MeshBasicMaterial({ map: texture, fog: false }),
      );
    picture.position.z = 0.52;
    group.add(frame, picture);
    // Opposite the match camera, leaning towards it.
    group.position.set(0, 17, -(PIT + 13));
    group.rotation.x = 0.42;
    this.root.add(group);
    return { canvas, texture };
  }
  /** Text on the big screen. Player names and KO need no translation. */
  show(text: string, color: string, small = '') {
    const key = text + color + small;
    if (key === this.shown) return;
    this.shown = key;
    const { canvas, texture } = this.screen,
      ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0b1420';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1024, 22);
    ctx.fillRect(0, 362, 1024, 22);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "132px 'Bungee', 'Arial Black', sans-serif";
    ctx.fillText(text, 512, small ? 160 : 198, 960);
    if (small) {
      ctx.fillStyle = '#fff2d4';
      ctx.font = "72px 'Bungee', 'Arial Black', sans-serif";
      ctx.fillText(small, 512, 284, 960);
    }
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    for (let y = 0; y < 384; y += 6) ctx.fillRect(0, y, 1024, 2);
    texture.needsUpdate = true;
  }
  /** The crowd jumps and the jets fire. */
  cheer(seconds: number, strength = 1) {
    this.cheerUntil = Math.max(this.cheerUntil, seconds + 1.2 + strength);
    this.flameUntil = Math.max(this.flameUntil, seconds + 0.55 * strength);
  }
  /** `match` runs from 0 in the lobby to 1 in the game, where beams must not cross the picture. */
  update(seconds: number, calm: boolean, match: number) {
    for (const { pivot } of this.beams)
      ((pivot.children[0] as T.Mesh).material as T.MeshBasicMaterial).opacity = 0.11 - match * 0.09;
    this.slag.uniforms.uTime.value = calm ? 0 : seconds;
    this.slag.uniforms.uHeat.value +=
      ((seconds < this.flameUntil ? 1 : 0) - this.slag.uniforms.uHeat.value) * 0.08;
    this.crowdTime.value = calm ? 0 : seconds;
    this.crowdCheer.value +=
      ((seconds < this.cheerUntil && !calm ? 1 : 0) - this.crowdCheer.value) * 0.09;
    for (const { pivot, phase, side } of this.beams) {
      const sway = calm ? 0 : seconds;
      pivot.rotation.set(0, side, 0);
      pivot.rotateX(0.98 + Math.sin(sway * 0.45 + phase) * 0.16);
      pivot.rotateZ(Math.sin(sway * 0.33 + phase * 2) * 0.34);
    }
    this.jets.forEach((jet, i) => {
      const { uPower, uTime } = jet.material.uniforms;
      uPower.value += ((seconds < this.flameUntil ? 1 : 0) - uPower.value) * 0.22;
      uTime.value = calm ? 0 : seconds;
      jet.visible = uPower.value > 0.02;
      const flicker = calm ? 1 : 0.86 + Math.sin(seconds * 41 + i * 2.3) * 0.14;
      jet.scale.set(flicker, (0.35 + uPower.value * 0.85) * flicker, flicker);
    });
  }
}
