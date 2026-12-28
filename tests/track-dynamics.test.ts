import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { Group, InstancedMesh, Matrix4, Quaternion, Scene, Vector3 } from 'three';
import { effectForEvent } from '../client/audio.ts';
import { DebrisEffects } from '../client/debris.ts';
import { disposeResources } from '../client/resources.ts';
import { SetPieces } from '../client/set-pieces.ts';
import { BREAKABLE_TYPES } from '../shared/breakables.ts';
import { DRIVING } from '../shared/driving.ts';
import type { Car } from '../shared/entities.ts';
import type { MapId } from '../shared/maps.ts';
import { Race, initPhysics } from '../shared/simulation.ts';
import { EVENT_TRIGGER_DISTANCE } from '../shared/track-dynamics.ts';
import {
  EVENT_WARNING_TICKS,
  ROCK_VARIANTS,
  circularDistance,
  eventDangerTicks,
  eventSafeLateral,
  fallingRocks,
  rockfallSafeSide,
  toppleImpactTick,
  topplePose,
  type TrackEventMotion,
} from '../shared/track-events.ts';
import { getTrack } from '../shared/track.ts';
before(initPhysics);

const MAP_IDS = ['desert', 'forest', 'volcano'] as const;
const CAR_WIDTH = 1.6;
function raceOn(mapId: MapId, events = false) {
  const race = new Race(321, { mapId, lapLimit: 9, winningScore: 50 });
  for (let i = 0; i < 3; i++)
    race.addDriver({
      id: 'p' + i,
      name: 'P' + i,
      slot: i,
      bot: false,
      connected: true,
      ready: true,
      wins: 0,
    });
  race.start();
  race.phase = 'racing';
  race.roundStart = race.tick;
  race.dynamics.eventsEnabled = events;
  // Only the first car takes part. The others are parked and exempt from every elimination.
  for (const id of ['p1', 'p2']) {
    const parked = race.cars.get(id)!;
    parked.body.setEnabled(false);
    parked.invulnerableUntil = Infinity;
  }
  return race;
}
function put(race: Race, car: Car, s: number, lateral: number, speed = 0) {
  const at = race.track.trackAt(s),
    p = at.p.clone().addScaledVector(at.n, lateral);
  car.body.setTranslation({ x: p.x, y: race.track.surfaceHeight(p) + 0.69, z: p.z }, true);
  car.body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), at.yaw), true);
  car.body.setLinvel(at.t.clone().multiplyScalar(speed), true);
  car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  car.progress = s;
  car.invulnerableUntil = 0;
  race.cameraProgress = s;
}
/** Hold the car in place, so only the event can change its fate. */
function wait(race: Race, car: Car, ticks: number, s: number, lateral: number) {
  for (let i = 0; i < ticks && car.alive; i++) {
    put(race, car, s, lateral);
    race.step();
  }
}
const siteOf = (race: Race, motion: TrackEventMotion) =>
  race.track.EVENT_SITES.find((site) => site.motion === motion)!;
const speedOf = (car: Car) => Math.hypot(car.body.linvel().x, car.body.linvel().z);

