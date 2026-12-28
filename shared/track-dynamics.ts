import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { Race } from './simulation.ts';
import type { Car } from './entities.ts';
import type { TrackEventState } from './types.ts';
import { BREAKABLE_TYPES, type Breakable, type BreakableMaterial } from './breakables.ts';
import { CAR_MASS, PHYSICS_HZ, PHYSICS_STEP_SECONDS as DT } from './rules.ts';
import { clamp, v3 } from './physics-utils.ts';
import {
  EVENT_WARNING_TICKS,
  ROCK_VARIANTS,
  circularDistance,
  eventDangerTicks,
  eventSafeLateral,
  fallingRocks,
  rollItems,
  rollPose,
  toppleImpactTick,
  topplePose,
  type EventPose,
  type FallingRock,
  type TrackEventKind,
  type TrackEventSite,
} from './track-events.ts';

/** The leader reaches the danger about when it lands, and always sees it coming. */
export const EVENT_TRIGGER_DISTANCE = Object.freeze({ minimum: 46, maximum: 78 });
export const EVENT_CHANCE = 0.8;
const FIRST_EVENT_TICKS = 2 * PHYSICS_HZ;
const EVENT_PAUSE_TICKS = 5 * PHYSICS_HZ;
const EVENT_PAUSE_SPREAD_TICKS = 4 * PHYSICS_HZ;
/** Leftovers are cleared, and smashed props return, only well outside the picture. */
const RESTORE_TICKS = 12 * PHYSICS_HZ;
const RESTORE_BEHIND_METRES = 45;
const RESTORE_AHEAD_METRES = 170;
const ROCK_SPEED_KEPT = 0.6;
const BOOSTED_SPEED_KEPT = 0.9;
/** Ramming a fallen trunk breaks it, but costs far more than driving around it. */
const TRUNK_SPEED_KEPT = 0.35;
const TRUNK_RAM_SPEED = 9;
/** Several props can break on one tick; a wall must never stop a car dead. */
const MINIMUM_TICK_SPEED_KEPT = 0.8;
const BLAST_RADIUS = 6.5;

const REASONS: Record<TrackEventKind, string> = {
  tree: 'drzewo',
  tower: 'wieża ciśnień',
  column: 'bazaltowa kolumna',
  palm: 'palma',
  rockfall: 'spadający głaz',
  lavabombs: 'bomba lawowa',
  logs: 'kłoda',
  boulder: 'głaz',
};
const MATERIALS: Record<TrackEventKind, BreakableMaterial> = {
  tree: 'wood',
  tower: 'wood',
  column: 'rock',
  palm: 'wood',
  rockfall: 'rock',
  lavabombs: 'lava',
  logs: 'wood',
  boulder: 'rock',
};
interface ActiveEvent extends TrackEventState {
  site: TrackEventSite;
  rocks: FallingRock[];
  /** Rocks or trunk that already hit the ground. */
  landed: number;
}

/** Breakable props and random track events. Decides everything on the server. */
export class TrackDynamics {
  /** Prop id to the tick it broke. */
  readonly broken = new Map<number, number>();
  readonly active = new Map<number, ActiveEvent>();
  /** Turned off by driving labs and tests that need an unchanging road. */
  eventsEnabled = true;
  private nextEventAt = 0;
  private readonly offered = new Map<number, number>();
  private readonly bodies = new Map<number, RAPIER.RigidBody[]>();
  private readonly shapes = new Map<number, RAPIER.Shape>();
  private seed: number;

