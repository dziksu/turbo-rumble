import * as T from 'three';
import { SceneryModel } from './scenery-geometry.ts';
import { BREAKABLE_TYPES, type BreakableKind } from '../shared/breakables.ts';
import type { MapId } from '../shared/maps.ts';
import type { TrackEventSite } from '../shared/track-events.ts';

const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const WOOD: Record<MapId, [light: string, dark: string]> = {
  desert: ['#d39a55', '#8d5a30'],
  forest: ['#b98a56', '#6d4a2f'],
  volcano: ['#cdbb5e', '#7f7c34'],
};
/** Models stand on y = 0 and match the authoritative size of their kind. */
export function breakableGeometry(kind: BreakableKind, map: MapId) {
  const m = new SceneryModel(),
    [w, h, d] = BREAKABLE_TYPES[kind].size,
    [light, dark] = WOOD[map];
  switch (kind) {
    case 'fence':
      if (map === 'volcano') {
        for (let i = 0; i < 9; i++)
          m.beam(
            V(-w / 2 + 0.15 + i * 0.275, 0, 0),
            V(-w / 2 + 0.15 + i * 0.275, h + (i % 3) * 0.12, 0),
            0.13,
            i % 2 ? light : '#e2cf79',
            6,
          );
        for (const y of [0.4, 0.95]) m.box(w, 0.12, 0.14, 0, y, 0.14, '#a5543a');
      } else {
        for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) m.box(0.2, h + 0.2, 0.2, x, h / 2, 0, dark);
        for (const [i, y] of [0.35, 0.75, 1.12].entries())
          m.box(w, 0.24, 0.1, 0, y, 0.1, i % 2 ? '#e3b878' : light);
        m.box(w * 0.95, 0.16, 0.08, 0, 0.72, -0.08, '#c94f34', 0);
      }
      break;
    case 'crate':
      m.box(w * 0.94, h * 0.94, d * 0.94, 0, h / 2, 0, light);
      for (const y of [0.1, h - 0.1]) {
        for (const z of [-1, 1]) m.box(w, 0.2, 0.1, 0, y, (z * d) / 2, dark);
        for (const x of [-1, 1]) m.box(0.1, 0.2, d, (x * w) / 2, y, 0, dark);
      }
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          m.box(0.2, h, 0.2, x * (w / 2 - 0.06), h / 2, z * (d / 2 - 0.06), dark);
      break;
    case 'supply':
      // Same gold as the pickup markers, so the reward reads from the race camera.
      m.box(w * 0.94, h * 0.94, d * 0.94, 0, h / 2, 0, '#1d6f7a');
      for (const y of [0.12, h - 0.12]) m.box(w, 0.24, d, 0, y, 0, '#ffc53d');
      m.box(0.34, h + 0.06, d + 0.05, 0, h / 2, 0, '#ffc53d');
      m.box(w + 0.05, h + 0.06, 0.34, 0, h / 2, 0, '#ffc53d');
      m.add(new T.OctahedronGeometry(0.5), '#fff1b0', V(0, h + 0.55, 0));
      break;
    case 'hay':
      m.box(w, h, d, 0, h / 2, 0, '#e3b448');
      for (const x of [-0.5, 0.5]) m.box(0.1, h + 0.05, d + 0.05, x, h / 2, 0, '#9c4d2e');
      for (let i = 0; i < 6; i++)
        m.box(0.5, 0.12, 0.14, (i % 3) * 0.6 - 0.6, h + 0.02, (i % 2) * 0.5 - 0.25, '#f4d274', i);
      break;
    case 'cactus':
      m.beam(V(0, 0, 0), V(0, h, 0), 0.42, '#4f8a43', 8);
      m.add(new T.IcosahedronGeometry(0.36, 1), '#6fa653', V(0, h, 0));
      m.beam(V(0, 1.1, 0), V(0.75, 1.3, 0), 0.24, '#4f8a43', 7);
      m.beam(V(0.72, 1.2, 0), V(0.75, 2.2, 0), 0.24, '#5c9a4c', 7);
      m.beam(V(0, 0.8, 0), V(-0.7, 0.95, 0), 0.22, '#4f8a43', 7);
      m.beam(V(-0.68, 0.88, 0), V(-0.7, 1.7, 0), 0.22, '#5c9a4c', 7);
      m.add(new T.IcosahedronGeometry(0.2, 0), '#ef6f8c', V(0.1, h + 0.35, 0.1));
      break;
    case 'sign':
      for (const x of [-0.75, 0.75]) m.box(0.16, 1.5, 0.16, x, 0.75, 0, dark);
      m.box(w, 1, 0.16, 0, 1.6, 0, map === 'forest' ? '#e6d2a0' : '#f0dcae');
      m.box(w + 0.1, 0.14, 0.2, 0, 2.1, 0, '#c2482f');
      m.box(w + 0.1, 0.14, 0.2, 0, 1.1, 0, '#c2482f');
      for (const y of [1.45, 1.75]) m.box(1.4, 0.13, 0.2, 0, y, 0, '#5a3a26');
      break;
    case 'woodpile':
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 3 - row; i++) {
          const y = 0.25 + row * 0.42,
            z = (i - (2 - row) / 2) * 0.46;
          m.beam(V(-w / 2, y, z), V(w / 2, y, z), 0.24, i % 2 ? '#7c5637' : '#8d6340', 7);
          for (const x of [-1, 1])
            m.add(
              new T.CylinderGeometry(0.19, 0.19, 0.04, 7),
              '#e4c48c',
              V((x * w) / 2, y, z),
              new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2),
            );
        }
      break;
    case 'mushroom':
      m.beam(V(0, 0, 0), V(0, 1.15, 0), 0.36, '#f2e6c8', 8);
      m.add(
        new T.SphereGeometry(0.95, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2),
        '#d7452f',
        V(0, 1, 0),
      );
      m.add(new T.CylinderGeometry(0.94, 0.5, 0.14, 9), '#f0d9b0', V(0, 0.96, 0));
      for (let i = 0; i < 6; i++)
        m.add(
          new T.IcosahedronGeometry(0.13, 0),
          '#fff4de',
          V(
            Math.cos(i * 1.05) * (0.42 + (i % 2) * 0.3),
            1.78 - (i % 2) * 0.22,
            Math.sin(i * 1.05) * (0.42 + (i % 2) * 0.3),
          ),
        );
      break;
    case 'tiki':
      m.beam(V(0, 0, 0), V(0, h - 0.4, 0), 0.5, '#8a5a34', 8);
      m.box(1.05, 0.2, 1.05, 0, 0.9, 0, '#c8793f');
      m.box(1.15, 0.24, 1.1, 0, h - 0.35, 0, '#c8793f');
      for (const x of [-0.24, 0.24]) {
        m.box(0.26, 0.26, 0.2, x, 1.95, 0.46, '#fff0c4');
        m.box(0.26, 0.26, 0.2, x, 1.95, -0.46, '#fff0c4');
      }
      for (const z of [-0.46, 0.46]) m.box(0.7, 0.32, 0.2, 0, 1.4, z, '#e4482f');
      for (let i = 0; i < 5; i++)
        m.add(
          new T.ConeGeometry(0.16, 0.7, 4),
          i % 2 ? '#57a14d' : '#83c25a',
          V((i - 2) * 0.2, h + 0.1, 0),
        );
      break;
    case 'parasol':
      m.beam(V(0, 0, 0), V(0, h, 0), 0.08, '#f1e4c4', 6);
      m.add(new T.ConeGeometry(1.3, 0.7, 8), '#f2553d', V(0, h - 0.25, 0));
      m.add(new T.ConeGeometry(0.75, 0.42, 8), '#fff2d2', V(0, h - 0.06, 0));
      m.box(1.7, 0.16, 0.6, 0.2, 0.35, 0.8, '#39a7a5');
      m.box(0.5, 0.5, 0.5, -0.6, 0.25, -0.5, '#ffc857');
      break;
  }
  return m.finish();
}

