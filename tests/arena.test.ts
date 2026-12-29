import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BARREL,
  PLATE_WARNING,
  SAW,
  STAMP,
  SUPPLY,
  SWEEPER,
  arenaAlert,
  plateSolid,
  sawPosition,
  stampEnd,
  stampHeight,
  stampImpact,
  sweeperPose,
  type ArenaHazard,
} from '../shared/arena-hazards.ts';
import {
  ARENA_PICKUPS,
  ARENA_RADIUS,
  BUMPERS,
  HUB,
  PADS,
  PLATES,
  RINGS,
  SLAG_Y,
  plateAt,
  spawnPose,
} from '../shared/arena-layout.ts';
import { ARENA_RULES, Arena } from '../shared/arena.ts';
import { createMatch } from '../shared/create-match.ts';
import { DEFAULT_SETTINGS } from '../shared/maps.ts';
import { PHYSICS_HZ } from '../shared/rules.ts';
import { Race, initPhysics } from '../shared/simulation.ts';

await initPhysics();

/** A started arena without surprises, so a test stages exactly what it wants to see. */
function arena({ drivers = 2, bots = false, quiet = true, rounds = 2, seed = 7 } = {}) {
  const match = new Arena(seed, { ...DEFAULT_SETTINGS, mode: 'arena', rounds });
  match.hazardsEnabled = !quiet;
  for (let slot = 0; slot < drivers; slot++)
    match.addDriver({
      id: 'p' + slot,
      name: 'Driver ' + slot,
      slot,
      bot: bots,
      connected: true,
      ready: true,
      wins: 0,
    });
  match.start();
  run(match, () => match.phase === 'racing', 400);
  return match;
}
function run(match: Arena, until: () => boolean, limit: number) {
  for (let i = 0; i < limit && !until(); i++) match.step();
  assert.ok(until(), `reached within ${limit} ticks`);
}
/** Puts a car at a point, standing still. */
function place(match: Arena, id: string, x: number, z: number, y = 0.7) {
  const car = match.cars.get(id)!;
  car.body.setTranslation({ x, y, z }, true);
  car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  car.invulnerableUntil = 0;
  return car;
}
/** Throttle is automatic and braking ends in reverse, so waiting cars are held in place. */
function hold(match: Arena, spots: Record<string, [number, number]>, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    for (const [id, [x, z]] of Object.entries(spots))
      if (match.cars.get(id)!.alive) place(match, id, x, z);
    match.step();
  }
}

test('the floor is one closed disc and everything on it stands on a plate', () => {
  assert.equal(PLATES.length, RINGS.length * 12);
  assert.equal(plateAt({ x: 0, z: 0 }), 'core');
  assert.equal(plateAt({ x: 0, z: ARENA_RADIUS + 1 }), null);
  for (const plate of PLATES) {
    const found = plateAt(plate.center);
    assert.ok(found && found !== 'core');
    assert.equal(found.id, plate.id);
  }
  for (const spot of [...PADS, ...BUMPERS]) assert.ok(plateAt(spot));
  for (const pickup of ARENA_PICKUPS) {
    const under = plateAt(pickup.position);
    assert.ok(under && under !== 'core');
    assert.equal(under.id, pickup.plate);
  }
  const spawns = Array.from({ length: 8 }, (_, slot) => spawnPose(slot).position);
  for (const [i, a] of spawns.entries()) {
    assert.ok(plateAt(a));
    for (const b of spawns.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 8);
    for (const thing of [...PADS, ...BUMPERS])
      assert.ok(Math.hypot(a.x - thing.x, a.z - thing.z) > 4, 'nobody starts inside an obstacle');
  }
});

test('hazards warn first and end on their own', () => {
  assert.equal(stampHeight(STAMP.warning - 1), null);
  assert.equal(stampHeight(stampImpact), 0);
  assert.equal(stampHeight(stampEnd), null);
  const saw: ArenaHazard = { id: 1, kind: 'saw', tick: 0, x: 0, z: 0, angle: 0 };
  assert.equal(sawPosition(saw, SAW.warning - 1), null);
  assert.ok(sawPosition(saw, SAW.warning)!.y < -2, 'the blade starts below the floor');
  assert.equal(sweeperPose({ angle: 1, x: 0 }, SWEEPER.warning - 1).solid, false);
  assert.equal(sweeperPose({ angle: 1, x: 0 }, SWEEPER.warning).solid, true);
  assert.equal(plateSolid([3, 100, 200], 99), true);
  assert.equal(plateSolid([3, 100, 200], 100), false);
  assert.equal(plateSolid([3, 100, 200], 200), true);
  assert.equal(plateSolid([3, 100, 0], 9000), false, 'a fallen ring never comes back');
});

