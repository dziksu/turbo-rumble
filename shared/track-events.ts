import { Quaternion, Vector3 } from 'three';
import type { BiomeLayout } from './biome-layout.ts';
import type { DesertLayout } from './desert-layout.ts';
import { inChannels } from './lava-channels.ts';
import type { MapId } from './maps.ts';

/** The parts of a track that set pieces are placed against. */
export interface TrackShape {
  id: MapId;
  desert: DesertLayout | null;
  biome: BiomeLayout | null;
  TRACK_LENGTH: number;
  trackAt(s: number): { p: Vector3; t: Vector3; n: Vector3; yaw: number; width: number };
  surfaceHeight(p: { z: number }): number;
  hasGuardrail(s: number): boolean;
  GAPS: { s: number; length: number }[];
  RAMPS: { s: number; length: number; side: number; width: number }[];
  OBSTACLES: {
    s: number;
    side: number;
    dynamic: boolean;
    size: { x: number };
    position: Vector3;
  }[];
  PICKUP_SPAWNS: { position: Vector3 }[];
}

export type TrackEventKind =
  'tree' | 'tower' | 'column' | 'palm' | 'rockfall' | 'lavabombs' | 'logs' | 'boulder';
export type TrackEventMotion = 'topple' | 'fall' | 'roll';
const MOTION: Record<TrackEventKind, TrackEventMotion> = {
  tree: 'topple',
  tower: 'topple',
  column: 'topple',
  palm: 'topple',
  rockfall: 'fall',
  lavabombs: 'fall',
  logs: 'roll',
  boulder: 'roll',
};
export interface TrackEventSite {
  id: number;
  kind: TrackEventKind;
  motion: TrackEventMotion;
  s: number;
  /** Side of the road where the danger starts. */
  side: -1 | 1;
  /** Foot of a toppling object or the first resting place of a rolling one. */
  base: Vector3;
  yaw: number;
  length: number;
  radius: number;
  width: number;
}

/** Every event announces itself before anything can hurt a car. */
export const EVENT_WARNING_TICKS: Record<TrackEventMotion, number> = {
  topple: 60,
  fall: 70,
  roll: 60,
};
export const TOPPLE_FALL_TICKS = 45;
export const ROCK_FALL_TICKS = 38;
export const ROCK_COUNT = 5;
export const ROCK_VARIANTS = 6;
export const ROLL_METRES_PER_TICK = 0.17;
const ROCK_DROP_METRES = 40;
const ROCK_STAGGER_TICKS = 8;
/** How far past the centre a fallen object reaches, as a share of the half road. */
const TOPPLE_OVERREACH = 0.25;

export const circularDistance = (a: number, b: number, length: number) =>
  ((((a - b) % length) + length * 1.5) % length) - length / 2;

