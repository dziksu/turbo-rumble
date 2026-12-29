import { ARENA_RADIUS, HUB, SLAG_Y, type Point } from './arena-layout.ts';
import { PHYSICS_HZ } from './rules.ts';
import type { ObstacleState, Vec } from './types.ts';

/**
 * Every arena hazard is a start tick plus a few numbers. Server and client compute the same
 * motion from them, so nothing has to be streamed while a hazard is running.
 */
export type HazardKind = 'stamp' | 'saw' | 'sweeper' | 'supply';
export interface ArenaHazard {
  id: number;
  kind: HazardKind;
  /** The warning starts here. */
  tick: number;
  x: number;
  z: number;
  /** Saw: travel direction. Sweeper: +1 or -1 as the spin direction. */
  angle: number;
}
export interface BarrelState extends ObstacleState {
  /** Kicked or caught in a blast; it blows up on this tick. Zero while harmless. */
  fuse: number;
}
/** One plate that is about to fall or has fallen. */
export type PlateDrop = [plate: number, tick: number, back: number];
export interface ArenaState {
  /** Cars are released on this tick after the drop-in. */
  goAt: number;
  rounds: number;
  /** Rings still attached or only just warning, and when the next one starts to fall. */
  ringsLeft: number;
  nextCollapse: number;
  drops: PlateDrop[];
  hazards: ArenaHazard[];
  barrels: BarrelState[];
}
const seconds = (value: number) => Math.round(value * PHYSICS_HZ);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

export const STAMP = Object.freeze({
  radius: 4.4,
  height: 5,
  warning: seconds(1.5),
  fall: 8,
  hold: seconds(0.9),
  rise: seconds(0.8),
  start: 17,
  shove: 10,
});
export const stampImpact = STAMP.warning + STAMP.fall;
export const stampEnd = stampImpact + STAMP.hold + STAMP.rise;
/** Height of the stamp's lower face, or null while only its target is visible. */
export function stampHeight(age: number): number | null {
  if (age < STAMP.warning || age >= stampEnd) return null;
  if (age < stampImpact) return STAMP.start * (1 - ((age - STAMP.warning) / STAMP.fall) ** 2);
  if (age < stampImpact + STAMP.hold) return 0;
  return STAMP.start * smooth((age - stampImpact - STAMP.hold) / STAMP.rise) ** 2;
}

export const SAW = Object.freeze({
  radius: 2.7,
  halfWidth: 1.25,
  warning: seconds(1.3),
  speed: 27,
  reach: ARENA_RADIUS + 7,
});
export const sawEnd = SAW.warning + Math.ceil(((SAW.reach * 2) / SAW.speed) * PHYSICS_HZ);
export const sawDirection = (hazard: Pick<ArenaHazard, 'angle'>): Point => ({
  x: Math.sin(hazard.angle),
  z: Math.cos(hazard.angle),
});
/** Blade centre, or null while only its lane glows. The lane passes through (x, z). */
export function sawPosition(hazard: ArenaHazard, age: number): Vec | null {
  if (age < SAW.warning || age >= sawEnd) return null;
  const along = -SAW.reach + ((age - SAW.warning) / PHYSICS_HZ) * SAW.speed,
    d = sawDirection(hazard);
  // It leaps out of the slag, cuts across the floor and dives back in.
  const outside = Math.max(0, Math.abs(along) - ARENA_RADIUS + 3);
  return {
    x: hazard.x + d.x * along,
    y: 0.9 - outside * outside * 0.12,
    z: hazard.z + d.z * along,
  };
}

export const SWEEPER = Object.freeze({
  reach: 16.6,
  height: 0.8,
  halfHeight: 0.38,
  halfWidth: 0.42,
  warning: seconds(1.4),
  spin: seconds(8.5),
  retract: seconds(0.7),
  speed: 1.12,
});
export const sweeperEnd = SWEEPER.warning + SWEEPER.spin + SWEEPER.retract;
export function sweeperPose(hazard: Pick<ArenaHazard, 'angle' | 'x'>, age: number) {
  const time = Math.max(0, age - SWEEPER.warning) / PHYSICS_HZ,
    ramp = 1.6;
  // The arm gathers speed, so the first pass is always slow enough to drive around.
  const turned = time < ramp ? (time * time) / (2 * ramp) : time - ramp / 2;
  const up =
    smooth(age / SWEEPER.warning) *
    (1 - smooth((age - SWEEPER.warning - SWEEPER.spin) / SWEEPER.retract));
  return {
    // x carries the start angle: the sweeper always stands in the middle.
    yaw: hazard.x + hazard.angle * SWEEPER.speed * turned,
    y: -1.2 + (1.2 + SWEEPER.height) * up,
    solid: age >= SWEEPER.warning && age < SWEEPER.warning + SWEEPER.spin,
  };
}

export const SUPPLY = Object.freeze({ fall: seconds(1.8), stay: seconds(12), radius: 2.1 });
export const supplyEnd = SUPPLY.fall + SUPPLY.stay;
export const supplyHeight = (age: number) => 26 * (1 - clamp01(age / SUPPLY.fall)) ** 1.5;

export const PLATE_WARNING = seconds(1.6);
export const PLATE_RETURN = seconds(1);
/** Visual pose of a plate. The server only switches its collider on and off. */
export function platePose(drop: PlateDrop | undefined, tick: number) {
  if (!drop) return { y: 0, tilt: 0, warning: 0, visible: true };
  const [, fallsAt, back] = drop,
    age = tick - fallsAt;
  if (age < 0) {
    const warning = clamp01(1 + age / PLATE_WARNING);
    return {
      y: warning ? Math.sin(tick * 1.9) * 0.05 * warning : 0,
      tilt: 0,
      warning,
      visible: true,
    };
  }
  if (back && tick >= back - PLATE_RETURN) {
    const rise = smooth((tick - back + PLATE_RETURN) / PLATE_RETURN);
    return { y: SLAG_Y * (1 - rise), tilt: 0, warning: 0, visible: true };
  }
  const t = age / PHYSICS_HZ,
    y = -15 * t * t;
  return { y, tilt: t * 0.55, warning: 1, visible: y > SLAG_Y - 2 };
}
export const plateSolid = (drop: PlateDrop | undefined, tick: number) =>
  !drop || tick < drop[1] || (drop[2] > 0 && tick >= drop[2]);

export const BARREL = Object.freeze({
  radius: 0.62,
  height: 1.5,
  mass: 26,
  fuse: seconds(1.1),
  chain: 7,
});
export const hubClear = HUB.radius + 2;
/** What the big screen announces; null for hazards that explain themselves. */
export type ArenaAlert = 'stamp' | 'saw' | 'sweeper' | 'supply' | 'ring' | 'plates';
export function arenaAlert(state: ArenaState, tick: number): ArenaAlert | null {
  if (state.nextCollapse && state.nextCollapse - tick < PLATE_WARNING && state.nextCollapse > tick)
    return 'ring';
  const limits: Record<HazardKind, number> = {
    stamp: stampImpact,
    saw: SAW.warning + 30,
    sweeper: SWEEPER.warning + 30,
    supply: SUPPLY.fall,
  };
  const newest = state.hazards
    .filter((hazard) => tick >= hazard.tick && tick - hazard.tick < limits[hazard.kind])
    .at(-1);
  if (newest) return newest.kind;
  return state.drops.some(([, at, back]) => back && at > tick && at - tick < PLATE_WARNING)
    ? 'plates'
    : null;
}
