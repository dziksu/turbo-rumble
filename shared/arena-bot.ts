import type { Arena } from './arena.ts';
import {
  BARREL,
  SAW,
  STAMP,
  SWEEPER,
  sawEnd,
  sawPosition,
  stampEnd,
  stampImpact,
  sweeperEnd,
  sweeperPose,
} from './arena-hazards.ts';
import { ARENA_PICKUPS, BUMPER, BUMPERS, HUB, edgeDistance, plateAt } from './arena-layout.ts';
import { DRIVING } from './driving.ts';
import type { Car } from './entities.ts';
import { bodyYaw } from './physics-utils.ts';
import { PHYSICS_HZ } from './rules.ts';

const TURNS = [0, 0.5, -0.5, 1, -1] as const;
/** Moments along each imagined arc, in seconds. */
const LOOK = [0.15, 0.3, 0.5, 0.7, 0.95, 1.2] as const;
interface Plan {
  turn: number;
  brake: boolean;
  fire: boolean;
}
const angleTo = (dx: number, dz: number, yaw: number) => {
  const wanted = Math.atan2(dx, dz) - yaw;
  return Math.atan2(Math.sin(wanted), Math.cos(wanted));
};

/** How bad it is to be at a point some ticks from now. Bots see only what players see. */
function danger(arena: Arena, x: number, z: number, ahead: number) {
  const tick = arena.tick + ahead,
    p = { x, z };
  // A plate that is about to fall counts as a hole a little earlier than it is one.
  if (!arena.floorAt(p, ahead + 25)) return 40;
  let cost = 0;
  const plate = plateAt(p);
  // Leave a blinking plate at once: driving off it takes longer than looking ahead.
  if (plate && plate !== 'core' && arena.drops.has(plate.id)) cost += 9;
  const edge = edgeDistance(p, arena.ringsLeft);
  if (edge < 3.5) cost += (3.5 - edge) * 3;
  const hub = Math.hypot(x, z) - HUB.radius;
  if (hub < 2.2) cost += 14;
  for (const post of BUMPERS)
    if (Math.hypot(x - post.x, z - post.z) < BUMPER.radius + 1.9 && arena.floorAt(post)) cost += 6;
  for (const hazard of arena.hazards) {
    const age = tick - hazard.tick;
    if (hazard.kind === 'stamp' && age > 0 && age < stampEnd) {
      const distance = Math.hypot(x - hazard.x, z - hazard.z) - STAMP.radius;
      if (distance < 1.6 && age > stampImpact - 22) cost += 30;
      else if (distance < 1.6) cost += 3;
    } else if (hazard.kind === 'saw' && age > 0 && age < sawEnd) {
      const at = sawPosition(hazard, Math.max(SAW.warning, age))!,
        dx = Math.sin(hazard.angle),
        dz = Math.cos(hazard.angle),
        along = (x - at.x) * dx + (z - at.z) * dz,
        across = Math.abs((x - at.x) * dz - (z - at.z) * dx);
      if (across < SAW.halfWidth + 1.6 && along > -5 && along < 20) cost += 24;
    } else if (hazard.kind === 'sweeper' && age > 0 && age < sweeperEnd) {
      const pose = sweeperPose(hazard, age),
        reach = Math.hypot(x, z);
      if (reach > SWEEPER.reach + 1) continue;
      const across = Math.abs(x * Math.sin(pose.yaw) + z * Math.cos(pose.yaw));
      if (across < 3.2) cost += 9;
    }
  }
  for (const barrel of arena.barrels) {
    const at = barrel.body.translation(),
      distance = Math.hypot(x - at.x, z - at.z);
    if (barrel.fuse && distance < 5 && barrel.fuse - tick < 25) cost += 12;
    else if (!barrel.fuse && distance < BARREL.radius + 1.4) cost += 1.5;
  }
  for (const shot of arena.shots)
    if (shot.kind === 'mine' && Math.hypot(x - shot.position.x, z - shot.position.z) < 2.4)
      cost += 22;
  return cost;
}