for (const mapId of MAP_IDS) {
  test(`${mapId}: set pieces are plentiful and stay clear of jumps, pickups and the start`, () => {
    const track = getTrack(mapId);
    assert.ok(track.EVENT_SITES.length >= 8);
    assert.ok(track.BREAKABLES.length >= 70);
    assert.ok(track.BREAKABLES.filter((prop) => prop.kind === 'supply').length >= 5);
    assert.deepEqual(
      track.BREAKABLES.map((prop) => prop.id),
      track.BREAKABLES.map((_, i) => i),
    );
    for (const { s } of [...track.EVENT_SITES, ...track.BREAKABLES]) {
      const start = circularDistance(s, 0, track.TRACK_LENGTH);
      assert.ok(start <= -14 || start >= 24, `start grid is free at ${s}`);
      for (const gap of track.GAPS) {
        const d = circularDistance(s, gap.s, track.TRACK_LENGTH);
        assert.ok(d < -30 || d > 22, `jump and landing are free at ${s}`);
      }
    }
    for (const prop of track.BREAKABLES)
      for (const pickup of track.PICKUP_SPAWNS)
        assert.ok(pickup.position.distanceTo(prop.position) > 2.3);
  });
  test(`${mapId}: every event leaves a real driving lane without a solid obstacle in it`, () => {
    const track = getTrack(mapId);
    for (const site of track.EVENT_SITES) {
      if (site.motion === 'roll') {
        assert.ok(!track.hasGuardrail(site.s), 'nothing is crushed against a guardrail');
        continue;
      }
      for (let variant = 0; variant < ROCK_VARIANTS; variant++) {
        const safe = eventSafeLateral(site, variant, 0)!;
        assert.ok(Math.abs(safe) + CAR_WIDTH / 2 < site.width, 'safe lane is on the road');
        if (site.motion === 'topple') {
          const reach = site.length - (site.width + 2.6);
          assert.ok(site.width - reach - site.radius > 4, `${site.kind} leaves four metres`);
          assert.ok(Math.sign(safe) === -site.side);
        } else
          for (const rock of fallingRocks(track, site, variant)) {
            const edge = track.trackAt(track.projectOnTrack(rock.position).s).width;
            const free = edge - (rock.lateral * rockfallSafeSide(variant) + rock.radius);
            assert.ok(free > 4, `rocks leave ${free} m`);
            assert.ok(Math.abs(rock.lateral) < edge, 'rocks land on the road');
          }
        for (const obstacle of track.OBSTACLES)
          if (
            !obstacle.dynamic &&
            Math.abs(circularDistance(site.s, obstacle.s, track.TRACK_LENGTH)) < 18
          )
            assert.ok(
              Math.abs(obstacle.side - safe) > obstacle.size.x / 2 + CAR_WIDTH / 2,
              'an old rock does not plug the safe lane',
            );
      }
    }
  });
  test(`${mapId}: a falling object warns first, crushes only its marked area and then blocks it`, () => {
    const race = raceOn(mapId),
      car = race.cars.get('p0')!,
      site = siteOf(race, 'topple');
    try {
      const danger = site.side * site.width * 0.4,
        safe = eventSafeLateral(site, 0, 0)!;
      assert.ok(race.dynamics.trigger(site.id, 0));
      assert.equal(race.dynamics.trigger(site.id, 0), false, 'a running event cannot restart');
      assert.equal(race.events.at(-1)!.type, 'warning');
      wait(race, car, toppleImpactTick - 1, site.s, danger);
      assert.ok(car.alive, 'nothing is lethal before the impact');
      wait(race, car, 2, site.s, danger);
      assert.equal(car.alive, false);
      assert.ok(race.events.some((event) => event.type === 'impact'));
      const other = race.cars.get('p1')!;
      other.body.setEnabled(true);
      wait(race, other, 40, site.s, safe);
      assert.ok(other.alive, 'the free lane is safe');
      const pose = topplePose(race.track, site, 999);
      assert.ok(pose.position.y < race.track.surfaceHeight(site.base) + 2.6);
      // A slow car is stopped by the trunk.
      put(race, other, site.s - 3.4, danger, 3);
      for (let i = 0; i < 12; i++) race.step();
      assert.equal(race.snapshot('QA').trackEvents![0].destroyed, 0);
      assert.ok(circularDistance(other.progress, site.s, race.track.TRACK_LENGTH) < -1.5);
    } finally {
      race.dispose();
    }
  });
}

for (const boosted of [false, true])
  test(`${boosted ? 'nitro bursts through a trunk at speed' : 'ramming a trunk breaks it for the price of most speed'}`, () => {
    const race = raceOn('forest'),
      car = race.cars.get('p0')!,
      site = siteOf(race, 'topple');
    try {
      race.dynamics.trigger(site.id, 0);
      wait(race, car, toppleImpactTick + 5, site.s - 40, 0);
      put(race, car, site.s - 7, site.side * site.width * 0.4, DRIVING.speed);
      if (boosted) car.boostUntil = race.tick + 75;
      let slowest = Infinity;
      for (let i = 0; i < 16; i++) {
        race.step();
        slowest = Math.min(slowest, speedOf(car));
      }
      assert.equal(race.snapshot('QA').trackEvents![0].destroyed, 1);
      assert.ok(car.alive);
      if (boosted) assert.ok(slowest > DRIVING.speed * 0.9, `slowest ${slowest}`);
      else assert.ok(slowest > 5 && slowest < DRIVING.speed * 0.5, `slowest ${slowest}`);
    } finally {
      race.dispose();
    }
  });