test('settings decide which match a room gets', () => {
  assert.ok(createMatch(1) instanceof Race);
  assert.ok(createMatch(1, DEFAULT_SETTINGS) instanceof Race);
  assert.ok(createMatch(1, { ...DEFAULT_SETTINGS, mode: 'arena' }) instanceof Arena);
});

test('the last car takes the round and the match ends after the chosen number of rounds', () => {
  const match = arena({ rounds: 2 });
  place(match, 'p1', 0, ARENA_RADIUS + 4, -1);
  run(match, () => match.phase === 'segment', 60);
  assert.equal(match.cars.get('p0')!.score, ARENA_RULES.survivorPoints);
  assert.equal(match.cars.get('p1')!.score, 0, 'nobody gets a point for an accident');
  run(match, () => match.phase === 'racing', 600);
  assert.equal(match.round, 2);
  assert.ok(match.tick < match.goAt, 'a new round starts with the drop-in');
  assert.ok([...match.cars.values()].every((car) => car.alive && car.roundPoints === 0));
  run(match, () => match.tick >= match.goAt, 200);
  place(match, 'p1', 0, ARENA_RADIUS + 4, -1);
  run(match, () => match.phase === 'finished', 60);
  assert.deepEqual(
    match.results.map(({ id, place: rank, score }) => [id, rank, score]),
    [
      ['p0', 1, 4],
      ['p1', 2, 0],
    ],
  );
});

test('a shove counts as a knockout only while it is fresh', () => {
  const fresh = arena({ drivers: 3 });
  fresh.credit('p1', 'p0');
  place(fresh, 'p1', 0, ARENA_RADIUS + 4, -1);
  run(fresh, () => !fresh.cars.get('p1')!.alive, 60);
  assert.equal(fresh.cars.get('p0')!.kos, 1);
  assert.equal(fresh.cars.get('p0')!.score, ARENA_RULES.knockoutPoints);
  const event = fresh.snapshot('T').events.find((e) => e.type === 'elimination')!;
  assert.deepEqual([event.victimId, event.byId, event.cause], ['p1', 'p0', 'przepaść']);

  const stale = arena({ drivers: 3 });
  stale.credit('p1', 'p0');
  for (let i = 0; i <= ARENA_RULES.creditTicks; i++) stale.step();
  place(stale, 'p1', 0, ARENA_RADIUS + 4, -1);
  run(stale, () => !stale.cars.get('p1')!.alive, 60);
  assert.equal(stale.cars.get('p0')!.score, 0);
});