const UP = new Vector3(0, 1, 0);
const fract = (n: number) => n - Math.floor(n);
const noise = (i: number, salt: number) => fract(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

const PLANS: Record<MapId, [u: number, side: -1 | 1, kind: TrackEventKind][]> = {
  desert: [
    [0.06, -1, 'tower'],
    [0.3, 1, 'rockfall'],
    [0.41, 1, 'boulder'],
    [0.5, -1, 'rockfall'],
    [0.6, 1, 'rockfall'],
    [0.77, 1, 'tower'],
    [0.85, -1, 'tower'],
    [0.92, -1, 'boulder'],
  ],
  forest: [
    [0.045, 1, 'tree'],
    [0.17, -1, 'logs'],
    [0.205, 1, 'tree'],
    [0.265, -1, 'tree'],
    [0.315, -1, 'logs'],
    [0.45, 1, 'tree'],
    [0.5, -1, 'tree'],
    [0.635, 1, 'tree'],
    [0.7, -1, 'logs'],
    [0.76, -1, 'tree'],
    [0.9, -1, 'logs'],
    [0.95, 1, 'tree'],
  ],
  volcano: [
    [0.045, 1, 'lavabombs'],
    [0.105, 1, 'column'],
    [0.15, 1, 'lavabombs'],
    [0.205, -1, 'palm'],
    [0.32, 1, 'boulder'],
    [0.365, -1, 'column'],
    [0.41, 1, 'palm'],
    [0.54, 1, 'lavabombs'],
    [0.58, 1, 'palm'],
    [0.69, -1, 'column'],
    [0.735, 1, 'lavabombs'],
    [0.85, -1, 'boulder'],
    [0.9, 1, 'lavabombs'],
    [0.95, -1, 'palm'],
  ],
};

/** Solid scenery as circles, so set pieces never start or stop inside a building. */
function sceneryCircles(track: TrackShape) {
  const circles: { x: number; z: number; r: number }[] = [];
  const add = (p: Vector3, r: number) => circles.push({ x: p.x, z: p.z, r });
  if (track.desert) {
    for (const b of track.desert.buildings) add(b.position, Math.hypot(b.size.x, b.size.z) / 2);
    for (const o of track.desert.objects) add(o.position, Math.hypot(o.size.x, o.size.z) / 2);
    for (const m of track.desert.landforms) add(m.position, m.radius);
    for (const f of track.desert.corral.fence) add(f.a.clone().lerp(f.b, 0.5), 2.6);
    add(track.desert.fountain, 3);
  }
  if (track.biome) {
    for (const p of track.biome.props) add(p.position, Math.hypot(p.size.x, p.size.z) / 2);
    for (const f of track.biome.fixtures) add(f.position, Math.hypot(f.size.x, f.size.z) / 2);
  }
  return circles;
}
export function sceneryClearance(track: TrackShape) {
  const circles = sceneryCircles(track);
  return (p: Vector3, radius: number) =>
    circles.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > c.r + radius) &&
    !(track.biome && inChannels(track.biome.channels, p, radius + (track.biome.river ? 1 : 5)));
}
/** Keep jumps, their landings and the start grid free of set pieces. */
export function isRaceSection(track: TrackShape, s: number, margin = 0) {
  const near = (at: number) => circularDistance(s, at, track.TRACK_LENGTH);
  if (near(0) > -16 - margin && near(0) < 26 + margin) return false;
  return track.GAPS.every((gap) => near(gap.s) < -34 - margin || near(gap.s) > 26 + margin);
}

export function createEventSites(track: TrackShape): TrackEventSite[] {
  const clear = sceneryClearance(track);
  const sites: TrackEventSite[] = [];
  for (const [u, side, kind] of PLANS[track.id]) {
    const motion = MOTION[kind];
    const wanted = u * track.TRACK_LENGTH;
    for (let step = 0; step <= 24; step++) {
      const s = wanted + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 4;
      const at = track.trackAt(s);
      const spread = motion === 'topple' ? 3 : 13;
      if (!isRaceSection(track, s, spread)) continue;
      if (
        track.biome?.hazards.some(
          (h) => Math.abs(circularDistance(s, h.s, track.TRACK_LENGTH)) < spread + 9,
        )
      )
        continue;
      const offset = at.width + (motion === 'topple' ? 2.6 : 6);
      const base = at.p.clone().addScaledVector(at.n, side * offset);
      base.y = track.surfaceHeight(base);
      const radius =
        kind === 'boulder'
          ? 1.9
          : kind === 'logs'
            ? 0.7
            : kind === 'tower' || kind === 'column'
              ? 1
              : 0.75;
      const site: TrackEventSite = {
        id: sites.length,
        kind,
        motion,
        s: ((s % track.TRACK_LENGTH) + track.TRACK_LENGTH) % track.TRACK_LENGTH,
        side,
        base,
        yaw: at.yaw,
        length: motion === 'topple' ? offset + at.width * TOPPLE_OVERREACH : 4.6,
        radius,
        width: at.width,
      };
      if (motion === 'topple' && !clear(base, 1.6)) continue;
      if (motion === 'roll') {
        const lanes = rollItems(site).map((item) => track.trackAt(site.s + item.along));
        if (lanes.some((_, i) => track.hasGuardrail(site.s + rollItems(site)[i].along))) continue;
        if (
          lanes.some((lane) =>
            [-1, 1].some(
              (end) => !clear(lane.p.clone().addScaledVector(lane.n, end * (lane.width + 6)), 2.4),
            ),
          )
        )
          continue;
      }
      // The guaranteed lane must not lead into an existing solid obstacle. Rocks can leave
      // either side open, so they need a stretch without any.
      if (
        motion !== 'roll' &&
        track.OBSTACLES.some(
          (o) =>
            !o.dynamic &&
            Math.abs(circularDistance(s, o.s, track.TRACK_LENGTH)) <
              (motion === 'fall' ? 28 : 20) &&
            (motion === 'fall' || o.side * side < 0),
        )
      )
        continue;
      sites.push(site);
      break;
    }
  }
  return sites;
}