test('a fallen trunk stays intangible around a protected car and never presses it into the road', () => {
  const race = raceOn('forest'),
    car = race.cars.get('p0')!,
    site = siteOf(race, 'topple'),
    danger = site.side * site.width * 0.4;
  try {
    race.dynamics.trigger(site.id, 0);
    for (let i = 0; i < toppleImpactTick + 30; i++) {
      put(race, car, site.s, danger);
      car.invulnerableUntil = race.tick + 10;
      race.step();
      assert.ok(car.alive);
      assert.ok(car.body.translation().y > 0.3, 'not pushed below the road');
      assert.ok(speedOf(car) < 6, 'no explosive separation');
    }
  } finally {
    race.dispose();
  }
});
test('rockets clear a fallen trunk and the props around it', () => {
  const race = raceOn('forest'),
    site = siteOf(race, 'topple');
  try {
    race.dynamics.trigger(site.id, 0);
    for (let i = 0; i <= toppleImpactTick + 2; i++) {
      put(race, race.cars.get('p0')!, site.s - 40, 0);
      race.step();
    }
    race.blast(race.track.trackAt(site.s).p.clone().setY(0.6), 'rocket');
    assert.equal(race.snapshot('QA').trackEvents![0].destroyed, 1);
    const prop = race.track.BREAKABLES[0];
    race.blast(prop.position, 'mine');
    assert.ok(race.snapshot('QA').broken!.includes(prop.id));
  } finally {
    race.dispose();
  }
});
for (const mapId of ['desert', 'volcano'] as const)
  test(`${mapId}: rocks hit one by one, crush on landing and shatter when rammed later`, () => {
    const race = raceOn(mapId),
      car = race.cars.get('p0')!,
      site = siteOf(race, 'fall');
    try {
      race.dynamics.trigger(site.id, 1);
      const rock = fallingRocks(race.track, site, 1)[0];
      const s = race.track.projectOnTrack(rock.position).s;
      wait(race, car, rock.impact - 1, s, rock.lateral);
      assert.ok(car.alive);
      wait(race, car, 2, s, rock.lateral);
      assert.equal(car.alive, false);
      const other = race.cars.get('p1')!;
      other.body.setEnabled(true);
      wait(race, other, eventDangerTicks(site), s - 40, 0);
      put(race, other, s - 5, rock.lateral, DRIVING.speed);
      for (let i = 0; i < 12; i++) race.step();
      assert.ok(other.alive, 'resting rocks slow a car down, they do not eliminate it');
      assert.ok(race.snapshot('QA').trackEvents![0].destroyed & 1);
      const speed = speedOf(other);
      assert.ok(speed > DRIVING.speed * 0.5 && speed < DRIVING.speed * 0.85, `speed ${speed}`);
    } finally {
      race.dispose();
    }
  });
for (const mapId of MAP_IDS)
  if (getTrack(mapId).EVENT_SITES.some((site) => site.motion === 'roll'))
    test(`${mapId}: rolling objects shove cars aside without eliminating or launching them`, () => {
      const race = raceOn(mapId),
        car = race.cars.get('p0')!,
        site = siteOf(race, 'roll');
      try {
        race.dynamics.trigger(site.id, 0);
        put(race, car, site.s, 0);
        const before = race.track.projectOnTrack(car.body.translation()).lateral;
        let highest = 0,
          fastest = 0;
        for (let i = 0; i < eventDangerTicks(site); i++) {
          // Both buttons brake, so only the rolling object moves the car.
          race.input(car.id, { seq: i, left: true, right: true, actionSeq: 0 });
          car.reverseHold = 0;
          car.reversing = false;
          car.invulnerableUntil = 0;
          race.cameraProgress = car.progress;
          race.step();
          const p = car.body.translation();
          highest = Math.max(highest, p.y - race.track.surfaceHeight(p));
          fastest = Math.max(fastest, speedOf(car));
        }
        const after = race.track.projectOnTrack(car.body.translation()).lateral;
        assert.ok(car.alive);
        assert.ok(Math.abs(after - before) > 1.5, `shoved ${after - before} m`);
        assert.ok(highest < 3.2, `peak ${highest}`);
        assert.ok(fastest < 26, `fastest ${fastest}`);
      } finally {
        race.dispose();
      }
    });
