import { Vector3 } from 'three';
import type { MapId } from './maps.ts';
import {
  circularDistance,
  isRaceSection,
  sceneryClearance,
  type TrackShape,
} from './track-events.ts';

export type BreakableKind =
  | 'fence'
  | 'crate'
  | 'supply'
  | 'hay'
  | 'cactus'
  | 'sign'
  | 'woodpile'
  | 'mushroom'
  | 'tiki'
  | 'parasol';
export type BreakableMaterial = 'wood' | 'plant' | 'rock' | 'lava';
/** Speed kept after smashing through. Light things cost little; a full wall adds up. */
export const BREAKABLE_TYPES: Record<
  BreakableKind,
  { size: [x: number, y: number, z: number]; keep: number; material: BreakableMaterial }
> = {
  fence: { size: [2.5, 1.25, 0.3], keep: 0.94, material: 'wood' },
  crate: { size: [1.5, 1.5, 1.5], keep: 0.9, material: 'wood' },
  supply: { size: [1.6, 1.6, 1.6], keep: 0.94, material: 'wood' },
  hay: { size: [1.9, 1.25, 1.2], keep: 0.9, material: 'plant' },
  cactus: { size: [1.1, 2.8, 1.1], keep: 0.94, material: 'plant' },
  sign: { size: [2.2, 2.2, 0.3], keep: 0.97, material: 'wood' },
  woodpile: { size: [2.4, 1.3, 1.2], keep: 0.88, material: 'wood' },
  mushroom: { size: [1.5, 1.8, 1.5], keep: 0.96, material: 'plant' },
  tiki: { size: [1.1, 2.9, 1.1], keep: 0.92, material: 'wood' },
  parasol: { size: [2.2, 2.6, 2.2], keep: 0.97, material: 'plant' },
};
export interface Breakable {
  id: number;
  kind: BreakableKind;
  s: number;
  lateral: number;
  position: Vector3;
  yaw: number;
}

type Pattern =
  /** A flimsy wall over the full road: the leader pays, everyone behind gets the hole. */
  | 'wall'
  /** Half the road is blocked, with a supply crate behind it. */
  | 'half'
  /** Stacks on alternating sides. */
  | 'slalom'
  /** A pile on the inside with the supply crate at the very edge. */
  | 'corner'
  /** Props along the outside of the curb. */
  | 'roadside'
  /** Pairs on both edges, like a gate or a parade. */
  | 'avenue';
type Plan = [u: number, side: -1 | 1, pattern: Pattern, kind: BreakableKind];
const PLANS: Record<MapId, Plan[]> = {
  desert: [
    [0.035, -1, 'roadside', 'cactus'],
    [0.085, 1, 'wall', 'fence'],
    [0.125, -1, 'corner', 'crate'],
    [0.26, 1, 'half', 'hay'],
    [0.32, -1, 'corner', 'crate'],
    [0.365, 1, 'slalom', 'hay'],
    [0.41, -1, 'roadside', 'cactus'],
    [0.44, 1, 'wall', 'fence'],
    [0.54, -1, 'corner', 'crate'],
    [0.64, 1, 'half', 'hay'],
    [0.7, -1, 'corner', 'crate'],
    [0.735, 1, 'wall', 'fence'],
    [0.75, 1, 'avenue', 'sign'],
    [0.81, -1, 'slalom', 'hay'],
    [0.84, 1, 'roadside', 'sign'],
    [0.88, 1, 'corner', 'crate'],
    [0.94, -1, 'half', 'fence'],
  ],
  forest: [
    [0.03, -1, 'roadside', 'mushroom'],
    [0.07, 1, 'half', 'woodpile'],
    [0.155, 1, 'wall', 'fence'],
    [0.225, -1, 'corner', 'crate'],
    [0.29, 1, 'roadside', 'mushroom'],
    [0.335, 1, 'avenue', 'sign'],
    [0.395, 1, 'slalom', 'hay'],
    [0.425, -1, 'corner', 'woodpile'],
    [0.48, 1, 'half', 'fence'],
    [0.52, -1, 'corner', 'crate'],
    [0.62, 1, 'wall', 'fence'],
    [0.665, -1, 'roadside', 'mushroom'],
    [0.715, 1, 'corner', 'crate'],
    [0.78, 1, 'half', 'hay'],
    [0.81, -1, 'avenue', 'sign'],
    [0.875, 1, 'corner', 'woodpile'],
    [0.925, 1, 'wall', 'fence'],
    [0.97, -1, 'roadside', 'mushroom'],
  ],
  volcano: [
    [0.03, -1, 'roadside', 'tiki'],
    [0.085, 1, 'half', 'fence'],
    [0.13, -1, 'corner', 'crate'],
    [0.18, 1, 'wall', 'fence'],
    [0.225, -1, 'avenue', 'tiki'],
    [0.3, 1, 'corner', 'crate'],
    [0.345, -1, 'roadside', 'tiki'],
    [0.385, 1, 'wall', 'fence'],
    [0.43, -1, 'slalom', 'crate'],
    [0.51, 1, 'half', 'crate'],
    [0.565, -1, 'corner', 'crate'],
    [0.6, 1, 'roadside', 'parasol'],
    [0.645, -1, 'avenue', 'parasol'],
    [0.675, 1, 'wall', 'fence'],
    [0.72, -1, 'corner', 'crate'],
    [0.83, 1, 'half', 'fence'],
    [0.875, -1, 'corner', 'crate'],
    [0.925, 1, 'wall', 'fence'],
    [0.975, -1, 'roadside', 'parasol'],
  ],
};
interface Item {
  kind: BreakableKind;
  along: number;
  lateral: number;
  turn?: number;
}
function patternItems(pattern: Pattern, kind: BreakableKind, side: -1 | 1, width: number): Item[] {
  const span = BREAKABLE_TYPES[kind].size[0] + 0.15;
  const row = (from: number, to: number, along: number, of = kind) => {
    const count = Math.max(1, Math.round((to - from) / span));
    return Array.from({ length: count }, (_, i) => ({
      kind: of,
      along,
      lateral: from + ((i + 0.5) / count) * (to - from),
    }));
  };
  const edge = width - 1.1;
  switch (pattern) {
    case 'wall':
      return row(-width + 0.3, width - 0.3, 0);
    case 'half':
      return [
        ...row(side > 0 ? 0.6 : -width + 0.4, side > 0 ? width - 0.4 : -0.6, 0),
        { kind: 'supply', along: 7, lateral: side * (edge - 0.4) },
      ];
    case 'slalom':
      return [-1, 1, -1].flatMap((turn, i) =>
        [0, 1].map((j) => ({
          kind,
          along: (i - 1) * 15,
          lateral: turn * side * (edge - 0.3 - j * (span + 0.1)),
        })),
      );
    case 'corner':
      return [
        { kind, along: -2.2, lateral: side * (edge - 0.2) },
        { kind, along: -0.4, lateral: side * (edge - 0.2) },
        { kind, along: -1.3, lateral: side * (edge - 2) },
        { kind: 'supply', along: 4.5, lateral: side * edge },
      ];
    case 'roadside':
      return Array.from({ length: 5 }, (_, i) => ({
        kind,
        along: (i - 2) * 4.6,
        lateral: side * (width + 1.9 + (i % 2) * 0.8),
        turn: i * 0.5,
      }));
    case 'avenue':
      return Array.from({ length: 4 }, (_, i) => i).flatMap((i) =>
        [-1, 1].map((edgeSide) => ({
          kind,
          along: (i - 1.5) * 7,
          lateral: edgeSide * (width - 0.7),
        })),
      );
  }
}

