import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { CATCH_UP } from './catch-up.ts';
import { DRIVING, drivingControl } from './driving.ts';
import type { Car, Driver, Shot } from './entities.ts';
import type { RaceSettings } from './maps.ts';
import { bodyYaw, clamp } from './physics-utils.ts';
import { isInput } from './protocol.ts';
import {
  CAR_MASS as MASS,
  CONTACT_PREDICTION_METRES,
  DISCONNECTED_PLAYER_TICKS,
  MAX_PLAYERS,
  PHYSICS_STEP_SECONDS as DT,
  STALE_INPUT_TICKS,
  STARTING_SCORE,
} from './rules.ts';
import {
  COLORS,
  type CarState,
  type GameEvent,
  type Phase,
  type Result,
  type Snapshot,
  type Vec,
  type Weapon,
} from './types.ts';
import { VehiclePhysics } from './vehicle.ts';
import * as weapons from './weapons.ts';

const WEAPON_LIST: Weapon[] = ['boost', 'rocket', 'mine', 'frost', 'pulse'];
const IDENTITY_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
let initPromise: Promise<void> | undefined;
export const initPhysics = () => (initPromise ??= RAPIER.init());

/** Everything a race and an arena share: drivers, their input, cars, weapons and events. */
export abstract class Match {
  world: RAPIER.World;
  cars = new Map<string, Car>();
  protected readonly carBodies = new Set<number>();
  shots: Shot[] = [];
  adminId: string | null = null;
  phase: Phase = 'lobby';
  tick = 0;
  phaseUntil = 0;
  summaryAt = 0;
  roundStart = 0;
  round = 0;
  results: Result[] = [];
  events: GameEvent[] = [];
  message = 'Wskakuj do gry';
  nextEntity = 1;
  nextEvent = 1;
  deaths: string[][] = [];
  pendingDeaths = new Map<string, string>();
  previousPhase: Phase = 'racing';
  lastCollision = new Map<string, number>();
  protected readonly startingScore: number = STARTING_SCORE;
  constructor(
    public seed: number,
    public settings: RaceSettings,
  ) {
    this.settings = { ...settings };
    this.world = new RAPIER.World({ x: 0, y: -30, z: 0 });
    this.world.timestep = DT;
    this.world.integrationParameters.normalizedPredictionDistance = CONTACT_PREDICTION_METRES;
  }
  abstract start(): void;
  abstract lobby(): void;
  abstract step(): void;
  abstract snapshot(code: string): Snapshot;
  /** Where a car waits after its driver joins the lobby. */
  protected abstract seatPose(slot: number): { position: Vec; yaw: number };
  /** Push direction for a car standing exactly on an explosion. */
  abstract sideways(car: Car): Vector3;
  abstract blastProps(origin: Vector3): void;
  /** Race: the car already crossed the line in a last-two duel. */
  protected hasFinished(_id: string) {
    return false;
  }
  protected finishPlace(_id: string) {
    return 0;
  }
  /** Arena: remembers who shoved a car, so a later fall still counts as their knockout. */
  credit(_victimId: string, _byId: string) {}
  /** Arena: weapons bend a little towards a rival, because there is no road to aim along. */
  guideShot(_shot: Shot) {}
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  addDriver(d: Driver) {
    if (this.cars.size >= MAX_PLAYERS) throw new Error('Pokój jest pełny.');
    const { position: p, yaw } = this.seatPose(d.slot);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw))
        .setLinearDamping(DRIVING.linearDamping)
        .setAngularDamping(1.6)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.79, 0.52, 1.52)
        .setMassProperties(
          MASS,
          { x: 0, y: -0.25, z: 0 },
          { x: 260, y: 220, z: 180 },
          IDENTITY_ROTATION,
        )
        .setFriction(0.12)
        .setRestitution(0.08),
      body,
    );
    this.carBodies.add(body.handle);
    const car: Car = {
      ...d,
      body,
      vehicle: new VehiclePhysics(this.world, body, this.carBodies),
      score: this.startingScore,
      alive: true,
      progress: 0,
      weapon: null,
      boostUntil: 0,
      frostUntil: 0,
      frostSpeed: null,
      invulnerableUntil: 0,
      outsideTicks: 0,
      lastInputTick: -999,
      input: { seq: -1, left: false, right: false, actionSeq: 0 },
      usedAction: 0,
      hitUntil: 0,
      wreckUntil: 0,
      steering: 0,
      drift: 0,
      grounded: false,
      reverseHold: 0,
      reversing: false,
      catchUp: 0,
      ammo: 0,
      kos: 0,
      roundPoints: 0,
      flattened: false,
    };
    this.cars.set(d.id, car);
    return car;
  }
  removeDriver(id: string) {
    const c = this.cars.get(id);
    if (c) {
      c.vehicle.dispose();
      this.carBodies.delete(c.body.handle);
      this.world.removeRigidBody(c.body);
      this.cars.delete(id);
      this.pendingDeaths.delete(id);
      this.deaths = this.deaths
        .map((group) => group.filter((driver) => driver !== id))
        .filter((group) => group.length);
      this.lastCollision.delete(id);
    }
  }
  setConnected(id: string, connected: boolean) {
    const c = this.cars.get(id);
    if (c) {
      c.connected = connected;
      if (!connected) {
        c.input = { ...c.input, left: false, right: false };
        c.catchUp = 0;
        c.reverseHold = 0;
        c.reversing = false;
      }
    }
  }
  input(id: string, input: unknown) {
    const c = this.cars.get(id);
    if (!c || !isInput(input) || input.seq <= c.input.seq || input.actionSeq < c.input.actionSeq)
      return false;
    c.input = { ...input };
    c.lastInputTick = this.tick;
    return true;
  }
  resetInput(id: string) {
    const c = this.cars.get(id);
    if (c) {
      c.input = { seq: -1, left: false, right: false, actionSeq: 0 };
      c.usedAction = 0;
      c.reverseHold = 0;
      c.reversing = false;
      c.lastInputTick = -999;
    }
  }
  emit(
    type: GameEvent['type'],
    position: Vec,
    text?: string,
    color?: string,
    weapon?: Weapon,
    strength?: number,
  ): GameEvent {
    const event: GameEvent = {
      id: this.nextEvent++,
      tick: this.tick,
      type,
      position: { ...position },
      text,
      color,
      weapon,
      strength,
    };
    this.events.push(event);
    if (this.events.length > 120) this.events.shift();
    return event;
  }
  /** Pickups and supply crates share one draw. A loaded car keeps what it has. */
  grantWeapon(car: Car, position: Vec) {
    if (car.weapon || this.pendingDeaths.has(car.id) || this.hasFinished(car.id)) return false;
    car.weapon = WEAPON_LIST[Math.floor(this.random() * WEAPON_LIST.length)];
    car.ammo = 1;
    this.emit('pickup', position, undefined, COLORS[car.slot], car.weapon);
    return true;
  }
  protected requireReady() {
    if (this.cars.size < 2)
      throw new Error('Potrzeba co najmniej 2 graczy. Dodaj znajomego lub bota.');
    if ([...this.cars.values()].some((c) => !c.bot && (!c.connected || !c.ready)))
      throw new Error('Poczekaj, aż gracze będą gotowi.');
  }
  protected resetCar(c: Car, position: Vec, yaw: number) {
    c.body.setEnabled(true);
    c.body.setEnabledRotations(true, true, true, true);
    c.body.setTranslation(position, true);
    c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    c.wreckUntil = 0;
    c.body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), true);
    c.body.resetForces(true);
    c.alive = true;
    c.weapon = null;
    c.ammo = 0;
    c.flattened = false;
    c.outsideTicks = 0;
    c.boostUntil = 0;
    c.frostUntil = 0;
    c.frostSpeed = null;
    c.invulnerableUntil = this.tick + 65;
    c.hitUntil = 0;
    c.usedAction = c.input.actionSeq;
    c.steering = 0;
    c.drift = 0;
    c.grounded = false;
    c.reverseHold = 0;
    c.reversing = false;
    c.catchUp = 0;
    c.vehicle.reset();
  }
  pause() {
    if (this.phase !== 'paused' && this.phase !== 'lobby' && this.phase !== 'finished') {
      this.previousPhase = this.phase;
      this.phase = 'paused';
    }
  }
  resume() {
    if (this.phase === 'paused') this.phase = this.previousPhase;
  }
  removeShot(shot: Shot) {
    if (shot.body) {
      this.world.removeRigidBody(shot.body);
      shot.body = undefined;
    }
  }
  clearShots() {
    for (const shot of this.shots) this.removeShot(shot);
    this.shots = [];
  }
  freezeSurvivors() {
    for (const c of this.cars.values())
      if (c.alive) {
        c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        c.body.resetForces(true);
        c.body.setEnabled(false);
      }
  }
  eliminate(id: string, reason: string, _by?: string) {
    const c = this.cars.get(id);
    if (c?.alive && !this.hasFinished(id) && !this.pendingDeaths.has(id))
      this.pendingDeaths.set(id, reason);
  }
  useWeapon(c: Car): void {
    if (!this.hasFinished(c.id)) weapons.useWeapon(this, c);
  }
  blastBlocked(origin: Vector3, target: Vector3): boolean {
    return weapons.blastBlocked(this, origin, target);
  }
  blast(position: Vec, kind: weapons.BlastKind, protectedCarId?: string, by?: string): void {
    weapons.blast(this, position, kind, protectedCarId, by);
  }
  updateShots(): void {
    weapons.updateShots(this);
  }
  /** Buttons of one driver; null when a lost connection has just knocked the car out. */
  protected readControls(c: Car, botFires: boolean) {
    let left = false,
      right = false,
      fire = false;
    if (c.bot) fire = botFires;
    else if (this.tick - c.lastInputTick <= STALE_INPUT_TICKS && c.connected) {
      left = c.input.left;
      right = c.input.right;
      fire = c.input.actionSeq > c.usedAction;
    }
    c.usedAction = c.input.actionSeq;
    if (fire) this.useWeapon(c);
    if (!c.connected && !c.bot && this.tick - c.lastInputTick > DISCONNECTED_PLAYER_TICKS) {
      this.eliminate(c.id, 'utrata połączenia');
      return null;
    }
    return { left, right };
  }
  /** Turns steering into tyre forces. Returns whether the car may get catch-up help. */
  protected drive(c: Car, turn: number, brake: boolean, mayCatchUp: boolean) {
    const vel = c.body.linvel(),
      yaw = bodyYaw(c.body),
      speedForward = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw);
    const frozen = c.frostUntil > this.tick,
      boost = c.boostUntil > this.tick,
      hit = c.hitUntil > this.tick;
    if (!frozen) c.frostSpeed = null;
    else c.frostSpeed ??= speedForward;
    const eligible = mayCatchUp && !brake && !boost && !frozen && !hit;
    if (!eligible) c.catchUp = 0;
    const drive = drivingControl(
      speedForward,
      c,
      {
        speed: Math.hypot(vel.x, vel.z),
        turn,
        brake,
        boost,
        frozen,
        frozenSpeed: c.frostSpeed ?? undefined,
        hit,
      },
      DT,
      c.catchUp,
    );
    c.reverseHold = drive.reverseHold;
    c.reversing = drive.reversing;
    c.steering = drive.steering;
    c.drift = c.bot ? 0 : drive.drift;
    c.body.resetForces(true);
    c.vehicle.update({ ...drive, drift: c.drift, frozen, hit });
    c.grounded = c.vehicle.contacts > 0;
    return eligible;
  }
  /** Announces a crash when a physics step changed the car's speed abruptly. */
  protected reportImpact(c: Car, before: Vec) {
    const velocity = c.body.linvel(),
      impact = Math.hypot(velocity.x - before.x, velocity.z - before.z);
    if (impact > 3 && (this.lastCollision.get(c.id) ?? -100) < this.tick - 10) {
      this.lastCollision.set(c.id, this.tick);
      this.emit(
        'collision',
        c.body.translation(),
        undefined,
        '#ffd27b',
        undefined,
        clamp(impact / 10, 0.25, 1),
      );
    }
  }
  /** Removes everyone eliminated on this tick together, so simultaneous hits stay a tie. */
  protected resolveDeaths() {
    if (!this.pendingDeaths.size) return;
    const group: string[] = [];
    for (const [id, reason] of this.pendingDeaths) {
      const c = this.cars.get(id);
      if (c?.alive) {
        c.alive = false;
        c.catchUp = 0;
        c.reverseHold = 0;
        c.reversing = false;
        c.body.resetForces(true);
        if (c.wreckUntil <= this.tick) c.body.setEnabled(false);
        group.push(id);
        this.announceDeath(c, reason);
      }
    }
    if (group.length) this.deaths.push(group);
    this.pendingDeaths.clear();
  }
  protected announceDeath(c: Car, reason: string) {
    this.emit('elimination', c.body.translation(), `${c.name} · ${reason}`, COLORS[c.slot]);
  }
  protected carState(c: Car): CarState {
    const p = c.body.translation(),
      v = c.body.linvel(),
      q = c.body.rotation(),
      yaw = bodyYaw(c.body);
    return {
      id: c.id,
      name: c.name,
      color: COLORS[c.slot],
      slot: c.slot,
      bot: c.bot,
      connected: c.connected,
      ready: c.ready,
      alive: c.alive,
      finishPlace: this.finishPlace(c.id),
      score: c.score,
      wins: c.wins,
      weapon: c.weapon,
      progress: c.progress,
      position: { x: p.x, y: p.y, z: p.z },
      rotation: { ...q },
      wrecked: !c.alive && c.wreckUntil > this.tick,
      yaw,
      speed: Math.hypot(v.x, v.z),
      steering: c.steering,
      drift: c.drift,
      grounded: c.grounded,
      suspension: [...c.vehicle.suspension],
      slip: Math.atan2(
        v.x * Math.cos(yaw) - v.z * Math.sin(yaw),
        Math.max(0.1, v.x * Math.sin(yaw) + v.z * Math.cos(yaw)),
      ),
      frozen: c.alive && c.frostUntil > this.tick,
      boosted: c.boostUntil > this.tick && c.frostUntil <= this.tick,
      catchUpBonus: this.phase === 'racing' ? c.catchUp * CATCH_UP.maxSpeedBonus : 0,
      invulnerable: c.invulnerableUntil > this.tick,
    };
  }
  dispose() {
    for (const c of this.cars.values()) c.vehicle.dispose();
    this.world.free();
  }
}