export interface EventPose {
  position: Vector3;
  rotation: Quaternion;
}
/** 0 while standing, 1 when it lies across the road. */
export function toppleProgress(age: number) {
  const fall = (age - EVENT_WARNING_TICKS.topple) / TOPPLE_FALL_TICKS;
  return Math.max(0, Math.min(1, fall)) ** 2.4;
}
/** Centre pose of the toppling trunk; its local +Y axis points from the foot to the tip. */
export function topplePose(track: TrackShape, site: TrackEventSite, age: number): EventPose {
  const at = track.trackAt(site.s);
  const direction = at.n.clone().multiplyScalar(-site.side);
  const tip = site.base.clone().addScaledVector(direction, site.length);
  const slope = Math.atan2(track.surfaceHeight(tip) - site.base.y, site.length);
  const progress = toppleProgress(age);
  let angle = progress * (Math.PI / 2 - slope);
  if (age > 0 && age < EVENT_WARNING_TICKS.topple)
    angle = Math.sin(age * 0.9) * 0.018 * (age / EVENT_WARNING_TICKS.topple);
  const settled = age - EVENT_WARNING_TICKS.topple - TOPPLE_FALL_TICKS;
  if (settled > 0 && settled < 24)
    angle -= Math.abs(Math.sin((settled / 24) * Math.PI * 2)) * 0.05 * (1 - settled / 24);
  const axis = new Vector3().crossVectors(UP, direction).normalize();
  const rotation = new Quaternion()
    .setFromAxisAngle(axis, angle)
    .multiply(new Quaternion().setFromAxisAngle(UP, site.yaw));
  const position = site.base
    .clone()
    .addScaledVector(UP.clone().applyQuaternion(rotation), site.length / 2);
  position.y += site.radius * progress;
  return { position, rotation };
}
export const toppleImpactTick = EVENT_WARNING_TICKS.topple + TOPPLE_FALL_TICKS;

