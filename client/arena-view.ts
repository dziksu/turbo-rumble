import * as T from 'three';
import type { ArenaState } from '../shared/arena-hazards.ts';
import { PLATES, SLAG_Y, plateAt } from '../shared/arena-layout.ts';
import type { GameEvent, Snapshot } from '../shared/types.ts';
import { ARENA_VIEW, ArenaCamera, frameCars } from './arena-camera.ts';
import { ArenaFloor } from './arena-floor.ts';
import { ArenaHazardVisuals } from './arena-hazard-visuals.ts';
import { ArenaStadium } from './arena-stadium.ts';
import type { DebrisEffects } from './debris.ts';
import type { ImpactShake, RoadEffects } from './race-effects.ts';

interface Ripple {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  born: number;
  size: number;
  life: number;
}
/** The arena as one object for GameScene: floor, stadium, hazards, camera and arena-only effects. */
export class ArenaView {
  readonly root = new T.Group();
  readonly camera = new ArenaCamera();
  readonly floor: ArenaFloor;
  readonly stadium: ArenaStadium;
  private hazards: ArenaHazardVisuals | null = null;
  private readonly flash = new T.PointLight('#ff9b3c', 0, 46, 1.4);
  private readonly ripples: Ripple[] = [];
  private state: ArenaState | undefined;
  private readonly fallen = new Set<number>();
  private seconds = 0;
  private survivor: string | null = null;

