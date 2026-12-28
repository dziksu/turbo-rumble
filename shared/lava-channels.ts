import { CatmullRomCurve3, ShapeUtils, Vector2, Vector3 } from 'three';
import { inForestRiver, type ForestRiver, type RiverSection } from './forest-river.ts';

interface RoutePoint {
  p: Vector3;
  n: Vector3;
  width: number;
}
export interface LavaSection extends RiverSection {
  /** Height of the molten surface; it falls all the way from the volcano to the sea. */
  y: number;
  /** Top of the basalt levee. Equal to the ground where the lava runs below it. */
  crest: number;
}
export interface LavaChannel extends ForestRiver {
  sections: LavaSection[];
}
/** The mountain covers the beginning of every channel, so the two shapes join without a seam. */
export const VOLCANO_FOOT = 92;
export const VOLCANO_RIM = 21;
export const VOLCANO_HEIGHT = 78;
const ABOVE_FALL = 2.6,
  LEVEL_AT_ROAD = -1.6,
  LEVEL_AT_SEA = -1.74,
  FALL_TOP = 27,
  FALL_BOTTOM = 20;

/** Smooth flank without gullies: steep under the rim and flattening towards the foot. */
export function volcanoProfile(radius: number) {
  const x = Math.max(0, Math.min(1, (radius - VOLCANO_RIM) / (VOLCANO_FOOT - VOLCANO_RIM)));
  return VOLCANO_HEIGHT * (0.85 * (1 - x) ** 1.75 + 0.15 * (1 - x));
}
const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

/** Dry land is flat; beyond the coast line the beach slopes under the sea. */
export const shoreHeight = (p: Vector3, islandRadius: number, groundY: number) =>
  groundY - Math.max(0, Math.min(1, (Math.hypot(p.x, p.z) - islandRadius) / 6)) * 1.8;

/**
 * One river per jump: radial out of the mountain, a bend, a lava fall, then a straight reach
 * that keeps the take-off and landing lines exact, and finally the ocean.
 */
export function createLavaChannels(
  gaps: { s: number; length: number }[],
  sample: (s: number) => RoutePoint,
  center: Vector3,
  islandRadius: number,
  groundY: number,
): LavaChannel[] {
  return gaps.map((gap, index) => {
    const road = sample(gap.s);
    const middle = road.p.clone().setY(0);
    const outward = road.n.clone();
    if (outward.dot(middle.clone().sub(center)) < 0) outward.negate();
    const across = new Vector3(outward.z, 0, -outward.x);
    const from = (along: number, side = 0) =>
      middle.clone().addScaledVector(outward, along).addScaledVector(across, side);
    const inner = middle.distanceTo(center);
    const bend = index % 2 ? -1 : 1;
    const start = center
      .clone()
      .setY(0)
      .lerp(from(-inner * 0.4, bend * 6), (VOLCANO_FOOT - 14) / (inner * 0.6));
    const radial = start.clone().sub(center).setY(0).normalize();
    const curve = new CatmullRomCurve3(
      [
        start.clone().addScaledVector(radial, -12),
        start,
        start.clone().addScaledVector(radial, 14),
        from(-58, bend * 11),
        from(-32),
        from(-22),
        middle,
        from(22),
        from(30, bend * 1.5),
        from(islandRadius + 18 - inner, bend * 7),
      ],
      false,
      'centripetal',
    );
    const total = curve.getLength(),
      count = Math.ceil(total / 3);
    const points = Array.from({ length: count + 1 }, (_, i) => curve.getPointAt(i / count));
    const distances = points.map((_, i) => (i / count) * total);
    const crossing = distances.reduce(
      (best, _, i) => (points[i].distanceTo(middle) < points[best].distanceTo(middle) ? i : best),
      0,
    );
    const sections = points.map((p, i): LavaSection => {
      const t = curve
        .getTangentAt(i / count)
        .setY(0)
        .normalize();
      const upstream = distances[crossing] - distances[i];
      const near = Math.abs(upstream);
      const widening = smooth((near - 25) / 16);
      const sea = smooth((p.length() - islandRadius - 2) / 13);
      const shore = smooth((p.length() - islandRadius + 14) / 30);
      const halfWidth =
        gap.length / 2 + 0.08 + widening * (1.6 + Math.sin(distances[i] * 0.09) * 0.7) + shore * 5;
      const source = volcanoProfile(points[0].distanceTo(center.clone().setY(0))) - 1;
      const above =
        ABOVE_FALL +
        (source - ABOVE_FALL) *
          Math.max(0, (upstream - FALL_TOP) / (distances[crossing] - FALL_TOP));
      const y =
        upstream > 0
          ? LEVEL_AT_ROAD +
            (above - LEVEL_AT_ROAD) * smooth((upstream - FALL_BOTTOM) / (FALL_TOP - FALL_BOTTOM))
          : LEVEL_AT_ROAD +
            (LEVEL_AT_SEA - LEVEL_AT_ROAD) * Math.min(1, -upstream / (total - distances[crossing]));
      return {
        p: p.setY(0),
        t,
        n: new Vector3(t.z, 0, -t.x),
        halfWidth,
        distance: distances[i],
        // The mouth dips under the waves instead of ending as a slab.
        y: y - sea * 0.7,
        crest: Math.max(
          shoreHeight(p, islandRadius, groundY),
          upstream > 0
            ? groundY + (above + 0.75 - groundY) * smooth((upstream - FALL_BOTTOM + 1) / 17)
            : -Infinity,
        ),
      };
    });
    return { sections, length: total };
  });
}
export const inChannels = (
  channels: readonly ForestRiver[],
  p: { x: number; z: number },
  radius = 0,
) => channels.some((channel) => inForestRiver(channel, p, radius));