/** Toppling objects: origin in the middle, foot at -length/2, tip at +length/2. */
export function toppleGeometry(site: TrackEventSite) {
  const m = new SceneryModel(),
    half = site.length / 2,
    length = site.length;
  if (site.kind === 'tree') {
    // A dying rust-coloured pine: players learn which tree on the roadside is the dangerous one.
    m.beam(V(0, -half, 0), V(0, half * 0.9, 0), 0.55, '#6b4630', 8);
    m.add(new T.CylinderGeometry(0.42, 0.62, 0.5, 8), '#e6c58d', V(0, -half + 1.1, 0));
    for (let i = 0; i < 5; i++) {
      const f = i / 4,
        r = 2.3 - f * 1.5;
      m.add(
        new T.ConeGeometry(r, length * 0.2, 7),
        ['#a3552b', '#b8672f', '#c97c35', '#d8923e', '#e8ab4c'][i],
        V(0, -half + length * (0.4 + f * 0.5), 0),
        new T.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 0.7),
      );
    }
  } else if (site.kind === 'palm') {
    for (let i = 0; i < 9; i++)
      m.beam(
        V(0, -half + (i / 9) * length * 0.95, 0),
        V(0, -half + ((i + 1.08) / 9) * length * 0.95, 0),
        0.52 - i * 0.02,
        i % 2 ? '#8a6238' : '#a87a48',
        7,
      );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2,
        tip = V(Math.cos(a) * 3, half * 0.95 - 0.9, Math.sin(a) * 3);
      const mid = V(Math.cos(a) * 1.6, half * 0.95 + 0.7, Math.sin(a) * 1.6);
      m.beam(V(0, half * 0.9, 0), mid, 0.24, '#d29a35', 4);
      m.beam(mid, tip, 0.36, i % 2 ? '#b9a03c' : '#7fae49', 4);
    }
    for (let i = 0; i < 4; i++)
      m.add(
        new T.IcosahedronGeometry(0.34, 0),
        '#5d3c26',
        V(Math.cos(i * 1.6) * 0.55, half * 0.86, Math.sin(i * 1.6) * 0.55),
      );
  } else if (site.kind === 'tower') {
    const tank = 3.1,
      top = half - 0.9;
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        m.beam(V(x * 1.1, -half, z * 1.1), V(x * 0.95, top - tank, z * 0.95), 0.17, '#7a4b2a', 6);
    for (let y = -half + 1; y < top - tank - 0.6; y += 1.7)
      for (const z of [-1, 1]) {
        m.beam(V(-1.05, y, z * 1.05), V(1.05, y + 1.5, z * 1.05), 0.09, '#b27a42', 4);
        m.beam(V(z * 1.05, y + 1.5, -1.05), V(z * 1.05, y, 1.05), 0.09, '#b27a42', 4);
      }
    m.box(3.2, 0.25, 3.2, 0, top - tank, 0, '#8d5a30');
    m.add(new T.CylinderGeometry(1.6, 1.7, tank, 12), '#c58343', V(0, top - tank / 2, 0));
    for (const y of [0.35, tank / 2, tank - 0.35])
      m.add(new T.CylinderGeometry(1.74, 1.74, 0.18, 12), '#4b3a34', V(0, top - y, 0));
    m.add(new T.ConeGeometry(2, 1, 12), '#a33e2a', V(0, top + 0.45, 0));
  } else {
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      const h = length / parts;
      m.add(
        new T.CylinderGeometry(1.05 - i * 0.05, 1.12 - i * 0.05, h * 0.94, 6),
        i % 2 ? '#4b4f58' : '#5d5a66',
        V(Math.sin(i * 2) * 0.1, -half + (i + 0.5) * h, Math.cos(i * 2) * 0.1),
        new T.Quaternion().setFromAxisAngle(V(0, 1, 0), i * 0.3),
      );
      if (i)
        m.add(new T.CylinderGeometry(0.98, 0.98, h * 0.1, 6), '#ff7a2c', V(0, -half + i * h, 0));
    }
  }
  return m.finish();
}

