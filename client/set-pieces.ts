import * as T from 'three';
import type { BreakableKind } from '../shared/breakables.ts';
import {
  EVENT_WARNING_TICKS,
  eventDangerTicks,
  fallingRockPose,
  fallingRocks,
  rollItems,
  rollPose,
  toppleImpactTick,
  topplePose,
  type FallingRock,
  type TrackEventSite,
} from '../shared/track-events.ts';
import type { Track } from '../shared/track.ts';
import type { TrackEventState } from '../shared/types.ts';
import {
  boulderGeometry,
  breakableGeometry,
  rollingLogGeometry,
  toppleGeometry,
} from './set-piece-models.ts';

const WARNING_COLOR = new T.Color('#ff3b1f'),
  WARNING_STRIPE = new T.Color('#ffd23f');
interface EventVisual {
  site: TrackEventSite;
  items: T.Mesh[];
  zones: { mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; until: (age: number) => boolean }[];
  /** Falling rocks depend on the variant and are built when the event starts. */
  rocks: FallingRock[];
  variant: number;
  state: TrackEventState | null;
}

/** Draws breakable props and track events from authoritative state plus the shared motion. */
export class SetPieces {
  readonly root = new T.Group();
  private readonly props = new Map<
    BreakableKind,
    { mesh: T.InstancedMesh; ids: number[]; matrices: T.Matrix4[] }
  >();
  private readonly events = new Map<number, EventVisual>();
  private broken = new Set<number>();
  private readonly solid = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    flatShading: true,
  });
  private readonly hot = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    flatShading: true,
    emissive: '#ff4b12',
    emissiveIntensity: 0.55,
  });
  private readonly craterCenter: T.Vector3 | undefined;

  constructor(
    parent: T.Group,
    private readonly track: Track,
  ) {
    this.root.name = 'track-set-pieces';
    parent.add(this.root);
    this.craterCenter = track.id === 'volcano' ? track.OVERVIEW_CENTER : undefined;
    const matrix = new T.Matrix4();
    for (const kind of new Set(track.BREAKABLES.map((prop) => prop.kind))) {
      const props = track.BREAKABLES.filter((prop) => prop.kind === kind);
      const mesh = new T.InstancedMesh(breakableGeometry(kind, track.id), this.solid, props.length);
      mesh.name = 'breakable-' + kind;
      mesh.castShadow = mesh.receiveShadow = true;
      const matrices = props.map((prop) =>
        matrix
          .compose(
            prop.position,
            new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), prop.yaw),
            new T.Vector3(1, 1, 1),
          )
          .clone(),
      );
      matrices.forEach((value, i) => mesh.setMatrixAt(i, value));
      mesh.computeBoundingSphere();
      this.root.add(mesh);
      this.props.set(kind, { mesh, ids: props.map((prop) => prop.id), matrices });
    }
    for (const site of track.EVENT_SITES) this.events.set(site.id, this.buildEvent(site));
    this.update(0, false);
  }
  private mesh(geometry: T.BufferGeometry, material: T.Material, name: string) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }
  private buildEvent(site: TrackEventSite): EventVisual {
    const visual: EventVisual = {
      site,
      items: [],
      zones: [],
      rocks: [],
      variant: -1,
      state: null,
    };
    if (site.motion === 'topple') {
      visual.items.push(this.mesh(toppleGeometry(site), this.solid, 'event-' + site.kind));
      const at = this.track.trackAt(site.s);
      const inner = at.width + 0.4,
        tip = site.length - (at.width + 2.6) + 0.8;
      this.zone(
        visual,
        this.ribbon(site.s, site.side * inner, -site.side * tip, site.radius + 1.1),
        (age) => age < toppleImpactTick,
      );
    } else if (site.motion === 'roll') {
      for (const item of rollItems(site)) {
        const geometry =
          site.kind === 'logs'
            ? rollingLogGeometry(site.length, site.radius)
            : boulderGeometry(
                site.radius,
                site.id,
                this.track.id === 'volcano'
                  ? ['#4a444d', '#5d535c', '#ff7a2c', '#3c3940']
                  : ['#b9643a', '#cf7d47', '#a2532f', '#dd9159'],
              );
        visual.items.push(
          this.mesh(
            geometry,
            this.track.id === 'volcano' ? this.hot : this.solid,
            'event-' + site.kind,
          ),
        );
        const s = site.s + item.along,
          width = this.track.trackAt(s).width + 0.4;
        const total = (site.width + 6) * 2;
        this.zone(
          visual,
          this.ribbon(
            s,
            site.side * width,
            -site.side * width,
            site.kind === 'logs' ? site.length / 2 : site.radius + 0.5,
          ),
          (age) => age < EVENT_WARNING_TICKS.roll + item.delay + (total * 0.72) / 0.17,
        );
      }
    }
    return visual;
  }
  private zone(visual: EventVisual, geometry: T.BufferGeometry, until: (age: number) => boolean) {
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -3,
      }),
    );
    mesh.name = 'event-danger-zone';
    mesh.visible = false;
    mesh.renderOrder = 2;
    this.root.add(mesh);
    visual.zones.push({ mesh, until });
    return mesh;
  }
  /** Striped strip across the road that follows its slope. */
  private ribbon(s: number, from: number, to: number, halfLength: number) {
    const at = this.track.trackAt(s),
      position: number[] = [],
      color: number[] = [],
      index: number[] = [];
    const steps = Math.max(4, Math.round(Math.abs(to - from) / 1.1));
    const quad = (a: number, b: number, inset: number, c: T.Color, alpha: number, lift: number) => {
      const v = position.length / 3;
      for (const [f, along] of [
        [a, -1],
        [a, 1],
        [b, -1],
        [b, 1],
      ]) {
        const p = at.p
          .clone()
          .addScaledVector(at.n, from + (to - from) * f)
          .addScaledVector(at.t, along * (halfLength - inset));
        position.push(p.x, this.track.surfaceHeight(p) + lift, p.z);
        color.push(c.r, c.g, c.b, alpha);
      }
      index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    };
    for (let i = 0; i < steps; i++) {
      quad(i / steps, (i + 1) / steps, 0, WARNING_COLOR, 0.65, 0.085);
      quad(i / steps, (i + 0.42) / steps, 0.18, WARNING_STRIPE, 0.95, 0.1);
    }
    return this.zoneGeometry(position, color, index);
  }
  private disc(center: T.Vector3, radius: number) {
    const position: number[] = [],
      color: number[] = [],
      index: number[] = [],
      sides = 24;
    const ground = (x: number, z: number) => this.track.surfaceHeight({ z: center.z + z }) + 0.09;
    const ring = (inner: number, outer: number, c: T.Color, alpha: number, lift: number) => {
      const v = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        for (const r of [inner, outer]) {
          const x = Math.cos(a) * r,
            z = Math.sin(a) * r;
          position.push(center.x + x, ground(x, z) + lift, center.z + z);
          color.push(c.r, c.g, c.b, alpha);
        }
        if (i) {
          const n = v + i * 2;
          index.push(n - 2, n - 1, n, n, n - 1, n + 1);
        }
      }
    };
    ring(0, radius, WARNING_COLOR, 0.7, 0);
    ring(radius * 0.86, radius, WARNING_STRIPE, 1, 0.015);
    ring(radius * 0.36, radius * 0.48, WARNING_STRIPE, 0.9, 0.015);
    return this.zoneGeometry(position, color, index);
  }
  private zoneGeometry(position: number[], color: number[], index: number[]) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(color, 4));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  }
  private startFall(visual: EventVisual, variant: number) {
    this.endFall(visual);
    visual.variant = variant;
    visual.rocks = fallingRocks(this.track, visual.site, variant);
    const lava = visual.site.kind === 'lavabombs';
    for (const [i, rock] of visual.rocks.entries()) {
      visual.items.push(
        this.mesh(
          boulderGeometry(
            rock.radius,
            i + variant,
            lava
              ? ['#4b3436', '#ff7a2c', '#38292d', '#5e4140', '#ffb03f']
              : ['#b9643a', '#cf7d47', '#a2532f', '#dd9159'],
          ),
          lava ? this.hot : this.solid,
          'event-' + visual.site.kind,
        ),
      );
      this.zone(visual, this.disc(rock.position, rock.radius + 0.75), (age) => age < rock.impact);
    }
  }
  private endFall(visual: EventVisual) {
    for (const item of visual.items) {
      item.removeFromParent();
      item.geometry.dispose();
    }
    for (const { mesh } of visual.zones) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    visual.items = [];
    visual.zones = [];
    visual.rocks = [];
    visual.variant = -1;
  }

  setState(events: readonly TrackEventState[], broken: readonly number[]) {
    for (const visual of this.events.values()) {
      const state = events.find((event) => event.id === visual.site.id) ?? null;
      if (visual.site.motion === 'fall') {
        if (state && visual.variant !== state.variant) this.startFall(visual, state.variant);
        if (!state && visual.variant >= 0) this.endFall(visual);
      }
      visual.state = state;
    }
    if (broken.length === this.broken.size && broken.every((id) => this.broken.has(id))) return;
    this.broken = new Set(broken);
    const hidden = new T.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, ids, matrices } of this.props.values()) {
      ids.forEach((id, i) => mesh.setMatrixAt(i, this.broken.has(id) ? hidden : matrices[i]));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /** The kind of the event nearest to an impact, for matching effects. */
  siteAt(p: { x: number; z: number }) {
    let best: TrackEventSite | null = null,
      distance = 30;
    for (const { site, state } of this.events.values()) {
      if (!state) continue;
      const at = this.track.trackAt(site.s).p,
        d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < distance) {
        distance = d;
        best = site;
      }
    }
    return best;
  }
  /** Event currently worth a warning on the shared screen. */
  warning(tick: number) {
    for (const { site, state } of this.events.values()) {
      if (!state) continue;
      const age = tick - state.tick;
      const limit = site.motion === 'roll' ? EVENT_WARNING_TICKS.roll + 60 : eventDangerTicks(site);
      if (age >= 0 && age < limit) return site.kind;
    }
    return null;
  }
  update(tick: number, reducedMotion: boolean) {
    for (const visual of this.events.values()) {
      const { site, state } = visual,
        age = state ? Math.max(0, tick - state.tick) : 0;
      if (site.motion === 'topple') this.pose(visual, 0, topplePose(this.track, site, age));
      else if (site.motion === 'roll')
        for (const [i, item] of rollItems(site).entries())
          this.pose(visual, i, rollPose(this.track, site, item, age));
      else
        for (const [i, rock] of visual.rocks.entries())
          this.pose(visual, i, fallingRockPose(site, rock, age, this.craterCenter));
      for (const [i, { mesh, until }] of visual.zones.entries()) {
        mesh.visible = !!state && until(age) && !(state.destroyed & (1 << i));
        if (!mesh.visible) continue;
        const pulse = reducedMotion ? 0.85 : 0.8 + Math.sin(age * 0.42) * 0.2;
        mesh.material.opacity = Math.min(1, age / 8) * pulse;
      }
    }
  }
  private pose(
    visual: EventVisual,
    index: number,
    pose: { position: T.Vector3; rotation: T.Quaternion } | null,
  ) {
    const mesh = visual.items[index];
    mesh.visible = !!pose && !((visual.state?.destroyed ?? 0) & (1 << index));
    if (!pose) return;
    mesh.position.copy(pose.position);
    mesh.quaternion.copy(pose.rotation);
  }
  dispose() {
    this.solid.dispose();
    this.hot.dispose();
  }
}
