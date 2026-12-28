import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { before, test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-compat';
import * as T from 'three';
import { addBiome } from '../client/biomes.ts';
import { disposeResources } from '../client/resources.ts';
import { LAKE_LEVEL, VolcanoMountain } from '../client/volcano-mountain.ts';
import { VOLCANO_ISLAND_RADIUS } from '../shared/biome-layout.ts';
import { VOLCANO_FOOT } from '../shared/lava-channels.ts';
import { MAPS } from '../shared/maps.ts';
import { Race, initPhysics } from '../shared/simulation.ts';
import { getTrack } from '../shared/track.ts';

before(initPhysics);

for (const id of ['forest', 'volcano'] as const)
  test(`${id} winds in both directions instead of running along an oval`, () => {
    const track = getTrack(id),
      steps = 600;
    let left = 0,
      right = 0;
    for (let i = 0; i < steps; i++) {
      const a = track.trackAt((i / steps) * track.TRACK_LENGTH).t,
        b = track.trackAt(((i + 1) / steps) * track.TRACK_LENGTH).t;
      const turn = T.MathUtils.radToDeg(Math.asin(T.MathUtils.clamp(a.z * b.x - a.x * b.z, -1, 1)));
      if (turn > 0) left += turn;
      else right -= turn;
    }
    // A plain loop turns 360 degrees in total and never bends the other way.
    assert.ok(left + right > 1100, `total turning ${(left + right).toFixed(0)}`);
    assert.ok(Math.min(left, right) > 360, `counter bends ${Math.min(left, right).toFixed(0)}`);
    for (const gap of track.GAPS) {
      const before = track.trackAt(gap.s - 24).t,
        after = track.trackAt(gap.s + 24).t;
      assert.ok(before.dot(after) > 0.93, 'jumps keep a straight run-up and landing');
    }
  });

test('lava only ever flows downhill, from the crater lake through every jump into the sea', () => {
  const track = getTrack('volcano'),
    mountain = new VolcanoMountain(track);
  assert.equal(mountain.streams.length, track.GAPS.length);
  for (const [index, stream] of mountain.streams.entries()) {
    assert.ok(stream[0].y > LAKE_LEVEL - 1, 'starts at the lake');
    for (let i = 1; i < stream.length; i++) {
      assert.ok(stream[i].y <= stream[i - 1].y + 1e-6, `river ${index} climbs at ${i}`);
      assert.ok(stream[i].p.distanceTo(stream[i - 1].p) < 6, 'no broken reaches');
    }
    const mouth = stream.at(-1)!;
    assert.ok(Math.hypot(mouth.p.x, mouth.p.z) > VOLCANO_ISLAND_RADIUS + 10, 'reaches the ocean');
    const crossing = track.trackAt(track.GAPS[index].s).p;
    assert.ok(stream.some((s) => Math.hypot(s.p.x - crossing.x, s.p.z - crossing.z) < 3));
  }
});

test('the mountain keeps clear of the road and is solid for cars', () => {
  const race = new Race(5, { mapId: 'volcano', lapLimit: 3, winningScore: 10 });
  try {
    const { track } = race,
      center = track.OVERVIEW_CENTER;
    for (let i = 0; i < 400; i++) {
      const at = track.trackAt((i / 400) * track.TRACK_LENGTH);
      assert.ok(Math.hypot(at.p.x - center.x, at.p.z - center.z) - at.width > VOLCANO_FOOT + 12);
    }
    race.world.step();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2,
        away = new T.Vector3(Math.sin(a), 0, Math.cos(a));
      const from = center
        .clone()
        .addScaledVector(away, VOLCANO_FOOT + 6)
        .setY(6);
      const hit = race.world.castRay(new RAPIER.Ray(from, away.clone().negate()), 30, true);
      assert.ok(hit, 'the slope stops a car');
    }
  } finally {
    race.dispose();
  }
});

test('mill wheels span the river and turn with its current', () => {
  const track = getTrack('forest'),
    root = new T.Group();
  const scenery = addBiome(root, track, () => new T.Sprite(new T.SpriteMaterial()))!;
  const wheels = root.getObjectsByProperty('name', 'timber-mill-wheel');
  assert.equal(wheels.length, track.GAPS.length);
  for (const wheel of wheels) {
    const sections = track.biome!.river!.sections;
    const nearest = sections.reduce((best, s) =>
      Math.hypot(s.p.x - wheel.position.x, s.p.z - wheel.position.z) <
      Math.hypot(best.p.x - wheel.position.x, best.p.z - wheel.position.z)
        ? s
        : best,
    );
    const axle = new T.Vector3(1, 0, 0).applyQuaternion(wheel.quaternion);
    assert.ok(Math.abs(axle.dot(nearest.t)) < 0.1, 'the axle crosses the river');
    const rotor = wheel.children[0],
      paddle = rotor.worldToLocal(wheel.localToWorld(new T.Vector3(0, -3.4, 0)));
    const at = (time: number) => {
      scenery.update(time, false);
      root.updateMatrixWorld(true);
      return rotor.localToWorld(paddle.clone());
    };
    scenery.update(0, false);
    root.updateMatrixWorld(true);
    paddle.copy(rotor.worldToLocal(wheel.localToWorld(new T.Vector3(0, -3.4, 0))));
    const moved = at(0.1).sub(at(0));
    assert.ok(moved.dot(nearest.t) > 0.1, 'the lowest paddle moves downstream');
  }
  disposeResources([root]);
});

test('every map has its lobby picture', () => {
  for (const id of Object.keys(MAPS)) assert.ok(existsSync(`public/assets/maps/${id}.webp`), id);
});
