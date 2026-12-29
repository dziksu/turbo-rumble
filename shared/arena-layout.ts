import { VEHICLE_RIDE_HEIGHT } from './rules.ts';

/** Twelve sides: straight plate edges stay convex and match the low-poly look. */
export const ARENA_SIDES = 12;
const SECTOR = (Math.PI * 2) / ARENA_SIDES;
/** Distance from the centre to the middle of a side, for a corner radius of one. */
const APOTHEM = Math.cos(SECTOR / 2);
/** Corner radii. The core never falls; the rings fall from the outside in. */
export const CORE_RADIUS = 10.5;
export const RINGS = [
  { inner: CORE_RADIUS, outer: 17.5 },
  { inner: 17.5, outer: 24.5 },
  { inner: 24.5, outer: 31.5 },
] as const;
export const ARENA_RADIUS = RINGS[2].outer;
export const PLATE_THICKNESS = 1.4;
/** Molten slag under the floor. */
export const SLAG_Y = -13;
export const HUB = Object.freeze({ radius: 2.5, height: 2.6 });
export const BUMPER = Object.freeze({ radius: 1.25, height: 1.9 });
export const PAD_RADIUS = 1.9;

export interface Point {
  x: number;
  z: number;
}
export interface Plate {
  id: number;
  ring: number;
  sector: number;
  /** Corners seen from above: inner pair, then outer pair. */
  corners: [Point, Point, Point, Point];
  center: Point;
  /** Outer edge without a bumper rail; cars can be shoved straight out here. */
  gate: boolean;
}
/** Angles run from +Z towards +X, like car yaw. */
export const polar = (radius: number, angle: number): Point => ({
  x: Math.sin(angle) * radius,
  z: Math.cos(angle) * radius,
});
export const sectorAngle = (sector: number) => sector * SECTOR;

export const PLATES: readonly Plate[] = RINGS.flatMap((ring, ringIndex) =>
  Array.from({ length: ARENA_SIDES }, (_, sector): Plate => {
    const from = (sector - 0.5) * SECTOR,
      to = (sector + 0.5) * SECTOR;
    return {
      id: ringIndex * ARENA_SIDES + sector,
      ring: ringIndex,
      sector,
      corners: [
        polar(ring.inner, from),
        polar(ring.inner, to),
        polar(ring.outer, from),
        polar(ring.outer, to),
      ],
      center: polar(((ring.inner + ring.outer) / 2) * APOTHEM, sector * SECTOR),
      gate: ringIndex === 2 && sector % 3 === 0,
    };
  }),
);
/** Distance measured across the sides, so every ring edge is one constant value. */
function sideDistance(p: Point) {
  const angle = Math.atan2(p.x, p.z),
    sector = Math.round(angle / SECTOR);
  return Math.hypot(p.x, p.z) * Math.cos(angle - sector * SECTOR);
}
/** The plate under a point, 'core' for the fixed middle, or null outside the floor. */
export function plateAt(p: Point): Plate | 'core' | null {
  const distance = sideDistance(p);
  if (distance <= CORE_RADIUS * APOTHEM) return 'core';
  const ring = RINGS.findIndex(({ outer }) => distance <= outer * APOTHEM);
  if (ring < 0) return null;
  const sector =
    ((Math.round(Math.atan2(p.x, p.z) / SECTOR) % ARENA_SIDES) + ARENA_SIDES) % ARENA_SIDES;
  return PLATES[ring * ARENA_SIDES + sector];
}
/** How far a point is inside the floor when only the given number of rings is left. */
export function edgeDistance(p: Point, ringsLeft: number) {
  const radius = ringsLeft > 0 ? RINGS[ringsLeft - 1].outer : CORE_RADIUS;
  return radius * APOTHEM - sideDistance(p);
}
export const floorRadius = (ringsLeft: number) =>
  (ringsLeft > 0 ? RINGS[ringsLeft - 1].outer : CORE_RADIUS) * APOTHEM;

export const PADS = [0, 3, 6, 9].map((sector, id) => ({
  id,
  sector,
  ...polar(14, sector * SECTOR),
}));
export const BUMPERS = [1, 4, 7, 10].map((sector, id) => ({
  id,
  sector,
  ...polar(14, sector * SECTOR),
}));
export const ARENA_PICKUPS = [
  ...[2, 5, 8, 11].map((sector) => ({ sector, ring: 0, radius: 14 })),
  ...[1, 4, 7, 10].map((sector) => ({ sector, ring: 1, radius: 20.8 })),
  ...[2, 5, 8, 11].map((sector) => ({ sector, ring: 2, radius: 26.8 })),
].map(({ sector, ring, radius }, id) => ({
  id,
  plate: ring * ARENA_SIDES + sector,
  position: { ...polar(radius, sector * SECTOR), y: 1.15 },
}));

/** Few players start far apart; everybody faces a swirl around the middle, not a head-on crash. */
const SPAWN_ORDER = [0, 4, 2, 6, 1, 5, 3, 7];
export function spawnPose(slot: number) {
  const angle = (SPAWN_ORDER[slot % 8] / 8) * Math.PI * 2 + Math.PI / 8,
    p = polar(22, angle);
  return {
    position: { ...p, y: VEHICLE_RIDE_HEIGHT },
    yaw: angle + Math.PI + 0.62,
  };
}