/** Outer edge of the levee; the slope is gentle enough to read as solidified lava. */
export const leveeWidth = (section: LavaSection, groundY: number) =>
  0.5 + (section.crest - groundY) * 1.7;

/** Raised banks as one solid surface. Below ground level the open cut itself is the bank. */
export function leveeGeometry(channels: readonly LavaChannel[], groundY: number) {
  const vertices: number[] = [],
    indices: number[] = [];
  for (const { sections } of channels)
    for (const side of [-1, 1])
      for (let i = 1; i < sections.length; i++) {
        const pair = [sections[i - 1], sections[i]];
        if (pair.every((s) => s.crest < groundY + 0.05)) continue;
        const v = vertices.length / 3;
        for (const s of pair)
          for (const [offset, height] of [
            [s.halfWidth, s.crest],
            [s.halfWidth + leveeWidth(s, groundY), groundY - 0.05],
          ]) {
            const p = s.p.clone().addScaledVector(s.n, side * offset);
            vertices.push(p.x, height, p.z);
          }
        if (side > 0) indices.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
        else indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

interface GroundPoint {
  x: number;
  z: number;
}
function crossingOf(a: Vector3, b: Vector3, c: GroundPoint, d: GroundPoint) {
  const rx = b.x - a.x,
    rz = b.z - a.z,
    sx = d.x - c.x,
    sz = d.z - c.z,
    det = rx * sz - rz * sx;
  if (Math.abs(det) < 1e-9) return null;
  const u = ((c.x - a.x) * sz - (c.z - a.z) * sx) / det,
    v = ((c.x - a.x) * rz - (c.z - a.z) * rx) / det;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { u, v } : null;
}
/**
 * Island outline with every channel cut into it as an inlet, triangulated once. `shores` are the
 * remaining coast lines between river mouths, shared with the beach so no slit can open.
 */
export function lavaIslandTerrain(
  channels: readonly LavaChannel[],
  radius: number,
  y: number,
  sides = 64,
) {
  const coast: GroundPoint[] = Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return { x: Math.sin(a) * radius, z: Math.cos(a) * radius };
  });
  const inlets = channels.map((channel) => {
    const banks = [-1, 1].map((side) => {
      const bank = channel.sections.map((s) =>
        s.p.clone().addScaledVector(s.n, side * s.halfWidth),
      );
      for (let i = bank.length - 1; i > 0; i--)
        for (let e = 0; e < sides; e++) {
          const hit = crossingOf(bank[i - 1], bank[i], coast[e], coast[(e + 1) % sides]);
          if (hit)
            return {
              at: e + hit.v,
              line: [...bank.slice(0, i), bank[i - 1].clone().lerp(bank[i], hit.u)],
            };
        }
      throw new Error('Lava channel does not reach the sea');
    });
    // Walk the coast in increasing order: enter along the first bank, return along the second.
    const span = (banks[1].at - banks[0].at + sides) % sides;
    const [enter, leave] = span < sides / 2 ? banks : [banks[1], banks[0]];
    return { enter, leave };
  });
  inlets.sort((a, b) => a.enter.at - b.enter.at);
  const outline: GroundPoint[] = [],
    shores: GroundPoint[][] = [];
  inlets.forEach((inlet, index) => {
    outline.push(...inlet.enter.line.slice().reverse(), ...inlet.leave.line);
    const next = inlets[(index + 1) % inlets.length];
    const shore: GroundPoint[] = [inlet.leave.line.at(-1)!];
    const end = next.enter.at + (next.enter.at <= inlet.leave.at ? sides : 0);
    for (let e = Math.floor(inlet.leave.at) + 1; e < end; e++) {
      shore.push(coast[e % sides]);
      outline.push(coast[e % sides]);
    }
    shore.push(next.enter.line.at(-1)!);
    shores.push(shore);
  });
  const vertices = outline.flatMap((p) => [p.x, y, p.z]),
    indices: number[] = [];
  for (const [a, b, c] of ShapeUtils.triangulateShape(
    outline.map((p) => new Vector2(p.x, p.z)),
    [],
  )) {
    const [pa, pb, pc] = [outline[a], outline[b], outline[c]];
    const up = (pb.z - pa.z) * (pc.x - pa.x) - (pb.x - pa.x) * (pc.z - pa.z);
    if (Math.abs(up) < 1e-7) continue;
    if (up > 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  }
  return {
    terrain: { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) },
    shores,
  };
}