/** An uneven boulder with a stable silhouette per seed. */
export function boulderGeometry(radius: number, seed: number, colors: readonly string[]) {
  const source = new T.IcosahedronGeometry(radius, 1).toNonIndexed(),
    position = source.getAttribute('position'),
    tint = new Float32Array(position.count * 3),
    p = new T.Vector3(),
    color = new T.Color();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    // Equal corners get equal offsets, so faces stay joined.
    const key = Math.round(p.x * 50) * 0.13 + Math.round(p.y * 50) * 0.37 + Math.round(p.z * 50);
    const n = Math.sin(key * 1.7 + seed * 3.1) * 0.5 + 0.5;
    p.multiplyScalar(0.86 + n * 0.2);
    position.setXYZ(i, p.x, p.y, p.z);
    color.set(colors[Math.floor(i / 3 + seed) % colors.length]);
    color.toArray(tint, i * 3);
  }
  source.setAttribute('color', new T.BufferAttribute(tint, 3));
  source.deleteAttribute('uv');
  source.computeVertexNormals();
  source.computeBoundingSphere();
  return source;
}
export function rollingLogGeometry(length: number, radius: number) {
  const m = new SceneryModel(),
    along = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  m.add(new T.CylinderGeometry(radius, radius, length, 10), '#83583a', V(0, 0, 0), along);
  for (const side of [-1, 1]) {
    const z = (side * length) / 2;
    m.add(
      new T.CylinderGeometry(radius * 0.92, radius * 0.92, 0.05, 10),
      '#e6c58d',
      V(0, 0, z),
      along,
    );
    m.add(
      new T.CylinderGeometry(radius * 0.5, radius * 0.5, 0.08, 10),
      '#b98a56',
      V(0, 0, z),
      along,
    );
  }
  // Bark ridges make the rotation visible.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    m.box(0.14, 0.14, length * 0.92, Math.cos(a) * radius, Math.sin(a) * radius, 0, '#5d3d28');
  }
  return m.finish();
}