test('ramming throws the slower car and credits the faster one', () => {
  const match = arena({ drivers: 3 });
  place(match, 'p2', -20, -8);
  const victim = place(match, 'p1', 8, 20),
    attacker = place(match, 'p0', 1, 20);
  attacker.body.setRotation({ x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, true);
  attacker.body.setLinvel({ x: 22, y: 0, z: 0 }, true);
  const from = victim.body.translation().x;
  run(match, () => match.events.some((e) => e.type === 'collision' && e.text === 'ram'), 60);
  for (let i = 0; i < 12; i++) match.step();
  assert.ok(victim.body.translation().x > from + 1.5);
  match.eliminate('p1', 'przepaść');
  match.step();
  assert.equal(attacker.kos, 1);
});

const SPOTS: Record<string, [number, number]> = { p0: [0, 20], p1: [20, 0], p2: [-20, 0] };

test('a stamp flattens what stands under it and spares a car that moved away', () => {
  const match = arena({ drivers: 3 });
  match.hazards.push({ id: 900, kind: 'stamp', tick: match.tick, x: 0, z: 20, angle: 0 });
  hold(match, SPOTS, stampImpact - 1);
  assert.equal(match.cars.get('p0')!.alive, true, 'the target alone does no harm');
  hold(match, SPOTS, 4);
  assert.equal(match.cars.get('p0')!.alive, false);
  assert.equal(match.cars.get('p1')!.alive, true);
  assert.equal(match.snapshot('T').cars.find((c) => c.id === 'p0')!.flattened, true);
});

test('the saw cuts its lane and nothing beside it', () => {
  const match = arena({ drivers: 3 });
  match.hazards.push({ id: 901, kind: 'saw', tick: match.tick, x: 0, z: 0, angle: 0 });
  hold(match, { ...SPOTS, p1: [9, 20] }, SAW.warning - 1);
  assert.equal(match.cars.get('p0')!.alive, true, 'the glowing lane alone does no harm');
  hold(match, { ...SPOTS, p1: [9, 20] }, 200);
  assert.equal(match.cars.get('p0')!.alive, false);
  assert.equal(match.cars.get('p1')!.alive, true);
});

test('the supply crate holds three rockets and they are used one by one', () => {
  const match = arena({ drivers: 3 }),
    car = match.cars.get('p0')!;
  match.hazards.push({ id: 902, kind: 'supply', tick: match.tick, x: 0, z: 20, angle: 0 });
  hold(match, SPOTS, SUPPLY.fall - 1);
  assert.equal(car.weapon, null);
  hold(match, SPOTS, 3);
  assert.deepEqual([car.weapon, car.ammo], ['rocket', ARENA_RULES.supplyRockets]);
  const left: number[] = [];
  for (let shot = 1; shot <= 3; shot++) {
    car.input = { ...car.input, actionSeq: car.input.actionSeq + 1 };
    car.lastInputTick = match.tick;
    hold(match, SPOTS, 60);
    left.push(car.weapon ? (car.ammo ?? 1) : 0);
  }
  assert.deepEqual(left, [2, 1, 0]);
});

test('a kicked barrel flies off with a burning fuse and explodes', () => {
  const match = arena({ drivers: 2, quiet: false });
  match.hazardsEnabled = false;
  const barrel = match.barrels[0],
    at = barrel.body.translation(),
    car = place(match, 'p0', at.x - 4, at.z);
  car.body.setRotation({ x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, true);
  car.body.setLinvel({ x: 20, y: 0, z: 0 }, true);
  run(match, () => barrel.fuse > 0, 40);
  assert.equal(barrel.by, 'p0');
  run(match, () => !match.barrels.includes(barrel), BARREL.fuse + 5);
  assert.ok(match.events.some((event) => event.type === 'explosion'));
});

test('a barrel may sink into the slag in the same step as another one explodes', () => {
  const match = arena({ drivers: 2, quiet: false });
  match.hazardsEnabled = false;
  const [sinking, exploding, bystander] = match.barrels;
  sinking.body.setTranslation({ x: 0, y: SLAG_Y - 1, z: 40 }, true);
  exploding.fuse = match.tick + 1;
  match.step();
  assert.ok(!match.barrels.includes(sinking) && !match.barrels.includes(exploding));
  assert.ok(match.barrels.includes(bystander));
});

test('rings fall from the outside in after a warning, and the middle stays', () => {
  const match = arena({ drivers: 4 });
  match.nextCollapse = match.tick + PLATE_WARNING + 2;
  const outer = PLATES.find((plate) => plate.ring === 2)!;
  const spots: Record<string, [number, number]> = {
    p0: [6, 6],
    p1: [-6, 6],
    p2: [6, -6],
    p3: [-6, -6],
  };
  hold(match, spots, 3);
  assert.equal(match.drops.size, 12);
  assert.equal(match.floorAt(outer.center), true, 'blinking plates still carry a car');
  assert.equal(match.floorAt(outer.center, PLATE_WARNING + 80), false);
  assert.equal(arenaAlert(match.snapshot('T').arena!, match.tick), 'ring');
  hold(match, spots, PLATE_WARNING + 80);
  assert.equal(match.ringsLeft, 2);
  assert.ok(PLATES.filter((p) => p.ring === 2).every((p) => !match.floorAt(p.center)));
  assert.ok(PLATES.filter((p) => p.ring < 2).every((p) => match.floorAt(p.center)));
  assert.equal(match.floorAt({ x: 0, z: HUB.radius + 3 }), true);
});

test('eight cars rushing to the middle all survive the first seconds', () => {
  // Four barrels once stood on the way from the start to the middle and ended a round in a second.
  for (const seed of [1, 2, 3]) {
    const match = arena({ drivers: 8, quiet: false, seed });
    while (match.tick < match.goAt + 3 * PHYSICS_HZ) match.step();
    assert.equal([...match.cars.values()].filter((car) => car.alive).length, 8);
    assert.equal(match.phase, 'racing');
  }
});

test('bot matches always finish, stay finite and are decided by fighting', () => {
  let knockouts = 0,
    wrecks = 0;
  for (const seed of [3, 11]) {
    const match = arena({ drivers: 8, bots: true, quiet: false, rounds: 3, seed });
    const seen = new Set<number>();
    const longest = (48 + ARENA_RULES.overtime + 15) * PHYSICS_HZ * 3;
    for (let i = 0; i < longest && match.phase !== 'finished'; i++) {
      match.step();
      for (const event of match.events)
        if (event.type === 'elimination' && !seen.has(event.id)) {
          seen.add(event.id);
          wrecks++;
          if (event.byId) knockouts++;
        }
      for (const car of match.cars.values()) {
        const p = car.body.translation();
        assert.ok(Number.isFinite(p.x + p.y + p.z));
      }
    }
    assert.equal(match.phase, 'finished');
    assert.equal(match.results.length, 8);
    const scores = match.results.map((r) => r.score);
    assert.deepEqual(
      scores,
      [...scores].sort((a, b) => b - a),
    );
  }
  assert.ok(knockouts / wrecks > 0.4, `${knockouts} of ${wrecks} wrecks were somebody’s work`);
});