/** Light props authored per map. They live outside the physics world and shatter on contact. */
export function createBreakables(track: TrackShape): Breakable[] {
  const clear = sceneryClearance(track);
  const result: Breakable[] = [];
  const place = (item: Item, s: number): Omit<Breakable, 'id'> | null => {
    const at = track.trackAt(s + item.along);
    const position = at.p.clone().addScaledVector(at.n, item.lateral);
    position.y =
      track.surfaceHeight(position) + (Math.abs(item.lateral) > at.width + 0.5 ? -0.15 : 0);
    const radius = Math.max(BREAKABLE_TYPES[item.kind].size[0], 1) / 2;
    const at2 = s + item.along;
    if (!isRaceSection(track, at2)) return null;
    if (!clear(position, radius + 0.4)) return null;
    if (
      track.PICKUP_SPAWNS.some((p) => p.position.distanceTo(position) < radius + 1.9) ||
      track.OBSTACLES.some(
        (o) => Math.hypot(o.position.x - position.x, o.position.z - position.z) < radius + 2.1,
      ) ||
      track.RAMPS.some(
        (r) => Math.abs(circularDistance(at2, r.s, track.TRACK_LENGTH)) < r.length / 2 + 5,
      ) ||
      track.biome?.hazards.some(
        (h) => Math.abs(circularDistance(at2, h.s, track.TRACK_LENGTH)) < 7,
      ) ||
      result.some((b) => b.position.distanceTo(position) < radius + 0.7)
    )
      return null;
    return {
      kind: item.kind,
      s: ((at2 % track.TRACK_LENGTH) + track.TRACK_LENGTH) % track.TRACK_LENGTH,
      lateral: item.lateral,
      position,
      yaw: at.yaw + (item.turn ?? 0),
    };
  };
  for (const [u, side, pattern, kind] of PLANS[track.id]) {
    // Slide a composition along the road until it fits as designed; keep the best partial fit.
    let best: Omit<Breakable, 'id'>[] = [];
    let wanted = 0;
    for (let step = 0; step <= 16; step++) {
      const s = u * track.TRACK_LENGTH + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 2;
      const at = track.trackAt(s);
      if (pattern === 'roadside' && track.hasGuardrail(s)) continue;
      const items = patternItems(pattern, kind, side, at.width);
      const placed = items.map((item) => place(item, s)).filter((item) => item !== null);
      if (placed.length > best.length) best = placed;
      wanted = items.length;
      if (placed.length === items.length) break;
    }
    if (best.length < wanted * 0.6) continue;
    for (const item of best) result.push({ id: result.length, ...item });
  }
  return result;
}
