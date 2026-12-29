import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { arenaBot } from './arena-bot.ts';
import {
  BARREL,
  PLATE_RETURN,
  PLATE_WARNING,
  SAW,
  STAMP,
  SUPPLY,
  SWEEPER,
  plateSolid,
  sawEnd,
  sawPosition,
  stampEnd,
  stampHeight,
  stampImpact,
  supplyEnd,
  sweeperEnd,
  sweeperPose,
  type ArenaHazard,
  type HazardKind,
  type PlateDrop,
} from './arena-hazards.ts';
import {
  ARENA_PICKUPS,
  ARENA_SIDES,
  BUMPER,
  BUMPERS,
  HUB,
  PADS,
  PAD_RADIUS,
  PLATES,
  PLATE_THICKNESS,
  RINGS,
  SLAG_Y,
  floorRadius,
  plateAt,
  polar,
  sectorAngle,
  spawnPose,
  CORE_RADIUS,
} from './arena-layout.ts';
import type { Car, Shot } from './entities.ts';
import { DEFAULT_SETTINGS, arenaRounds, type RaceSettings } from './maps.ts';
import { Match } from './match.ts';
import { bodyYaw, clamp, v3 } from './physics-utils.ts';
import {
  CAR_MASS as MASS,
  COUNTDOWN_TICKS,
  FINAL_RESULTS_TICKS,
  PHYSICS_HZ,
  PHYSICS_STEP_SECONDS as DT,
  PICKUP_RADIUS,
  PICKUP_RESPAWN_TICKS,
  ROUND_SUMMARY_TICKS,
  SUMMARY_DELAY_TICKS,
} from './rules.ts';
import { COLORS, type Snapshot, type Vec } from './types.ts';
import { updateNitroExhaust } from './weapons.ts';

const seconds = (value: number) => Math.round(value * PHYSICS_HZ);
export const ARENA_RULES = Object.freeze({
  knockoutPoints: 1,
  survivorPoints: 2,
  /** A shove still counts as a knockout this long after the last touch. */
  creditTicks: seconds(4),
  dropInTicks: seconds(1.7),
  dropInHeight: 9,
  /** Nobody can be knocked out right after the start. */
  graceTicks: seconds(2),
  firstHazard: seconds(4.5),
  supplyRockets: 3,
  /** Rings start to fall at these moments; small groups get a shorter round. */
  collapse: { full: [18, 33, 48], small: [15, 28, 40] },
  overtime: 25,
  ramSpeed: 7,
});
const PICKUP_SHAPE = new RAPIER.Ball(PICKUP_RADIUS);
const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };
const UP = new Vector3(0, 1, 0);
/** Upward speed of a jump pad: about 0.8 s in the air. */
const PAD_LIFT = 12;
/** Relative odds of the director's next surprise. */
const ODDS: Record<HazardKind | 'plates' | 'barrels', number> = {
  stamp: 3.2,
  saw: 2.2,
  sweeper: 1.3,
  plates: 1.4,
  barrels: 1.3,
  supply: 1.1,
};
type Surprise = keyof typeof ODDS;
interface Barrel {
  id: number;
  body: RAPIER.RigidBody;
  fuse: number;
  by?: string;
}

/** Crusher Coliseum: last car standing on a floor that falls apart. Server-authoritative. */
export class Arena extends Match {
  readonly drops = new Map<number, PlateDrop>();
  hazards: ArenaHazard[] = [];
  barrels: Barrel[] = [];
  /** Turned off by tests that need no surprises. The rings still fall on schedule. */
  hazardsEnabled = true;
  goAt = 0;
  ringsLeft: number = RINGS.length;
  nextCollapse = 0;
  readonly pickupUntil: number[] = ARENA_PICKUPS.map(() => 0);
  protected override readonly startingScore = 0;
  private readonly plateBodies: RAPIER.RigidBody[] = [];
  private readonly bumperColliders: RAPIER.Collider[] = [];
  private readonly stamps: RAPIER.RigidBody[] = [];
  private readonly sweeper: RAPIER.RigidBody;
  private readonly lastHit = new Map<string, { by: string; tick: number }>();
  private readonly padUntil = new Map<string, number>();
  private readonly ramUntil = new Map<string, number>();
  private nextSurprise = 0;
  private lastSurprise: Surprise | null = null;
  private hazardSeed: number;