/** Picks the best of five steering arcs, then decides about the item. */
export function arenaBot(arena: Arena, car: Car): Plan {
  const position = car.body.translation(),
    velocity = car.body.linvel(),
    yaw = bodyYaw(car.body),
    speed = Math.max(9, Math.hypot(velocity.x, velocity.z));
  const rivals = [...arena.cars.values()].filter((other) => other.alive && other.id !== car.id);
  let target: { x: number; z: number } = { x: 0, z: 0 },
    best = Infinity;
  const consider = (p: { x: number; z: number }, weight: number) => {
    const dx = p.x - position.x,
      dz = p.z - position.z,
      cost = Math.hypot(dx, dz) * weight + Math.abs(angleTo(dx, dz, yaw)) * 7;
    if (cost < best) {
      best = cost;
      target = p;
    }
  };
  if (!car.weapon)
    for (const pickup of ARENA_PICKUPS)
      if (arena.pickupUntil[pickup.id] <= arena.tick && arena.floorAt(pickup.position, 60))
        consider(pickup.position, 0.8);
  for (const hazard of arena.hazards)
    if (hazard.kind === 'supply' && hazard.tick >= 0) consider(hazard, 0.45);
  for (const rival of rivals) {
    const p = rival.body.translation(),
      v = rival.body.linvel();
    // Each bot prefers different rivals, so they do not all chase one car.
    consider(
      { x: p.x + v.x * 0.45, z: p.z + v.z * 0.45 },
      (car.weapon ? 0.75 : 1.25) + ((rival.slot * 5 + car.slot * 3) % 8) * 0.05,
    );
  }
  const rate = DRIVING.turnRate * Math.min(1, speed / 7);
  let turn = 0,
    lowest = Infinity;
  for (const option of TURNS) {
    let x = position.x,
      z = position.z,
      heading = yaw,
      time = 0,
      cost = Math.abs(option) * 0.15 + (option === Math.sign(car.steering) ? -0.1 : 0);
    for (const moment of LOOK) {
      const dt = moment - time;
      time = moment;
      heading += option * rate * dt;
      x += Math.sin(heading) * speed * dt;
      z += Math.cos(heading) * speed * dt;
      // Nearer trouble matters more: there is still time to correct what is far away.
      cost += danger(arena, x, z, Math.round(moment * PHYSICS_HZ)) * (1.35 - moment * 0.7);
    }
    cost += Math.abs(angleTo(target.x - x, target.z - z, heading)) * 1.7;
    cost += Math.hypot(target.x - x, target.z - z) * 0.1;
    if (cost < lowest) {
      lowest = cost;
      turn = option;
    }
  }
  let fire = false;
  if (car.weapon && arena.tick - arena.goAt > 45 + car.slot * 9)
    for (const rival of rivals) {
      const p = rival.body.translation(),
        dx = p.x - position.x,
        dz = p.z - position.z,
        distance = Math.hypot(dx, dz),
        aim = Math.abs(angleTo(dx, dz, yaw));
      if (rival.invulnerableUntil > arena.tick) continue;
      if (car.weapon === 'rocket' || car.weapon === 'frost')
        fire ||= distance > 4 && distance < 25 && aim < 0.3;
      if (car.weapon === 'mine') fire ||= distance < 13 && aim > 2.2;
      if (car.weapon === 'pulse') fire ||= distance < 5.5;
      if (car.weapon === 'boost')
        fire ||= distance > 4 && distance < 15 && aim < 0.25 && lowest < 8;
    }
  const plate = plateAt(position),
    sinking = !!plate && plate !== 'core' && arena.drops.has(plate.id);
  // Braking helps before a hole, never on a plate that is about to become one.
  return { turn, brake: lowest > 75 && speed > 10 && !sinking, fire };
}