export interface FallingRock {
  position: Vector3;
  radius: number;
  impact: number;
  lateral: number;
}
/** Side of the road that stays open through a complete rockfall. */
export const rockfallSafeSide = (variant: number): -1 | 1 => (variant % 2 ? 1 : -1);
/** Where the rocks of one drop land. Seeded by the variant, so server and screen agree. */
export function fallingRocks(
  track: TrackShape,
  site: TrackEventSite,
  variant: number,
): FallingRock[] {
  const safe = rockfallSafeSide(variant);
  return Array.from({ length: ROCK_COUNT }, (_, i) => {
    const seed = site.id * 31 + variant * 7 + i;
    const radius = 1.15 + noise(seed, 1) * 0.55;
    const along = (i - (ROCK_COUNT - 1) / 2) * 4.6 + (noise(seed, 2) - 0.5) * 2;
    const at = track.trackAt(site.s + along);
    // Rocks cover the far edge up to just past the centre; five metres remain clear.
    const inner = Math.min(at.width - 5 - radius, 1.5);
    const outer = -at.width + 1.4;
    const lateral = safe * (outer + (inner - outer) * noise(seed, 3));
    const position = at.p.clone().addScaledVector(at.n, lateral);
    position.y = track.surfaceHeight(position) + radius * 0.72;
    return {
      position,
      radius,
      lateral,
      impact: EVENT_WARNING_TICKS.fall + i * ROCK_STAGGER_TICKS + ROCK_FALL_TICKS,
    };
  });
}
/** Null until the rock enters the picture. */
export function fallingRockPose(
  site: TrackEventSite,
  rock: FallingRock,
  age: number,
  origin?: Vector3,
): EventPose | null {
  const left = rock.impact - age;
  if (left > ROCK_FALL_TICKS) return null;
  const f = Math.max(0, left / ROCK_FALL_TICKS);
  const position = rock.position.clone();
  position.y += ROCK_DROP_METRES * (1 - (1 - f) ** 2);
  if (origin) {
    const drift = origin.clone().sub(rock.position).setY(0).normalize();
    position.addScaledVector(drift, 22 * f);
  }
  const rotation = new Quaternion().setFromAxisAngle(
    new Vector3(Math.sin(site.id + rock.impact), 0.4, Math.cos(site.id + rock.impact)).normalize(),
    Math.max(0, left) * 0.16 + rock.impact,
  );
  return { position, rotation };
}

export interface RollItem {
  along: number;
  delay: number;
}
export function rollItems(site: TrackEventSite): RollItem[] {
  return site.kind === 'logs'
    ? [-7, 0, 7].map((along, i) => ({ along, delay: i * 20 }))
    : [{ along: 0, delay: 0 }];
}
export const rollDistance = (site: TrackEventSite) => (site.width + 6) * 2;
export const rollEndTick = (site: TrackEventSite) =>
  EVENT_WARNING_TICKS.roll +
  Math.max(...rollItems(site).map((item) => item.delay)) +
  Math.ceil(rollDistance(site) / ROLL_METRES_PER_TICK) +
  12;
export function rollPose(
  track: TrackShape,
  site: TrackEventSite,
  item: RollItem,
  age: number,
): EventPose {
  const at = track.trackAt(site.s + item.along);
  const total = (at.width + 6) * 2;
  const moving = Math.max(0, age - EVENT_WARNING_TICKS.roll - item.delay);
  // Half a second to gather speed, then a steady readable crossing.
  const ramp = 24;
  const travelled = Math.min(
    total,
    (moving < ramp ? (moving * moving) / (2 * ramp) : moving - ramp / 2) * ROLL_METRES_PER_TICK,
  );
  const lateral = site.side * (at.width + 6 - travelled);
  const position = at.p.clone().addScaledVector(at.n, lateral);
  position.y = track.surfaceHeight(position) + site.radius;
  if (age > 0 && moving === 0) position.y += Math.abs(Math.sin(age * 0.7)) * 0.08;
  const rotation = new Quaternion()
    .setFromAxisAngle(at.t, (site.side * travelled) / site.radius)
    .multiply(new Quaternion().setFromAxisAngle(UP, at.yaw));
  return { position, rotation };
}

/** Last tick with danger; afterwards the event is only leftover scenery and obstacles. */
export function eventDangerTicks(site: TrackEventSite) {
  if (site.motion === 'topple') return toppleImpactTick;
  if (site.motion === 'fall')
    return EVENT_WARNING_TICKS.fall + (ROCK_COUNT - 1) * ROCK_STAGGER_TICKS + ROCK_FALL_TICKS;
  return rollEndTick(site);
}
/** Lateral position with free road next to an event, or null when nothing blocks the way. */
export function eventSafeLateral(
  site: TrackEventSite,
  variant: number,
  destroyed: number,
): number | null {
  if (site.motion === 'topple') return destroyed ? null : -site.side * site.width * 0.64;
  if (site.motion === 'fall')
    return destroyed === (1 << ROCK_COUNT) - 1
      ? null
      : rockfallSafeSide(variant) * (site.width - 2.6);
  return null;
}