  constructor(seed = 12345, settings: RaceSettings = { ...DEFAULT_SETTINGS, mode: 'arena' }) {
    super(seed, settings);
    // A separate stream: surprises never change which weapon a pickup offers.
    this.hazardSeed = (seed ^ 0x2f6e2b1d) >>> 0;
    const floor = (collider: RAPIER.ColliderDesc) =>
      collider.setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    const prism = (corners: readonly { x: number; z: number }[]) =>
      floor(
        RAPIER.ColliderDesc.convexHull(
          new Float32Array(corners.flatMap(({ x, z }) => [x, 0, z, x, -PLATE_THICKNESS, z])),
        )!,
      );
    this.world.createCollider(
      prism(
        Array.from({ length: ARENA_SIDES }, (_, i) => polar(CORE_RADIUS, sectorAngle(i + 0.5))),
      ),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(HUB.height / 2, HUB.radius)
        .setTranslation(0, HUB.height / 2, 0)
        .setFriction(0.05)
        .setRestitution(0.5),
    );
    for (const plate of PLATES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      this.world.createCollider(prism(plate.corners), body);
      if (plate.ring === RINGS.length - 1 && !plate.gate) {
        const [, , a, b] = plate.corners,
          yaw = sectorAngle(plate.sector);
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(Math.hypot(a.x - b.x, a.z - b.z) / 2, 0.55, 0.28)
            .setTranslation(
              (a.x + b.x) / 2 - Math.sin(yaw) * 0.35,
              0.55,
              (a.z + b.z) / 2 - Math.cos(yaw) * 0.35,
            )
            .setRotation(new Quaternion().setFromAxisAngle(UP, yaw))
            .setFriction(0)
            .setRestitution(0.85),
          body,
        );
      }
      this.plateBodies.push(body);
    }
    for (const bumper of BUMPERS)
      this.bumperColliders.push(
        this.world.createCollider(
          RAPIER.ColliderDesc.cylinder(BUMPER.height / 2, BUMPER.radius)
            .setTranslation(bumper.x, BUMPER.height / 2, bumper.z)
            .setFriction(0),
          this.plateBodies[bumper.sector],
        ),
      );
    this.sweeper = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -5, 0),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(SWEEPER.reach, SWEEPER.halfHeight, SWEEPER.halfWidth)
        .setFriction(0)
        .setRestitution(0.2),
      this.sweeper,
    );
    this.sweeper.setEnabled(false);
    for (let i = 0; i < 6; i++) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 80, 0),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(STAMP.height / 2, STAMP.radius).setFriction(0.1),
        body,
      );
      body.setEnabled(false);
      this.stamps.push(body);
    }
  }
  get rounds() {
    return arenaRounds(this.settings);
  }
  private chance() {
    this.hazardSeed = (Math.imul(this.hazardSeed, 1664525) + 1013904223) >>> 0;
    return this.hazardSeed / 4294967296;
  }
  protected seatPose(slot: number) {
    return spawnPose(slot);
  }
  sideways(car: Car) {
    const yaw = bodyYaw(car.body);
    return new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  }
  /** A solid floor stays under this point for the given number of ticks. */
  floorAt(p: { x: number; z: number }, ahead = 0) {
    const plate = plateAt(p);
    if (!plate) return false;
    if (plate === 'core') return true;
    const drop = this.drops.get(plate.id);
    return plateSolid(drop, this.tick) && plateSolid(drop, this.tick + ahead);
  }

  start() {
    this.requireReady();
    this.results = [];
    this.summaryAt = 0;
    this.round = 1;
    for (const c of this.cars.values()) c.score = c.kos = 0;
    this.prepareRound(false);
    this.phase = 'countdown';
    this.phaseUntil = this.tick + COUNTDOWN_TICKS;
    this.message = 'Silniki gotowe';
  }
  lobby() {
    this.phase = 'lobby';
    this.results = [];
    this.summaryAt = 0;
    this.prepareRound(false);
  }
  private clearHazards() {
    this.hazards = [];
    this.sweeper.setEnabled(false);
    for (const stamp of this.stamps) stamp.setEnabled(false);
    for (const barrel of this.barrels) this.world.removeRigidBody(barrel.body);
    this.barrels = [];
  }
  private prepareRound(dropIn: boolean) {
    this.clearShots();
    this.clearHazards();
    this.drops.clear();
    for (const body of this.plateBodies) body.setEnabled(true);
    this.pickupUntil.fill(0);
    this.pendingDeaths.clear();
    this.deaths = [];
    this.lastHit.clear();
    this.padUntil.clear();
    this.ramUntil.clear();
    this.ringsLeft = RINGS.length;
    this.nextCollapse = 0;
    this.lastSurprise = null;
    for (const c of this.cars.values()) {
      const pose = spawnPose(c.slot);
      if (dropIn) pose.position.y += ARENA_RULES.dropInHeight;
      this.resetCar(c, pose.position, pose.yaw);
      c.progress = 0;
      c.roundPoints = 0;
    }
  }
  private beginRound(delay: number) {
    this.phase = 'racing';
    this.roundStart = this.goAt = this.tick + delay;
    this.nextSurprise = this.goAt + ARENA_RULES.firstHazard;
    this.nextCollapse = this.goAt + seconds(this.schedule[0]);
    for (const c of this.cars.values()) c.invulnerableUntil = this.goAt + ARENA_RULES.graceTicks;
    // Behind the starting cars: everybody drives inwards first, so nobody hits one at once.
    if (this.hazardsEnabled) for (let i = 0; i < 4; i++) this.addBarrel(i * 3 + 1, 28.2, 0.8);
  }
  private get schedule(): readonly number[] {
    return this.cars.size <= 3 ? ARENA_RULES.collapse.small : ARENA_RULES.collapse.full;
  }

  override credit(victimId: string, byId: string) {
    if (victimId !== byId) this.lastHit.set(victimId, { by: byId, tick: this.tick });
  }
  override eliminate(id: string, reason: string, by?: string) {
    if (by) this.credit(id, by);
    super.eliminate(id, reason, by);
  }
  protected override announceDeath(c: Car, reason: string) {
    const hit = this.lastHit.get(c.id),
      rival =
        hit && this.tick - hit.tick <= ARENA_RULES.creditTicks ? this.cars.get(hit.by) : undefined;
    if (rival) {
      rival.kos++;
      this.award(rival, ARENA_RULES.knockoutPoints);
    }
    const event = this.emit('elimination', c.body.translation(), c.name, COLORS[c.slot]);
    event.victimId = c.id;
    event.byId = rival?.id;
    event.cause = reason;
  }
  private award(c: Car, points: number) {
    c.score += points;
    c.roundPoints += points;
  }
  private wreck(c: Car, reason: string, push: Vec, by?: string) {
    c.wreckUntil = this.tick + 70;
    c.body.setEnabledRotations(true, true, true, true);
    c.body.applyImpulse({ x: push.x * MASS, y: push.y * MASS, z: push.z * MASS }, true);
    c.body.applyTorqueImpulse({ x: push.z * 90, y: 60, z: -push.x * 90 }, true);
    this.eliminate(c.id, reason, by);
  }

  /** Rockets and frost turn gently towards the rival they are already pointed at. */
  override guideShot(shot: Shot) {
    const from = v3(shot.position),
      heading = Math.atan2(shot.velocity.x, shot.velocity.z);
    let best = 0.75,
      turn = 0;
    for (const c of this.cars.values()) {
      if (!c.alive || c.id === shot.owner) continue;
      const to = v3(c.body.translation()).sub(from).setY(0),
        distance = to.length();
      if (distance > 26 || distance < 1) continue;
      const wanted = Math.atan2(to.x, to.z) - heading,
        error = Math.atan2(Math.sin(wanted), Math.cos(wanted));
      if (Math.abs(error) < best) {
        best = Math.abs(error);
        turn = error;
      }
    }
    if (!turn) return;
    const yaw = heading + clamp(turn, -2.1 * DT, 2.1 * DT),
      speed = Math.hypot(shot.velocity.x, shot.velocity.z);
    shot.velocity = { x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed };
    shot.yaw = yaw;
  }
  blastProps(origin: Vector3) {
    for (const barrel of this.barrels) {
      const delta = v3(barrel.body.translation()).sub(origin),
        distance = delta.length();
      if (distance > BARREL.chain) continue;
      barrel.fuse ||= this.tick + 5 + Math.round(distance * 1.5);
      delta.setY(0).normalize();
      barrel.body.applyImpulse(
        { x: delta.x * BARREL.mass * 7, y: BARREL.mass * 5, z: delta.z * BARREL.mass * 7 },
        true,
      );
    }
  }

  private addBarrel(sector: number, radius: number, height: number) {
    if (this.barrels.length >= 10) return;
    const p = polar(radius, sectorAngle(sector));
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, height, p.z)
        .setLinearDamping(0.35)
        .setAngularDamping(1)
        .setCcdEnabled(true),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(BARREL.height / 2, BARREL.radius)
        .setMass(BARREL.mass)
        .setFriction(0.5)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max)
        .setRestitution(0.35),
      body,
    );
    this.barrels.push({ id: this.nextEntity++, body, fuse: 0 });
  }
  /** Kick a barrel and it flies ahead with a burning fuse; hit a burning one and it is too late. */
  private updateBarrels() {
    const keep: Barrel[] = [];
    for (const barrel of this.barrels) {
      const position = barrel.body.translation(),
        collider = barrel.body.collider(0);
      let explode = barrel.fuse > 0 && this.tick >= barrel.fuse;
      for (const c of this.cars.values()) {
        if (explode || !c.alive || !collider.contactCollider(c.body.collider(0), 0.06)) continue;
        if (barrel.fuse) {
          explode = c.id !== barrel.by || this.tick > barrel.fuse - BARREL.fuse + 25;
          continue;
        }
        const velocity = c.body.linvel(),
          speed = Math.hypot(velocity.x, velocity.z);
        if (speed < 5) continue;
        barrel.fuse = this.tick + BARREL.fuse;
        barrel.by = c.id;
        barrel.body.setLinvel({ x: velocity.x * 1.5, y: 4.5, z: velocity.z * 1.5 }, true);
        barrel.body.setAngvel({ x: velocity.z * 0.6, y: 2, z: -velocity.x * 0.6 }, true);
        this.emit('launch', position, 'barrel', COLORS[c.slot], undefined, 0.6);
      }
      if (!explode && position.y > SLAG_Y) {
        keep.push(barrel);
        continue;
      }
      const at = { ...position };
      // Off the list before its body goes: a blast in this same step still reads all the others.
      this.barrels = this.barrels.filter((other) => other !== barrel);
      this.world.removeRigidBody(barrel.body);
      if (explode) this.blast(at, 'barrel', undefined, barrel.by);
      else this.emit('splash', at, undefined, '#ff8a2c', undefined, 0.4);
    }
    this.barrels = keep;
  }

  private addHazard(kind: HazardKind, tick: number, x: number, z: number, angle = 0) {
    this.hazards.push({ id: this.nextEntity++, kind, tick, x, z, angle });
  }
  private get safeRadius() {
    return floorRadius(this.ringsLeft) - 2;
  }
  private randomPoint(margin = 0): { x: number; z: number } {
    for (let i = 0; i < 12; i++) {
      const p = polar(
        HUB.radius + 3 + Math.sqrt(this.chance()) * (this.safeRadius - HUB.radius - 3 - margin),
        this.chance() * Math.PI * 2,
      );
      if (this.floorAt(p, PLATE_WARNING * 2)) return p;
    }
    return polar(8, this.chance() * Math.PI * 2);
  }
  /** Aim where a random driver is heading: standing still or driving on both need a decision. */
  private stampTarget() {
    const alive = [...this.cars.values()].filter((c) => c.alive),
      c = alive[Math.floor(this.chance() * alive.length)];
    if (!c || this.chance() < 0.25) return this.randomPoint();
    const p = c.body.translation(),
      v = c.body.linvel(),
      lead = 0.4 + this.chance() * 0.9,
      x = p.x + v.x * lead,
      z = p.z + v.z * lead,
      distance = Math.hypot(x, z),
      scale = Math.min(1, (this.safeRadius - 1) / Math.max(1, distance));
    return this.floorAt({ x: x * scale, z: z * scale })
      ? { x: x * scale, z: z * scale }
      : this.randomPoint();
  }
  /** Starts one surprise. Public, so previews and tests can stage a chosen one. */
  surprise(kind: Surprise) {
    const heat = clamp((this.tick - this.goAt) / seconds(45), 0, 1);
    switch (kind) {
      case 'stamp': {
        const count = 1 + Math.floor(this.chance() * (1.4 + heat * 3.2));
        for (let i = 0; i < count; i++) {
          const { x, z } = this.stampTarget();
          this.addHazard('stamp', this.tick + i * 14, x, z);
        }
        break;
      }
      case 'saw': {
        const count = heat > 0.45 && this.chance() < 0.55 ? 2 : 1,
          angle = this.chance() * Math.PI * 2;
        for (let i = 0; i < count; i++) {
          const heading = angle + (i * Math.PI) / 2,
            offset = (this.chance() * 2 - 1) * Math.min(17, this.safeRadius * 0.62);
          this.addHazard(
            'saw',
            this.tick + i * 16,
            Math.cos(heading) * offset,
            -Math.sin(heading) * offset,
            heading,
          );
        }
        break;
      }
      case 'sweeper':
        this.addHazard(
          'sweeper',
          this.tick,
          this.chance() * Math.PI,
          0,
          this.chance() < 0.5 ? 1 : -1,
        );
        break;
      case 'supply': {
        const { x, z } = this.randomPoint(3);
        this.addHazard('supply', this.tick, x, z);
        break;
      }
      case 'barrels':
        for (let i = 0; i < 3; i++) {
          const p = this.randomPoint(2);
          this.addBarrel(
            (Math.atan2(p.x, p.z) / (Math.PI * 2)) * ARENA_SIDES,
            Math.hypot(p.x, p.z),
            18 + i * 3,
          );
        }
        break;
      case 'plates': {
        if (!this.ringsLeft) break;
        const ring = Math.floor(this.chance() * this.ringsLeft),
          first = Math.floor(this.chance() * ARENA_SIDES),
          count = 2 + Math.floor(this.chance() * 2);
        for (let i = 0; i < count; i++) {
          const id = ring * ARENA_SIDES + ((first + i) % ARENA_SIDES);
          if (this.drops.has(id)) continue;
          const at = this.tick + PLATE_WARNING + i * 6;
          this.drops.set(id, [id, at, at + seconds(4.5) + PLATE_RETURN]);
        }
        break;
      }
    }
  }
  private available(kind: Surprise) {
    if (kind === this.lastSurprise && kind !== 'stamp') return false;
    const running = (hazard: HazardKind) => this.hazards.some((h) => h.kind === hazard);
    if (kind === 'sweeper') return !running('sweeper') && this.tick - this.goAt > seconds(6);
    if (kind === 'supply') return !running('supply') && this.ringsLeft > 0;
    if (kind === 'plates') return this.ringsLeft > 0;
    if (kind === 'barrels') return this.barrels.length < 6;
    return true;
  }
  private direct() {
    if (this.tick < this.goAt) return;
    if (this.hazardsEnabled && this.tick >= this.nextSurprise) {
      const kinds = (Object.keys(ODDS) as Surprise[]).filter((kind) => this.available(kind));
      let pick = this.chance() * kinds.reduce((sum, kind) => sum + ODDS[kind], 0);
      const kind = kinds.find((candidate) => (pick -= ODDS[candidate]) <= 0) ?? 'stamp';
      this.surprise(kind);
      this.lastSurprise = kind;
      this.emit('warning', { x: 0, y: 0, z: 0 }, kind);
      const heat = clamp((this.tick - this.goAt) / seconds(50), 0, 1);
      this.nextSurprise = this.tick + seconds(3.4 - heat * 2 + this.chance() * (1.6 - heat));
    }
    if (this.nextCollapse && this.tick === this.nextCollapse - PLATE_WARNING) {
      const ring = this.ringsLeft - 1,
        first = Math.floor(this.chance() * ARENA_SIDES);
      for (let i = 0; i < ARENA_SIDES; i++) {
        const id = ring * ARENA_SIDES + ((first + i) % ARENA_SIDES);
        this.drops.set(id, [id, this.nextCollapse + i * 5, 0]);
      }
      this.emit('warning', { x: 0, y: 0, z: 0 }, 'ring');
    }
    if (this.nextCollapse && this.tick >= this.nextCollapse) {
      this.ringsLeft--;
      const next = this.schedule[RINGS.length - this.ringsLeft];
      this.nextCollapse = next ? this.goAt + seconds(next) : 0;
      this.emit('impact', { x: 0, y: 0, z: 0 }, 'ring', undefined, undefined, 0.8);
    }
  }
  private updatePlates() {
    for (const [id, drop] of this.drops) {
      const solid = plateSolid(drop, this.tick),
        body = this.plateBodies[id];
      if (body.isEnabled() !== solid) body.setEnabled(solid);
      if (drop[2] && this.tick >= drop[2]) this.drops.delete(id);
    }
  }
  private moveHazards() {
    let stamp = 0;
    this.sweeper.setEnabled(false);
    for (const body of this.stamps) body.setEnabled(false);
    for (const hazard of this.hazards) {
      const age = this.tick - hazard.tick;
      if (hazard.kind === 'sweeper') {
        const pose = sweeperPose(hazard, age);
        if (!pose.solid) continue;
        const turn = (yaw: number) => new Quaternion().setFromAxisAngle(UP, yaw);
        this.sweeper.setEnabled(true);
        // Kinematic motion needs the previous pose as its start, or the arm would not push.
        const before = sweeperPose(hazard, age - 1);
        this.sweeper.setTranslation({ x: 0, y: before.y, z: 0 }, true);
        this.sweeper.setRotation(turn(before.yaw), true);
        this.sweeper.setNextKinematicTranslation({ x: 0, y: pose.y, z: 0 });
        this.sweeper.setNextKinematicRotation(turn(pose.yaw));
      } else if (hazard.kind === 'stamp') {
        const height = stampHeight(age);
        if (height === null || age < stampImpact || stamp >= this.stamps.length) continue;
        const body = this.stamps[stamp++],
          at = { x: hazard.x, y: height + STAMP.height / 2, z: hazard.z };
        body.setEnabled(true);
        body.setTranslation(at, true);
        body.setNextKinematicTranslation(at);
      }
    }
  }
  private strike() {
    for (const hazard of this.hazards) {
      const age = this.tick - hazard.tick;
      if (hazard.kind === 'stamp' && age === stampImpact) this.stomp(hazard);
      if (hazard.kind === 'saw') this.cut(hazard, age);
      if (hazard.kind === 'supply') this.collectSupply(hazard, age);
      if (hazard.kind === 'sweeper' && sweeperPose(hazard, age).solid)
        for (const c of this.cars.values())
          if (
            c.alive &&
            (this.ramUntil.get(c.id) ?? 0) < this.tick &&
            this.sweeper.collider(0).contactCollider(c.body.collider(0), 0.05)
          ) {
            this.ramUntil.set(c.id, this.tick + 20);
            c.hitUntil = Math.max(c.hitUntil, this.tick + 14);
            this.emit('collision', c.body.translation(), undefined, '#ffd27b', undefined, 0.9);
          }
    }
    const ends: Record<HazardKind, number> = {
      stamp: stampEnd,
      saw: sawEnd,
      sweeper: sweeperEnd,
      supply: supplyEnd,
    };
    this.hazards = this.hazards.filter((hazard) => this.tick - hazard.tick < ends[hazard.kind]);
  }
  private stomp(hazard: ArenaHazard) {
    this.emit('stomp', { x: hazard.x, y: 0.1, z: hazard.z }, undefined, '#ffd27b', undefined, 1);
    for (const c of this.cars.values()) {
      if (!c.alive || c.invulnerableUntil > this.tick || this.pendingDeaths.has(c.id)) continue;
      const p = c.body.translation(),
        out = new Vector3(p.x - hazard.x, 0, p.z - hazard.z),
        distance = out.length();
      if (distance < STAMP.radius + 0.35) {
        if (p.y > 4) continue;
        c.flattened = true;
        this.eliminate(c.id, 'stempel');
      } else if (distance < STAMP.radius + 5) {
        const push = STAMP.shove * (1 - (distance - STAMP.radius) / 5);
        out.normalize().multiplyScalar(push * MASS);
        c.body.applyImpulse({ x: out.x, y: MASS * push * 0.35, z: out.z }, true);
        c.hitUntil = Math.max(c.hitUntil, this.tick + 14);
      }
    }
  }
  private cut(hazard: ArenaHazard, age: number) {
    const at = sawPosition(hazard, age);
    if (age === SAW.warning)
      this.emit('saw', { x: hazard.x, y: 0, z: hazard.z }, undefined, '#ffd27b', undefined, 0.9);
    if (!at || at.y < -2) return;
    const dx = Math.sin(hazard.angle),
      dz = Math.cos(hazard.angle);
    for (const c of this.cars.values()) {
      if (!c.alive || c.invulnerableUntil > this.tick || this.pendingDeaths.has(c.id)) continue;
      const p = c.body.translation(),
        along = (p.x - at.x) * dx + (p.z - at.z) * dz,
        across = (p.x - at.x) * dz - (p.z - at.z) * dx;
      if (p.y > SAW.radius + 1 || Math.abs(along) > SAW.radius + 0.7) continue;
      if (Math.abs(across) > SAW.halfWidth) continue;
      const side = Math.sign(across) || 1;
      this.wreck(c, 'piła', { x: dx * 9 + dz * side * 7, y: 8, z: dz * 9 - dx * side * 7 });
      this.emit('explosion', p, 'PIŁA', '#ffd27b', undefined, 0.45);
    }
  }
  private collectSupply(hazard: ArenaHazard, age: number) {
    if (age < SUPPLY.fall) return;
    if (!this.floorAt(hazard)) {
      hazard.tick = -supplyEnd;
      return;
    }
    for (const c of this.cars.values()) {
      const p = c.body.translation();
      if (!c.alive || Math.hypot(p.x - hazard.x, p.z - hazard.z) > SUPPLY.radius || p.y > 3)
        continue;
      // The crate is worth more than whatever the car carried, so it always replaces it.
      c.weapon = 'rocket';
      c.ammo = ARENA_RULES.supplyRockets;
      hazard.tick = -supplyEnd;
      this.emit('supply', { x: hazard.x, y: 1, z: hazard.z }, undefined, COLORS[c.slot], 'rocket');
      return;
    }
  }
  /** Forward speed for a jump that comes down on floor, as far as the driver's direction allows. */
  private landing(p: Vec, v: Vec, wanted: number) {
    const length = Math.max(1, Math.hypot(v.x, v.z)),
      air = (2 * PAD_LIFT) / 30,
      ahead = Math.round(air * PHYSICS_HZ) + 20;
    for (const scale of [1, 0.8, 0.6, 0.45]) {
      const reach = wanted * scale * air,
        at = (distance: number) => ({
          x: p.x + (v.x / length) * distance,
          z: p.z + (v.z / length) * distance,
        });
      if (this.floorAt(at(reach), ahead) && this.floorAt(at(reach + 5), ahead))
        return wanted * scale;
    }
    return wanted * 0.35;
  }
  /** Jump pads, bumper posts and rams: what makes contact on this floor worth it. */
  private contacts(before: Map<string, Vec>) {
    const alive = [...this.cars.values()].filter((c) => c.alive && !this.pendingDeaths.has(c.id));
    for (const c of alive) {
      const p = c.body.translation();
      if ((this.padUntil.get(c.id) ?? 0) < this.tick && c.grounded)
        for (const pad of PADS) {
          if (Math.hypot(p.x - pad.x, p.z - pad.z) > PAD_RADIUS || !this.floorAt(pad)) continue;
          const v = c.body.linvel(),
            speed = this.landing(p, v, Math.max(20, Math.hypot(v.x, v.z))),
            boost = speed / Math.max(1, Math.hypot(v.x, v.z));
          this.padUntil.set(c.id, this.tick + 45);
          c.body.setLinvel({ x: v.x * boost, y: PAD_LIFT, z: v.z * boost }, true);
          this.emit('launch', { ...pad, y: 0.2 }, 'pad', COLORS[c.slot], undefined, 0.8);
        }
      for (const [index, bumper] of BUMPERS.entries()) {
        if (
          (this.ramUntil.get(c.id) ?? 0) >= this.tick ||
          !this.floorAt(bumper) ||
          !this.bumperColliders[index].contactCollider(c.body.collider(0), 0.08)
        )
          continue;
        const out = new Vector3(p.x - bumper.x, 0, p.z - bumper.z).normalize();
        this.ramUntil.set(c.id, this.tick + 14);
        c.hitUntil = Math.max(c.hitUntil, this.tick + 12);
        c.body.setLinvel({ x: out.x * 17, y: 3, z: out.z * 17 }, true);
        this.emit('launch', { ...bumper, y: 1 }, 'bumper', '#6df3ff', undefined, 0.7);
      }
    }
    for (let i = 0; i < alive.length; i++)
      for (let j = i + 1; j < alive.length; j++) this.ram(alive[i], alive[j], before);
  }
  /** The faster nose wins: the other car loses grip and is thrown the way it was hit. */
  private ram(a: Car, b: Car, before: Map<string, Vec>) {
    const pa = v3(a.body.translation()),
      pb = v3(b.body.translation());
    if (pa.distanceToSquared(pb) > 16) return;
    const key = a.id < b.id ? a.id + b.id : b.id + a.id;
    if ((this.ramUntil.get(key) ?? 0) >= this.tick) return;
    if (!a.body.collider(0).contactCollider(b.body.collider(0), 0.06)) return;
    const line = pb.clone().sub(pa).setY(0).normalize(),
      va = before.get(a.id),
      vb = before.get(b.id);
    if (!va || !vb) return;
    const drive = (v: Vec, sign: number) => (v.x * line.x + v.z * line.z) * sign,
      forceA = drive(va, 1),
      forceB = drive(vb, -1),
      closing = forceA + forceB;
    if (closing < ARENA_RULES.ramSpeed) return;
    this.ramUntil.set(key, this.tick + 18);
    const [attacker, victim, way] = forceA >= forceB ? [a, b, 1] : [b, a, -1];
    this.credit(victim.id, attacker.id);
    if (Math.min(forceA, forceB) > ARENA_RULES.ramSpeed) this.credit(attacker.id, victim.id);
    if (victim.invulnerableUntil > this.tick) return;
    const nitro = attacker.boostUntil > this.tick ? 1.5 : 1,
      push = clamp(closing * 0.55, 5, 15) * nitro * MASS;
    victim.body.applyImpulse(
      { x: line.x * way * push, y: MASS * 2.4 * nitro, z: line.z * way * push },
      true,
    );
    victim.hitUntil = Math.max(victim.hitUntil, this.tick + 20);
    this.emit(
      'collision',
      pa.lerp(pb, 0.5),
      'ram',
      COLORS[attacker.slot],
      undefined,
      clamp(closing / 26, 0.4, 1),
    );
  }
  private collectPickups(c: Car) {
    if (c.weapon || this.pendingDeaths.has(c.id)) return;
    const p = v3(c.body.translation());
    for (const pickup of ARENA_PICKUPS)
      if (
        this.pickupUntil[pickup.id] <= this.tick &&
        p.distanceToSquared(v3(pickup.position)) < 9 &&
        this.floorAt(pickup.position) &&
        c.body.collider(0).intersectsShape(PICKUP_SHAPE, pickup.position, IDENTITY)
      ) {
        this.pickupUntil[pickup.id] = this.tick + PICKUP_RESPAWN_TICKS;
        this.grantWeapon(c, pickup.position);
        break;
      }
  }
  private settleBodies() {
    for (const c of this.cars.values()) {
      if (c.alive || !c.wreckUntil) continue;
      const p = c.body.translation();
      if (p.y < SLAG_Y) {
        this.emit('splash', { x: p.x, y: SLAG_Y, z: p.z }, undefined, '#ff8a2c', undefined, 1);
        c.body.setEnabled(false);
        c.wreckUntil = 0;
      } else if (this.tick >= c.wreckUntil && p.y > -1) {
        c.body.setEnabled(false);
        c.wreckUntil = 0;
      }
    }
    for (const shot of this.shots)
      if (shot.body) {
        shot.position = { ...shot.body.translation() };
        shot.rotation = { ...shot.body.rotation() };
      }
  }

  step() {
    if (this.phase === 'paused') return;
    this.tick++;
    this.settleBodies();
    if (this.phase === 'lobby') return;
    if (this.phase === 'countdown') {
      if (this.tick >= this.phaseUntil) {
        this.beginRound(0);
        this.message = 'Gaz. Chaos. Rewanż.';
      }
      return;
    }
    if (this.phase === 'segment' && this.tick >= this.phaseUntil) {
      this.round++;
      this.prepareRound(true);
      this.beginRound(ARENA_RULES.dropInTicks);
      this.message = 'Kolejna runda!';
      return;
    }
    if (this.phase === 'segment' || this.phase === 'finished') {
      // The last hit plays out, but nothing new happens behind the scores.
      this.updatePlates();
      this.moveHazards();
      this.world.step();
      return;
    }
    const waiting = this.tick < this.goAt;
    for (const c of this.cars.values()) {
      if (!c.alive) continue;
      const bot = c.bot && !waiting ? arenaBot(this, c) : null;
      if (waiting) c.usedAction = c.input.actionSeq;
      const controls = this.readControls(c, !!bot?.fire);
      if (!controls) continue;
      const brake = waiting || (bot ? bot.brake : controls.left && controls.right),
        turn = bot ? bot.turn : Number(controls.left) - Number(controls.right);
      this.drive(c, turn, brake, false);
      // Holding both buttons through the drop-in must not send the car backwards.
      if (waiting) c.reverseHold = 0;
    }
    this.direct();
    this.updatePlates();
    this.moveHazards();
    const before = new Map(
      [...this.cars.values()].filter((c) => c.alive).map((c) => [c.id, c.body.linvel()]),
    );
    this.world.step();
    this.settleBodies();
    this.strike();
    this.contacts(before);
    for (const c of this.cars.values()) {
      if (!c.alive) continue;
      if (!waiting) this.reportImpact(c, before.get(c.id)!);
      const y = c.body.translation().y;
      if (y < -2.2) {
        // Keeps falling into the slag, so everybody sees where the car went.
        c.wreckUntil = this.tick + 120;
        this.eliminate(c.id, 'przepaść');
      }
      this.collectPickups(c);
    }
    this.updateShots();
    this.updateBarrels();
    updateNitroExhaust(this);
    this.resolveDeaths();
    const alive = [...this.cars.values()].filter((c) => c.alive);
    const limit = this.goAt + seconds(this.schedule[RINGS.length - 1] + ARENA_RULES.overtime);
    if (alive.length <= 1 || this.tick >= limit) this.endRound(alive);
  }
  private endRound(alive: Car[]) {
    // Nobody left, or time ran out with several cars: knockout points alone decide the round.
    if (alive.length === 1) this.award(alive[0], ARENA_RULES.survivorPoints);
    this.message = alive.length === 1 ? alive[0].name : 'Remis!';
    this.emit('round', { x: 0, y: 0, z: 0 }, this.message);
    for (const c of this.cars.values()) c.progress = c.alive ? 1 : 0;
    this.freezeSurvivors();
    if (this.round >= this.rounds || this.cars.size < 2) {
      this.finish(alive);
      return;
    }
    this.phase = 'segment';
    this.summaryAt = this.tick + SUMMARY_DELAY_TICKS;
    this.phaseUntil = this.summaryAt + ROUND_SUMMARY_TICKS;
  }
  private finish(alive: Car[]) {
    const sorted = [...this.cars.values()].sort(
      (a, b) =>
        b.score - a.score ||
        b.kos - a.kos ||
        Number(alive.includes(b)) - Number(alive.includes(a)) ||
        a.slot - b.slot,
    );
    this.results = sorted.map((c, i) => ({
      id: c.id,
      name: c.name,
      color: COLORS[c.slot],
      score: c.score,
      place: i + 1,
      cupPoints: sorted.length - i - 1,
    }));
    if (sorted[0]) sorted[0].wins++;
    this.phase = 'finished';
    this.summaryAt = this.tick + SUMMARY_DELAY_TICKS;
    this.phaseUntil = this.summaryAt + FINAL_RESULTS_TICKS;
    this.message = `${sorted[0]?.name ?? 'Gracz'} wygrywa!`;
    this.emit('finish', { x: 0, y: 0, z: 0 }, this.message);
  }
  snapshot(code: string): Snapshot {
    const cars = [...this.cars.values()].map((c) => ({
      ...this.carState(c),
      ammo: c.ammo,
      kos: c.kos,
      roundPoints: c.roundPoints,
      flattened: !c.alive && c.flattened && this.floorAt(c.body.translation()),
    }));
    return {
      code,
      settings: { ...this.settings },
      adminId: this.adminId,
      phase: this.phase,
      tick: this.tick,
      seconds: Math.max(0, (this.phaseUntil - this.tick) / PHYSICS_HZ),
      summaryAt: this.summaryAt,
      lap: 1,
      lapLimit: 1,
      cameraProgress: 0,
      cars,
      projectiles: this.shots.map(({ born, expires, velocity, travelled, body, ...shot }) => shot),
      pickups: ARENA_PICKUPS.map(({ id, position }) => ({
        id,
        position,
        active: this.pickupUntil[id] <= this.tick && this.floorAt(position),
      })),
      events: this.events.filter((e) => this.tick - e.tick < 180),
      results: this.results,
      round: this.round,
      message: this.message,
      canStart: cars.length >= 2 && cars.every((c) => c.bot || (c.connected && c.ready)),
      arena: {
        goAt: this.goAt,
        rounds: this.rounds,
        ringsLeft: this.ringsLeft,
        nextCollapse: this.nextCollapse,
        drops: [...this.drops.values()],
        hazards: this.hazards.filter((hazard) => hazard.tick >= 0),
        barrels: this.barrels.map(({ id, body, fuse }) => ({
          id,
          fuse,
          position: { ...body.translation() },
          rotation: { ...body.rotation() },
        })),
      },
    };
  }
}
