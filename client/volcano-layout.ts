import { Vector3 } from 'three';
import type { Track } from '../shared/track.ts';
import { BIOME_GROUND_Y, VOLCANO_ISLAND_RADIUS } from '../shared/biome-layout.ts';
import { VOLCANO_FOOT, inChannels, leveeWidth } from '../shared/lava-channels.ts';

export interface IslandPose {
  position: Vector3;
  yaw: number;
  scale: number;
  variant: number;
}
export const CRATER_RADIUS = VOLCANO_FOOT + 4;
const fract = (n: number) => n - Math.floor(n);
const noise = (i: number, salt: number) => fract(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

/** Decorative island only: the road, terrain colliders, jumps and hazards stay authoritative. */
export function createVolcanoLayout(track: Track) {
  const center = track.OVERVIEW_CENTER;
  const access = Array.from({ length: 12 }, (_, i) =>
    track.trackAt(((i + 0.33) / 12) * track.TRACK_LENGTH),
  ).flatMap((at) =>
    [-1, 1].map((side) => ({
      origin: at.p.clone().addScaledVector(at.n, side * (at.width + 4)),
      direction: at.n.clone().multiplyScalar(side),
      across: at.t.clone(),
      halfWidth: 7,
      length: 44,
    })),
  );
  const inAccess = (p: Vector3, r = 0) =>
    access.some((a) => {
      const dx = p.x - a.origin.x,
        dz = p.z - a.origin.z,
        d = dx * a.direction.x + dz * a.direction.z;
      return (
        d >= -r && d < a.length + r && Math.abs(dx * a.across.x + dz * a.across.z) < a.halfWidth + r
      );
    });
  const channels = track.biome!.lava;
  /** Six extra metres cover the levees beside the raised reach. */
  const inLava = (p: Vector3, r = 0) => inChannels(channels, p, r + 6);
  const clearance = (p: Vector3) => {
    const pr = track.projectOnTrack(p);
    return pr.distance - track.trackAt(pr.s).width;
  };
  const byProp = (p: Vector3, r: number) =>
    track.biome!.props.some(
      (prop) => prop.position.distanceTo(p) < Math.hypot(prop.size.x, prop.size.z) / 2 + r + 3,
    );
  const safe = (p: Vector3, r: number) =>
    Math.hypot(p.x, p.z) < VOLCANO_ISLAND_RADIUS - 5 - r &&
    p.distanceTo(center) > CRATER_RADIUS + r + 3 &&
    clearance(p) > r + 5 &&
    !inLava(p, r) &&
    !byProp(p, r) &&
    !inAccess(p, r);
  const trees: IslandPose[] = [],
    rocks: IslandPose[] = [],
    plants: IslandPose[] = [],
    reef: IslandPose[] = [],
    furniture: IslandPose[] = [];
  for (let i = 0; i < 3000; i++) {
    const p = new Vector3((noise(i, 1) * 2 - 1) * 235, BIOME_GROUND_Y, (noise(i, 2) * 2 - 1) * 235);
    if (!safe(p, 4.5) || noise(i, 3) > 0.95 || trees.some((t) => t.position.distanceTo(p) < 6.1))
      continue;
    trees.push({
      position: p,
      yaw: noise(i, 4) * Math.PI * 2,
      scale: 0.8 + noise(i, 5) * 0.55,
      variant: i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0,
    });
  }
  for (let i = 0; i < 1900; i++) {
    const p = new Vector3((noise(i, 7) * 2 - 1) * 234, BIOME_GROUND_Y, (noise(i, 8) * 2 - 1) * 234);
    const scale = 0.8 + noise(i, 9) * 2.2;
    if (i % 5 === 0 && safe(p, scale * 2.2))
      rocks.push({ position: p, yaw: noise(i, 10) * 6.28, scale, variant: i % 2 });
    else if (safe(p, 1.4))
      plants.push({
        position: p,
        yaw: noise(i, 11) * 6.28,
        scale: 0.7 + noise(i, 12) * 1.2,
        variant: i % 4,
      });
  }
  // Cooled blocks line the outside of both levees; jump lanes and the road stay clear.
  for (const [index, channel] of channels.entries())
    for (const [i, section] of channel.sections.entries())
      for (const side of [-1, 1]) {
        if ((i + index) % 2) continue;
        const scale = 0.9 + noise(i, side + index) * 1.1;
        const p = section.p
          .clone()
          .addScaledVector(
            section.n,
            side * (section.halfWidth + leveeWidth(section, BIOME_GROUND_Y) + scale * 1.5 + 0.4),
          )
          .setY(BIOME_GROUND_Y);
        if (
          clearance(p) < 9 ||
          p.distanceTo(center) < CRATER_RADIUS + 3 ||
          byProp(p, 3) ||
          inAccess(p, 3) ||
          Math.hypot(p.x, p.z) > 230
        )
          continue;
        rocks.push({ position: p, yaw: i * 1.17, scale, variant: 0 });
      }
  for (let i = 0; i < 66; i++) {
    const a = i * 2.399,
      r = 245 + noise(i, 21) * 19;
    const position = new Vector3(Math.sin(a) * r, -2.1, Math.cos(a) * r);
    if (inLava(position, 4)) continue;
    reef.push({
      position,
      yaw: a,
      scale: 1.6 + noise(i, 22) * 2.3,
      variant: 0,
    });
  }
  for (const [i, prop] of track.biome!.props.entries())
    if (prop.kind === 'hut') {
      const p = prop.position
        .clone()
        .add(new Vector3(prop.size.x * 0.75, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), prop.yaw));
      if (clearance(p) > 6 && !inLava(p, 4))
        furniture.push({ position: p, yaw: prop.yaw, scale: 1, variant: i % 2 });
    }
  // Steam rises where lava falls towards the road and where it meets the sea.
  const vents = channels.flatMap(({ sections }) => {
    const fall = sections.findIndex((section) => section.y < -1.5);
    return [sections[fall], sections.at(-2)!].map(({ p, y }) => p.clone().setY(y));
  });
  return { trees, rocks, plants, reef, furniture, vents, access, inAccess, inLava, clearance };
}