  constructor(private readonly race: Race) {
    // A separate stream: track events never change which weapon a pickup offers.
    this.seed = (race.seed ^ 0x5bd1e995) >>> 0;
    for (const site of race.track.EVENT_SITES) {
      if (site.motion === 'fall') continue;
      const poses =
        site.motion === 'topple'
          ? [topplePose(race.track, site, 0)]
          : rollItems(site).map((item) => rollPose(race.track, site, item, 0));
      this.bodies.set(
        site.id,
        poses.map((pose) => {
          const body = race.world.createRigidBody(
            RAPIER.RigidBodyDesc.kinematicPositionBased()
              .setTranslation(pose.position.x, pose.position.y, pose.position.z)
              .setRotation(pose.rotation),
          );
          const collider =
            site.kind === 'boulder'
              ? RAPIER.ColliderDesc.ball(site.radius)
              : RAPIER.ColliderDesc.cylinder(site.length / 2, site.radius);
          if (site.kind === 'logs')
            collider.setRotation(
              new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2),
            );
          race.world.createCollider(collider.setFriction(0.3).setRestitution(0.1), body);
          return body;
        }),
      );
    }
  }
  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private poses(event: ActiveEvent | TrackEventSite, age: number): EventPose[] {
    const site = 'site' in event ? event.site : event;
    if (site.motion === 'topple') return [topplePose(this.race.track, site, age)];
    return rollItems(site).map((item) => rollPose(this.race.track, site, item, age));
  }

  reset() {
    this.broken.clear();
    for (const id of [...this.active.keys()]) this.clearEvent(id);
    this.offered.clear();
    this.nextEventAt = 0;
  }
  /** Cars never start a round on top of a prop. */
  clearGrid() {
    for (const prop of this.race.track.BREAKABLES)
      if ([...this.race.cars.values()].some((car) => this.near(car, prop.position, 3.2)))
        this.broken.set(prop.id, this.race.tick);
  }
  private near(car: Car, p: Vector3, distance: number) {
    const at = car.body.translation();
    return Math.hypot(at.x - p.x, at.z - p.z) < distance;
  }
  private clearEvent(id: number) {
    const event = this.active.get(id)!;
    this.active.delete(id);
    const bodies = this.bodies.get(id);
    if (!bodies) return;
    for (const [i, pose] of this.poses(event, 0).entries()) {
      bodies[i].setTranslation(pose.position, true);
      bodies[i].setRotation(pose.rotation, true);
      bodies[i].setNextKinematicTranslation(pose.position);
      bodies[i].setNextKinematicRotation(pose.rotation);
      bodies[i].collider(0).setEnabled(true);
    }
  }

  trigger(id: number, variant = Math.floor(this.random() * ROCK_VARIANTS)) {
    const { race } = this,
      site = race.track.EVENT_SITES.find((item) => item.id === id);
    if (!site || this.active.has(id)) return false;
    this.active.set(id, {
      id,
      tick: race.tick,
      variant,
      destroyed: 0,
      site,
      rocks: site.motion === 'fall' ? fallingRocks(race.track, site, variant) : [],
      landed: 0,
    });
    race.emit('warning', race.track.trackAt(site.s).p);
    return true;
  }
  /** Each approach offers a site once, so players can never be sure what this lap brings. */
  private direct(leader: number) {
    const { race } = this,
      length = race.track.TRACK_LENGTH;
    if (!this.eventsEnabled || !Number.isFinite(leader)) return;
    // The countdown also passes ticks, so count the calm start from the actual green light.
    if (race.tick < Math.max(this.nextEventAt, race.roundStart + FIRST_EVENT_TICKS)) return;
    for (const site of race.track.EVENT_SITES) {
      if (this.active.has(site.id)) continue;
      const ahead = circularDistance(site.s, leader, length);
      if (ahead < EVENT_TRIGGER_DISTANCE.minimum || ahead > EVENT_TRIGGER_DISTANCE.maximum)
        continue;
      const pass = Math.round((leader + ahead - site.s) / length);
      if (this.offered.get(site.id) === pass) continue;
      this.offered.set(site.id, pass);
      if (this.random() >= EVENT_CHANCE) continue;
      this.trigger(site.id);
      this.nextEventAt =
        race.tick + EVENT_PAUSE_TICKS + Math.floor(this.random() * EVENT_PAUSE_SPREAD_TICKS);
      return;
    }
  }
  private restoreOutOfSight() {
    const { race } = this;
    const hidden = (s: number) => {
      const d = circularDistance(s, race.cameraProgress, race.track.TRACK_LENGTH);
      return d < -RESTORE_BEHIND_METRES || d > RESTORE_AHEAD_METRES;
    };
    for (const event of [...this.active.values()])
      if (
        race.tick - event.tick > eventDangerTicks(event.site) + RESTORE_TICKS &&
        hidden(event.site.s)
      )
        this.clearEvent(event.id);
    for (const [id, tick] of this.broken)
      if (race.tick - tick > RESTORE_TICKS && hidden(race.track.BREAKABLES[id].s))
        this.broken.delete(id);
  }

  /** Before the physics step: start events and move their kinematic bodies. */
  beforeStep(leader = NaN) {
    const { race } = this;
    this.direct(leader);
    for (const event of this.active.values()) {
      const bodies = this.bodies.get(event.id);
      if (!bodies) continue;
      const age = race.tick - event.tick;
      for (const [i, pose] of this.poses(event, age).entries()) {
        const body = bodies[i],
          collider = body.collider(0);
        body.setNextKinematicTranslation(pose.position);
        body.setNextKinematicRotation(pose.rotation);
        if (event.destroyed & (1 << i)) {
          collider.setEnabled(false);
          continue;
        }
        // A toppling trunk would push cars through the ground. It turns solid once it lies
        // still and nobody is inside it.
        if (event.site.motion === 'topple' && age > EVENT_WARNING_TICKS.topple)
          collider.setEnabled(
            age > toppleImpactTick &&
              (collider.isEnabled() ||
                !this.touching(event.site, pose, 0.1).some((car) => car.alive)),
          );
        if (collider.isEnabled() && (event.site.motion === 'roll' || age > toppleImpactTick))
          this.ram(event, i, pose);
      }
    }
  }
  private shape(site: TrackEventSite, margin: number): RAPIER.Shape {
    const key = site.id * 100 + Math.round(margin * 10);
    let shape = this.shapes.get(key);
    if (!shape) {
      shape =
        site.kind === 'boulder'
          ? new RAPIER.Ball(site.radius + margin)
          : new RAPIER.Cylinder(site.length / 2, site.radius + margin);
      this.shapes.set(key, shape);
    }
    return shape;
  }
  private touching(site: TrackEventSite, pose: EventPose, margin: number, lookahead = 0) {
    const rotation =
      site.kind === 'logs'
        ? pose.rotation
            .clone()
            .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2))
        : pose.rotation;
    return [...this.race.cars.values()].filter((car) => {
      if (!car.body.isEnabled()) return false;
      const velocity = car.body.linvel();
      const position = {
        x: pose.position.x - velocity.x * lookahead,
        y: pose.position.y,
        z: pose.position.z - velocity.z * lookahead,
      };
      return car.body.collider(0).intersectsShape(this.shape(site, margin), position, rotation);
    });
  }
  /** Nitro bursts through anything; an ordinary car only smashes a trunk that lies still. */
  private ram(event: ActiveEvent, index: number, pose: EventPose) {
    const { race } = this;
    for (const car of this.touching(event.site, pose, 0.2, DT * 2)) {
      if (!car.alive) continue;
      const boosted = car.boostUntil > race.tick && car.frostUntil <= race.tick;
      if (!boosted) {
        if (event.site.motion !== 'topple') continue;
        const velocity = car.body.linvel(),
          along = race.track.trackAt(event.site.s).t;
        if (Math.abs(velocity.x * along.x + velocity.z * along.z) < TRUNK_RAM_SPEED) continue;
      }
      this.destroy(event, index, car.body.translation(), car);
      this.slow(car, boosted ? BOOSTED_SPEED_KEPT : TRUNK_SPEED_KEPT);
      return;
    }
  }
  private slow(car: Car, keep: number) {
    const velocity = car.body.linvel();
    car.body.setLinvel({ x: velocity.x * keep, y: velocity.y, z: velocity.z * keep }, true);
  }
  private destroy(
    event: ActiveEvent,
    index: number,
    position: { x: number; y: number; z: number },
    car?: Car,
  ) {
    event.destroyed |= 1 << index;
    this.bodies.get(event.id)?.[index].collider(0).setEnabled(false);
    this.smash(position, MATERIALS[event.site.kind], 1, car);
  }
  private smash(
    position: { x: number; y: number; z: number },
    material: BreakableMaterial,
    strength: number,
    car?: Car,
  ) {
    const event = this.race.emit('smash', position, undefined, undefined, undefined, strength);
    event.material = material;
    if (car) event.velocity = { ...car.body.linvel() };
  }

  /** After the physics step: impacts, crushed cars, broken props and restocking. */
  afterStep(lethal: boolean) {
    const { race } = this;
    for (const event of this.active.values()) {
      const age = race.tick - event.tick;
      if (event.site.motion === 'topple') {
        if (age >= toppleImpactTick && !(event.landed & 1)) {
          event.landed |= 1;
          this.toppleImpact(event, topplePose(race.track, event.site, toppleImpactTick), lethal);
        }
      } else if (event.site.motion === 'fall') this.rocks(event, age, lethal);
    }
    if (!lethal) return;
    this.breakProps();
    this.restoreOutOfSight();
  }
  private impact(event: ActiveEvent, position: Vector3, strength: number) {
    this.race.emit('impact', position, undefined, undefined, undefined, strength).material =
      MATERIALS[event.site.kind];
  }
  private crush(car: Car, from: Vector3, kind: TrackEventKind) {
    const { race } = this;
    if (!car.alive || car.invulnerableUntil > race.tick || race.pendingDeaths.has(car.id)) return;
    const away = v3(car.body.translation()).sub(from).setY(0);
    if (away.lengthSq() < 0.01) away.copy(race.track.trackAt(car.progress).t);
    away.normalize();
    car.wreckUntil = race.tick + 70;
    car.body.setEnabledRotations(true, true, true, true);
    car.body.applyImpulse(
      { x: away.x * CAR_MASS * 6, y: CAR_MASS * 8, z: away.z * CAR_MASS * 6 },
      true,
    );
    car.body.applyTorqueImpulse(
      { x: away.z * CAR_MASS * 1.6, y: CAR_MASS * 0.5, z: -away.x * CAR_MASS * 1.6 },
      true,
    );
    car.hitUntil = race.tick + 30;
    race.eliminate(car.id, REASONS[kind]);
    race.emit('explosion', car.body.translation(), undefined, '#ffad5b', undefined, 0.5);
  }
  private toppleImpact(event: ActiveEvent, pose: EventPose, lethal: boolean) {
    const { race } = this,
      { site } = event;
    this.impact(event, race.track.trackAt(site.s).p, 1);
    if (lethal)
      for (const car of this.touching(site, pose, 0.3)) this.crush(car, pose.position, site.kind);
    const up = new Vector3(0, 1, 0).applyQuaternion(pose.rotation);
    for (const prop of race.track.BREAKABLES) {
      const along = clamp(
        prop.position.clone().sub(pose.position).dot(up),
        -site.length / 2,
        site.length / 2,
      );
      const nearest = pose.position.clone().addScaledVector(up, along);
      if (Math.hypot(nearest.x - prop.position.x, nearest.z - prop.position.z) < site.radius + 1)
        this.break(prop);
    }
  }
  private rocks(event: ActiveEvent, age: number, lethal: boolean) {
    const { race } = this;
    for (const [i, rock] of event.rocks.entries()) {
      const bit = 1 << i;
      if (age < rock.impact || event.destroyed & bit) continue;
      const first = !(event.landed & bit);
      event.landed |= bit;
      if (first) {
        this.impact(event, rock.position, 0.7);
        for (const prop of race.track.BREAKABLES)
          if (prop.position.distanceTo(rock.position) < rock.radius + 1) this.break(prop);
      }
      if (!lethal) continue;
      const shape = new RAPIER.Ball(rock.radius * (first ? 1.1 : 0.9));
      for (const car of race.cars.values()) {
        if (!car.alive || !car.body.isEnabled() || !this.near(car, rock.position, 5)) continue;
        if (!car.body.collider(0).intersectsShape(shape, rock.position, new Quaternion())) continue;
        if (first) {
          this.crush(car, rock.position, event.site.kind);
          continue;
        }
        const boosted = car.boostUntil > race.tick && car.frostUntil <= race.tick;
        this.destroy(event, i, rock.position, car);
        this.slow(car, boosted ? BOOSTED_SPEED_KEPT : ROCK_SPEED_KEPT);
        break;
      }
    }
  }
  private break(prop: Breakable, car?: Car) {
    if (this.broken.has(prop.id)) return;
    this.broken.set(prop.id, this.race.tick);
    const { size, material } = BREAKABLE_TYPES[prop.kind];
    this.smash(
      { ...prop.position, y: prop.position.y + size[1] / 2 },
      material,
      size[2] > 1 ? 0.6 : 0.4,
      car,
    );
  }
  private breakProps() {
    const { race } = this,
      { BREAKABLES } = race.track;
    const kept = new Map<Car, number>();
    for (const prop of BREAKABLES) {
      if (this.broken.has(prop.id)) continue;
      const type = BREAKABLE_TYPES[prop.kind];
      for (const shot of race.shots)
        if (
          shot.kind !== 'mine' &&
          Math.hypot(shot.position.x - prop.position.x, shot.position.z - prop.position.z) <
            type.size[0] / 2 &&
          shot.position.y < prop.position.y + type.size[1] + 0.3
        )
          this.break(prop);
      if (this.broken.has(prop.id)) continue;
      for (const car of race.cars.values()) {
        if (!car.body.isEnabled() || !this.near(car, prop.position, 4)) continue;
        const shape = new RAPIER.Cuboid(type.size[0] / 2, type.size[1] / 2, type.size[2] / 2);
        const position = { ...prop.position, y: prop.position.y + type.size[1] / 2 };
        const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), prop.yaw);
        if (!car.body.collider(0).intersectsShape(shape, position, rotation)) continue;
        this.break(prop, car);
        if (!car.alive) break;
        if (car.boostUntil <= race.tick) kept.set(car, (kept.get(car) ?? 1) * type.keep);
        if (prop.kind === 'supply') race.grantWeapon(car, prop.position);
        break;
      }
    }
    for (const [car, keep] of kept) this.slow(car, Math.max(MINIMUM_TICK_SPEED_KEPT, keep));
  }
  /** Rockets and mines clear props, rubble and even a fallen trunk. */
  blast(origin: Vector3) {
    const { race } = this;
    for (const prop of race.track.BREAKABLES)
      if (!this.broken.has(prop.id) && prop.position.distanceTo(origin) < BLAST_RADIUS)
        this.break(prop);
    for (const event of this.active.values()) {
      const age = race.tick - event.tick;
      if (event.site.motion === 'fall') {
        for (const [i, rock] of event.rocks.entries())
          if (
            event.landed & (1 << i) &&
            !(event.destroyed & (1 << i)) &&
            rock.position.distanceTo(origin) < BLAST_RADIUS
          )
            this.destroy(event, i, rock.position);
        continue;
      }
      if (event.site.motion === 'topple' && !event.landed) continue;
      for (const [i, pose] of this.poses(event, age).entries()) {
        if (event.destroyed & (1 << i)) continue;
        const axis = new Vector3(0, 1, 0).applyQuaternion(pose.rotation);
        const reach = event.site.motion === 'topple' ? event.site.length / 2 : 0;
        const nearest = pose.position
          .clone()
          .addScaledVector(axis, clamp(origin.clone().sub(pose.position).dot(axis), -reach, reach));
        if (nearest.distanceTo(origin) < 4.5) this.destroy(event, i, nearest);
      }
    }
  }
  /** Bots read the warning and move over, and steer past solid obstacles. Human steering is never touched. */
  botLane(s: number, lane: number) {
    const { race } = this;
    for (const event of this.active.values()) {
      const ahead = circularDistance(event.site.s, s, race.track.TRACK_LENGTH);
      const reach = event.site.motion === 'fall' ? 12 : 3;
      if (ahead < -reach || ahead > 34 + reach) continue;
      const safe = eventSafeLateral(event.site, event.variant, event.destroyed);
      if (safe !== null) lane = safe;
    }
    for (const obstacle of race.track.OBSTACLES) {
      if (obstacle.dynamic) continue;
      const ahead = circularDistance(obstacle.s, s, race.track.TRACK_LENGTH);
      const room = obstacle.size.x / 2 + 1.4;
      if (ahead > -2 && ahead < 22 && Math.abs(lane - obstacle.side) < room)
        lane = obstacle.side - Math.sign(obstacle.side) * room;
    }
    return lane;
  }
  snapshot() {
    return {
      trackEvents: [...this.active.values()].map(({ id, tick, variant, destroyed }) => ({
        id,
        tick,
        variant,
        destroyed,
      })),
      broken: [...this.broken.keys()],
    };
  }
}