test('a fence wall costs the first car speed and leaves an open hole for the next one', () => {
  const race = raceOn('forest'),
    first = race.cars.get('p0')!,
    second = race.cars.get('p1')!;
  try {
    const fence = race.track.BREAKABLES.find(
      (prop) => prop.kind === 'fence' && Math.abs(prop.lateral) < 2,
    )!;
    const run = (car: Car) => {
      car.body.setEnabled(true);
      put(race, car, fence.s - 5, fence.lateral, DRIVING.speed);
      let slowest = Infinity;
      for (let i = 0; i < 14; i++) {
        race.step();
        slowest = Math.min(slowest, speedOf(car));
      }
      return slowest;
    };
    const leader = run(first);
    assert.ok(race.snapshot('QA').broken!.includes(fence.id));
    const smash = race.events.find((event) => event.type === 'smash')!;
    assert.equal(smash.material, 'wood');
    assert.ok(Math.hypot(smash.velocity!.x, smash.velocity!.z) > 10);
    first.body.setEnabled(false);
    const follower = run(second);
    assert.ok(leader > DRIVING.speed * 0.75, `a wall never stops a car: ${leader}`);
    assert.ok(follower > leader + 0.5, `the hole is faster: ${follower} vs ${leader}`);
  } finally {
    race.dispose();
  }
});
test('supply crates arm an empty car and never replace a carried weapon', () => {
  const race = raceOn('volcano'),
    car = race.cars.get('p0')!;
  try {
    const crates = race.track.BREAKABLES.filter((prop) => prop.kind === 'supply');
    put(race, car, crates[0].s - 0.5, crates[0].lateral, 5);
    race.step();
    assert.ok(car.weapon);
    assert.ok(race.events.some((event) => event.type === 'pickup'));
    car.weapon = 'mine';
    put(race, car, crates[1].s - 0.5, crates[1].lateral, 5);
    race.step();
    assert.equal(car.weapon, 'mine');
    assert.equal(race.snapshot('QA').broken!.length >= 2, true);
  } finally {
    race.dispose();
  }
});
test('pause freezes an event, a new lobby restores the whole track', () => {
  const race = raceOn('volcano'),
    car = race.cars.get('p0')!,
    site = siteOf(race, 'fall');
  try {
    race.dynamics.trigger(site.id, 2);
    race.blast(race.track.BREAKABLES[0].position, 'rocket');
    wait(race, car, 90, site.s - 60, 0);
    race.pause();
    const paused = JSON.stringify(race.snapshot('QA'));
    for (let i = 0; i < 100; i++) race.step();
    assert.equal(JSON.stringify(race.snapshot('QA')), paused);
    race.resume();
    race.lobby();
    assert.deepEqual(race.snapshot('QA').trackEvents, []);
    assert.deepEqual(race.snapshot('QA').broken, []);
  } finally {
    race.dispose();
  }
});
for (const mapId of MAP_IDS)
  test(`${mapId}: the director surprises the pack ahead of the leader and repeats per seed`, () => {
    const run = () => {
      const race = new Race(77, { mapId, lapLimit: 3, winningScore: 10 });
      const log: string[] = [];
      try {
        for (let i = 0; i < 4; i++)
          race.addDriver({
            id: 'b' + i,
            name: 'B' + i,
            slot: i,
            bot: true,
            connected: true,
            ready: true,
            wins: 0,
          });
        race.start();
        const seen = new Set<string>();
        for (let i = 0; i < 50 * 40 && race.phase !== 'finished'; i++) {
          race.step();
          for (const event of race.dynamics.active.values()) {
            const key = `${event.id}@${event.tick}`;
            if (seen.has(key)) continue;
            seen.add(key);
            log.push(key + '/' + event.variant);
            const leader = Math.max(
              ...[...race.cars.values()].filter((c) => c.alive).map((c) => c.progress),
            );
            const ahead = circularDistance(event.site.s, leader, race.track.TRACK_LENGTH);
            assert.ok(ahead > EVENT_TRIGGER_DISTANCE.minimum - 2, `${ahead} m ahead`);
            assert.ok(race.tick - race.roundStart >= 100, 'a round starts calmly');
          }
        }
      } finally {
        race.dispose();
      }
      return log;
    };
    const log = run();
    assert.ok(log.length >= 2, `events: ${log.join(' ')}`);
    assert.deepEqual(run(), log);
  });
