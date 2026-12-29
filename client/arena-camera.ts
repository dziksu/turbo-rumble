import * as T from 'three';

/** The camera looks from one fixed side, so left and right never swap for the players. */
const PITCH = (56 * Math.PI) / 180;
const FORWARD = new T.Vector3(0, -Math.sin(PITCH), -Math.cos(PITCH));
const RIGHT = new T.Vector3(1, 0, 0);
const UP = new T.Vector3(0, Math.cos(PITCH), -Math.sin(PITCH));
export const ARENA_VIEW = Object.freeze({
  nearest: 38,
  farthest: 80,
  /** Part of the picture that cars may use; the rest belongs to the score panels. */
  usable: 0.84,
  /** Room for the car itself and its name. */
  margin: 4,
  /** Share of a wide picture covered by the scores on its left side. */
  panel: 0.25,
});
export interface Framing {
  target: T.Vector3;
  distance: number;
}
/** Smallest view from the fixed angle that still shows every given point. */
export function frameCars(
  points: readonly { x: number; z: number }[],
  fov: number,
  aspect: number,
): Framing {
  const target = new T.Vector3();
  if (!points.length) return { target, distance: ARENA_VIEW.farthest * 0.8 };
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z);
  target.set(
    (Math.min(...xs) + Math.max(...xs)) / 2,
    0,
    (Math.min(...zs) + Math.max(...zs)) / 2 + 1,
  );
  const tanY = Math.tan((fov * Math.PI) / 360) * ARENA_VIEW.usable,
    tanX = tanY * aspect;
  let distance: number = ARENA_VIEW.nearest;
  const offset = new T.Vector3();
  for (const p of points) {
    offset.set(p.x - target.x, 0, p.z - target.z);
    const depth = offset.dot(FORWARD);
    distance = Math.max(
      distance,
      (Math.abs(offset.dot(RIGHT)) + ARENA_VIEW.margin) / tanX - depth,
      (Math.abs(offset.dot(UP)) + ARENA_VIEW.margin) / tanY - depth,
    );
  }
  return { target, distance: Math.min(distance, ARENA_VIEW.farthest) };
}
/** Follows the fight smoothly: opens quickly when somebody runs away, closes in slowly. */
export class ArenaCamera {
  readonly target = new T.Vector3();
  distance: number = ARENA_VIEW.farthest;
  /** 0 = whole picture, 1 = the scores cover its left side. */
  panel = 0;
  update(framing: Framing, dt: number, panel = false) {
    this.panel += (Number(panel) - this.panel) * (1 - Math.exp(-dt * 3));
    this.target.lerp(framing.target, 1 - Math.exp(-dt * 2.6));
    const rate = framing.distance > this.distance ? 3.4 : 1.1;
    this.distance += (framing.distance - this.distance) * (1 - Math.exp(-dt * rate));
  }
  position(out: T.Vector3) {
    return out.copy(this.target).addScaledVector(FORWARD, -this.distance);
  }
}