  constructor(parent: T.Group) {
    this.root.name = 'arena';
    parent.add(this.root);
    this.floor = new ArenaFloor(this.root);
    this.stadium = new ArenaStadium(this.root);
    this.root.add(this.flash);
  }
  /** Effects are created after the scenery, so they arrive in a second step. */
  attach(debris: DebrisEffects) {
    this.hazards = new ArenaHazardVisuals(this.root, debris);
  }
  setState(snapshot: Snapshot) {
    this.state = snapshot.arena;
    const over = snapshot.phase === 'segment' || snapshot.phase === 'finished';
    this.survivor = over ? (snapshot.cars.find((car) => car.alive)?.id ?? null) : null;
  }
  private light(position: { x: number; y: number; z: number }, color: string, power: number) {
    this.flash.color.set(color);
    this.flash.position.set(position.x, Math.max(position.y, 0) + 3, position.z);
    this.flash.intensity = power;
  }
  private ripple(
    position: { x: number; y: number; z: number },
    color: string,
    size: number,
    life: number,
  ) {
    const mesh = new T.Mesh(
      new T.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        toneMapped: false,
      }),
    );
    mesh.position.set(position.x, position.y + 0.12, position.z);
    this.root.add(mesh);
    this.ripples.push({ mesh, born: this.seconds, size, life });
  }
  /** Returns true when the event needs nothing else from the race effects. */
  event(event: GameEvent, snapshot: Snapshot, debris: DebrisEffects, shake: ImpactShake) {
    const p = event.position,
      distance = Math.hypot(p.x - this.camera.target.x, p.z - this.camera.target.z),
      strength = event.strength ?? 0.5;
    switch (event.type) {
      case 'stomp':
        debris.cloud(p, '#c9b9a6', 14, 9);
        debris.burst(p, 'metal', 10, 9);
        this.ripple(p, '#ffd9a0', 11, 0.5);
        this.light(p, '#ffb070', 90);
        shake.trigger(1, distance);
        return true;
      case 'launch':
        this.ripple(p, event.text === 'bumper' ? '#ff6db4' : '#5df2ff', 4.6, 0.4);
        if (event.text === 'bumper') this.floor.bumped(p, this.seconds);
        if (event.text !== 'barrel') this.light(p, '#7fe8ff', 30);
        return true;
      case 'splash':
        debris.burst({ ...p, y: SLAG_Y + 0.6 }, 'lava', Math.round(8 + strength * 22), 13);
        debris.cloud({ ...p, y: SLAG_Y + 1 }, '#5a3a32', 6, 5);
        this.ripple({ ...p, y: SLAG_Y + 0.2 }, '#ffb347', 12, 0.9);
        this.light({ ...p, y: 0 }, '#ff7a2c', 60 * strength);
        this.stadium.cheer(this.seconds, 0.6);
        return true;
      case 'supply':
        this.ripple(p, '#ffd26b', 7, 0.6);
        debris.burst(p, 'wood', 12, 6);
        return true;
      case 'saw':
        shake.trigger(0.3, 0);
        return true;
      case 'impact':
        shake.trigger(strength, 0);
        return true;
      case 'elimination': {
        const victim = snapshot.cars.find((car) => car.id === event.victimId),
          by = snapshot.cars.find((car) => car.id === event.byId);
        if (by && victim) this.stadium.show(by.name, by.color, `KO ${victim.name}`);
        else if (victim) this.stadium.show(victim.name, victim.color, 'KO');
        this.stadium.cheer(this.seconds, by ? 1.4 : 0.8);
        return false;
      }
      case 'round':
      case 'finish': {
        const winner = snapshot.cars.find((car) => car.id === this.survivor);
        if (winner) this.stadium.show(winner.name, winner.color, `${winner.score}`);
        this.stadium.cheer(this.seconds, 3);
        return true;
      }
      case 'explosion':
        this.light(p, '#ff9b3c', 60 + strength * 110);
        this.ripple(p, '#ffcf87', 9, 0.45);
        return false;
      case 'collision':
        if (event.text === 'ram') {
          debris.sparks(p, Math.round(5 + strength * 12));
          shake.trigger(strength * 0.4, distance);
          if (strength > 0.6) this.light(p, '#ffe2b0', 40);
        }
        return false;
      default:
        return false;
    }
  }
  update(
    dt: number,
    tick: number,
    calm: boolean,
    live: boolean,
    match: number,
    debris: DebrisEffects,
    marks: RoadEffects,
  ) {
    this.seconds += dt;
    const drops = this.state?.drops ?? [];
    this.floor.update(drops, tick, this.seconds, calm);
    this.stadium.update(this.seconds, calm, match);
    this.hazards?.update(this.state, tick, this.seconds, dt, live && !calm);
    const down = new Set(drops.filter(([, at]) => tick >= at).map(([id]) => id));
    for (const id of down) {
      if (this.fallen.has(id)) continue;
      this.fallen.add(id);
      marks.removeWhere((p) => {
        const plate = plateAt(p);
        return !!plate && plate !== 'core' && plate.id === id;
      });
      if (live) debris.cloud({ ...PLATES[id].center, y: -0.6 }, '#8d7a6c', 5, 4);
    }
    for (const id of this.fallen) if (!down.has(id)) this.fallen.delete(id);
    this.flash.intensity *= Math.exp(-dt * 7);
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const { mesh, born, size, life } = this.ripples[i],
        a = (this.seconds - born) / life;
      if (a >= 1) {
        this.root.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      mesh.scale.setScalar(1 + size * (1 - (1 - a) ** 2));
      mesh.material.opacity = (1 - a) ** 1.5;
    }
  }
  /** Camera for a running match. At the end of a round it closes in on the survivor. */
  follow(
    cars: readonly { id: string; alive: boolean; x: number; z: number }[],
    dt: number,
    fov: number,
    aspect: number,
    panel: boolean,
  ) {
    const winner = cars.find((car) => car.id === this.survivor),
      framing = frameCars(
        winner ? [winner] : cars.filter((car) => car.alive),
        fov,
        aspect * (1 - this.camera.panel * ARENA_VIEW.panel),
      );
    if (winner) framing.distance = 27;
    this.camera.update(framing, dt, panel);
  }
  clear() {
    for (const { mesh } of this.ripples) {
      this.root.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.ripples.length = 0;
    this.fallen.clear();
    this.flash.intensity = 0;
  }
}