test('every danger is announced for at least a second', () => {
  for (const ticks of Object.values(EVENT_WARNING_TICKS)) assert.ok(ticks >= 50);
});
for (const mapId of MAP_IDS)
  test(`${mapId}: visuals follow server state, stay within budget and release resources`, () => {
    const track = getTrack(mapId),
      scene = new Scene(),
      parent = new Group();
    scene.add(parent);
    const pieces = new SetPieces(parent, track);
    const kinds = new Set(track.BREAKABLES.map((prop) => prop.kind));
    const meshes = pieces.root.children.filter((child) => child instanceof InstancedMesh);
    assert.equal(meshes.length, kinds.size, 'one instanced draw per kind');
    let triangles = 0;
    pieces.root.traverse((node) => {
      if (node instanceof InstancedMesh)
        triangles += (node.geometry.getAttribute('position').count / 3) * node.count;
    });
    assert.ok(triangles < 40_000, `${triangles} triangles`);
    const prop = track.BREAKABLES[0],
      mesh = meshes.find((item) => item.name === 'breakable-' + prop.kind)!,
      matrix = new Matrix4();
    pieces.setState([], [prop.id]);
    mesh.getMatrixAt(0, matrix);
    assert.equal(matrix.determinant(), 0, 'a smashed prop disappears');
    pieces.setState([], []);
    mesh.getMatrixAt(0, matrix);
    assert.ok(matrix.determinant() > 0.9, 'and returns with the next round');
    const idle = pieces.root.children.length;
    for (const site of track.EVENT_SITES) {
      pieces.setState([{ id: site.id, tick: 100, variant: 3, destroyed: 0 }], []);
      pieces.update(130, false);
      const zones = pieces.root.children.filter(
        (child) => child.name === 'event-danger-zone' && child.visible,
      );
      assert.ok(zones.length >= 1, `${site.kind} marks its danger zone`);
      assert.equal(pieces.warning(130), site.kind);
      pieces.update(100 + eventDangerTicks(site) + 1, false);
      assert.ok(
        !pieces.root.children.some((child) => child.name === 'event-danger-zone' && child.visible),
      );
    }
    pieces.setState([], []);
    assert.equal(pieces.root.children.length, idle, 'finished rockfalls leave no meshes behind');
    disposeResources([parent]);
    pieces.dispose();

    const debris = new DebrisEffects(scene, track),
      objects = scene.children.length;
    for (let i = 0; i < 80; i++) debris.burst({ x: 0, y: 1, z: 0 }, 'wood', 14, 6);
    for (let i = 0; i < 200; i++) debris.update(0.02, i / 50, new Vector3(), true);
    assert.equal(scene.children.length, objects, 'debris is pooled');
    assert.ok(
      Array.from(debris.chunks.instanceMatrix.array).every(Number.isFinite),
      'pooled transforms stay finite',
    );
    debris.destroy();
    assert.equal(scene.children.length, objects - 3);
  });
test('breaking wood and rock sound different', () => {
  const event = { id: 1, tick: 0, position: { x: 0, y: 0, z: 0 } };
  assert.equal(effectForEvent({ ...event, type: 'smash', material: 'wood' }), 'smash');
  assert.equal(effectForEvent({ ...event, type: 'smash', material: 'rock' }), 'smash-rock');
  assert.equal(effectForEvent({ ...event, type: 'warning' }), 'warning');
  for (const type of Object.values(BREAKABLE_TYPES)) assert.ok(type.keep > 0.8 && type.keep < 1);
});
