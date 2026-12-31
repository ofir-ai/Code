import * as house from './models-house';
import type * as THREE from 'three';
import { PROP_DEFS, type PropDef, type PropKind, type PropShape } from '../../shared/terrain';
import { hash2, valueNoise } from '../../shared/rng';
import { ModelBuilder, RIG, displace, facet, rawLathe, rawSphere, type Model, type Place, type Style, type V3 } from './geo';
import { bottleCap, crayon, lump, rnd, scatter } from './kit';
import { antEgg, cocoon, glowcap, root } from './models-fungus';
import { crate, paintCan, shelf, workLamp } from './models-indoor';
import { TOY } from './palette';

/**
 * Backyard scenery. Local footprint always matches PROP_DEFS / propExtent:
 * circles are centred, rectangles span w along x and h along z.
 */

const LEAF: Style = { color: '#5d8f36', rough: 0.55 };
const LEAF_D: Style = { color: '#3f6d2a', rough: 0.6 };
const LEAF_L: Style = { color: '#86b04a', rough: 0.5 };
const SOIL: Style = { color: '#4a3220', rough: 0.98 };
const BARK: Style = { color: '#6b4c31', rough: 0.95 };
const WOOD_END: Style = { color: '#cda468', rough: 0.85 };

/** Flat pointed leaf along +x, folded along its midrib. Two-sided. */
function leafBlade(b: ModelBuilder, len: number, width: number, s: Style, p: Place, droop = 0.4): void {
  const seg = 6;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const w = Math.sin(Math.pow(t, 0.75) * Math.PI) * width * 0.5 + 0.004;
    const y = Math.sin(t * Math.PI * 0.5) * len * 0.22 - t * t * len * droop;
    const x = t * len;
    pos.push(x, y + w * 0.35, -w, x, y, 0, x, y + w * 0.35, w);
    nor.push(0, 0.93, 0.36, 0, 1, 0, 0, 0.93, -0.36);
    if (i < seg) {
      const a = i * 3;
      for (const k of [0, 1]) idx.push(a + k, a + k + 1, a + k + 4, a + k, a + k + 4, a + k + 3);
    }
  }
  const n = pos.length / 3;
  const both: number[] = [];
  for (let i = 0; i < idx.length; i += 3) both.push(idx[i], idx[i + 1], idx[i + 2], idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  b.add({ pos: [...pos, ...pos], nor: [...nor, ...nor.map((v) => -v)], idx: both }, s, p);
}

function flower(b: ModelBuilder, p: Place, petals: Style, r: number, n = 8): void {
  b.at(p, () => {
    for (let i = 0; i < n; i++) leafBlade(b, r, r * 0.55, petals, { ry: (i / n) * Math.PI * 2, y: 0.02 * r }, 0.05);
    b.ball(r * 0.27, TOY.yellow, { y: r * 0.06, sy: 0.6 }, 10, 6);
  });
}

function rosette(b: ModelBuilder, x: number, y: number, z: number, r: number, n: number, seed: number, styles = [LEAF, LEAF_D, LEAF_L]): void {
  for (let i = 0; i < n; i++) {
    const ring = i / n;
    leafBlade(b, r * (1 - ring * 0.5) * (0.85 + rnd(i, seed) * 0.3), r * 0.36, styles[i % styles.length], {
      x, y: y + ring * r * 0.25, z, ry: i * 2.4 + rnd(i, seed + 1) * 0.4, rz: 0.25 + ring * 0.8,
    }, 0.35);
  }
}

function pot(b: ModelBuilder, r: number, h: number, s: Style): void {
  b.lathe([[0, 0], [r * 0.7, 0], [r * 0.72, h * 0.03], [r * 0.9, h * 0.78], [r * 0.985, h * 0.78], [r, h * 0.8], [r, h * 0.98], [r * 0.97, h], [r * 0.88, h], [r * 0.86, h * 0.88], [0, h * 0.88]], s, {}, 30, 25);
}

const POT_COLORS = ['#c0673c', '#b8583a', '#5f8aa0', '#d8c9a2'];

function flowerpot(v: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => 0.9 + 0.18 * valueNoise(x * 1.2 + 4, z * 1.2 + y * 0.8, 3);
  pot(b, 3, 5, { color: POT_COLORS[v % 4], rough: 0.85 });
  b.shade = null;
  b.cyl(2.62, 2.62, 0.1, SOIL, { y: 4.36 }, 26);
  scatter(b, 24, 0.2, 2.4, 0.22, SOIL, 5, 4.45);
  rosette(b, 0, 4.4, 0, 2.7, 16, 3);
  const f: Style = { color: ['#e0527a', '#f0b428', '#f3efe2', '#d8472f'][v % 4], rough: 0.6 };
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4;
    const x = Math.cos(a) * (0.7 + (i % 2) * 0.7);
    const z = Math.sin(a) * (0.7 + (i % 2) * 0.7);
    b.limb([x * 0.4, 4.4, z * 0.4], [x, 5.9 + (i % 3) * 0.35, z], 0.07, LEAF_D, 0.05, 6);
    flower(b, { x, y: 6.0 + (i % 3) * 0.35, z, rx: Math.sin(a) * 0.4, rz: -Math.cos(a) * 0.4 }, f, 0.72);
  }
  return b.build();
}

function flowerpotSmall(v: number): Model {
  const b = new ModelBuilder();
  pot(b, 1.7, 2.6, { color: POT_COLORS[(v + 1) % 4], rough: 0.85 });
  b.cyl(1.48, 1.48, 0.06, SOIL, { y: 2.27 }, 22);
  // Fat succulent.
  for (let i = 0; i < 22; i++) {
    const ring = i / 22;
    const a = i * 2.4;
    const r = 1.05 * (1 - ring);
    b.add(rawSphere(1, 8, 6), i % 3 ? { color: '#7fae78', rough: 0.45 } : { color: '#9cc48a', rough: 0.45 }, {
      x: Math.cos(a) * r, z: Math.sin(a) * r, y: 2.42 + ring * 0.75, ry: -a, rz: 0.5 + ring * 0.7, sx: 0.5, sy: 0.15, sz: 0.26,
    });
  }
  return b.build();
}

function flowerpotTipped(v: number): Model {
  const b = new ModelBuilder();
  // Lies along x with the mouth at +x; 6 long, 4.4 wide.
  b.at({ x: -2.95, y: 2.1, rz: -Math.PI / 2 - 0.07 }, () => {
    pot(b, 2.16, 4.7, { color: POT_COLORS[v % 4], rough: 0.85 });
    b.cyl(1.86, 1.86, 0.04, SOIL, { y: 4.16 }, 22);
  });
  b.shade = (x, _y, z) => 0.8 + 0.35 * valueNoise(x * 3, z * 3, 9);
  b.add(lump(1.55, 21, 0.2, 14, 8, true), SOIL, { x: 1.75, y: 0, sx: 0.85, sy: 0.62, sz: 1.15 });
  b.shade = null;
  scatter(b, 26, 0.4, 1.5, 0.2, SOIL, 6);
  b.limb([1.6, 0.7, 0.3], [2.5, 0.75, 1.1], 0.07, LEAF_D, 0.05, 6);
  rosette(b, 2.3, 0.6, 0.6, 1.0, 9, 8);
  return b.build();
}

function wateringCan(v: number): Model {
  const b = new ModelBuilder();
  const s: Style = v % 2 ? { color: '#c94f35', rough: 0.35 } : { color: '#5f9aa2', rough: 0.35, metal: 0.25 };
  const d: Style = v % 2 ? { color: '#8f3323', rough: 0.4 } : { color: '#3e6d76', rough: 0.4, metal: 0.25 };
  b.at({ x: -0.85 }, () => {
    b.lathe([[0, 0], [1.7, 0], [1.76, 0.12], [1.62, 3.0], [1.68, 3.08], [1.5, 3.2], [1.1, 3.35], [0.95, 3.35], [0.95, 3.0], [0, 3.0]], s, {}, 28, 30);
    for (const y of [0.35, 2.6]) b.torus(1.68 - y * 0.02, 0.07, d, { y, rx: Math.PI / 2 }, 6, 28);
    b.cyl(0.92, 0.92, 0.04, { color: '#28302c', rough: 0.3 }, { y: 3.02 }, 20);
    // Top and back handles.
    b.tube([[-1.0, 3.2, 0], [-0.8, 4.5, 0], [0.4, 4.9, 0], [1.25, 4.2, 0], [1.35, 3.0, 0]], 0.15, d, 26, 8);
    b.tube([[-1.55, 2.7, 0], [-1.85, 2.3, 0], [-1.88, 1.2, 0], [-1.65, 0.7, 0]], 0.15, d, 20, 8);
  });
  b.limb([0.6, 0.8, 0], [2.35, 3.5, 0], 0.34, s, 0.17, 12);
  b.at({ x: 2.28, y: 3.4, rz: -0.58 }, () => {
    b.lathe([[0.16, 0], [0.5, 0.5], [0.52, 0.56], [0, 0.66]], d, {}, 16, 40);
    for (let i = 0; i < 9; i++) b.ball(0.035, TOY.black, { x: Math.cos(i * 2.4) * 0.1 * Math.sqrt(i), z: Math.sin(i * 2.4) * 0.1 * Math.sqrt(i), y: 0.64 }, 5, 3);
  });
  return b.build();
}

const BUCKETS: [string, string][] = [['#d8472f', '#f0b428'], ['#2f7fc0', '#f3efe2'], ['#f0b428', '#d8472f'], ['#3aa37a', '#f3efe2']];

function bucket(v: number): Model {
  const b = new ModelBuilder();
  const [c, t] = BUCKETS[v % 4];
  const s: Style = { color: c, rough: 0.3 };
  const trim: Style = { color: t, rough: 0.34 };
  b.lathe([[0, 0], [1.7, 0], [1.78, 0.08], [2.2, 3.55], [2.36, 3.6], [2.4, 3.7], [2.38, 3.92], [2.28, 4], [2.12, 3.95], [2.05, 3.5], [1.7, 0.6], [0, 0.6]], s, {}, 32, 30);
  // Moulded castle battlement band.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.box(0.12, 0.55, 0.5, trim, { x: Math.cos(a) * 2.05, y: 2.2, z: Math.sin(a) * 2.05, ry: -a, rz: -0.12 }, 0.04);
  }
  b.torus(2.02, 0.07, trim, { y: 1.85, rx: Math.PI / 2 }, 6, 32);
  // Sand left inside, and the handle folded down.
  b.add(lump(1.95, 12, 0.06, 20, 9, true), { color: '#dcc08a', rough: 0.98 }, { y: 2.6, sy: 0.4 });
  const pts: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push([Math.cos(a) * 2.42, 3.75 + Math.sin(a) * 1.15, Math.sin(a) * 2.0]);
  }
  b.tube(pts, 0.1, trim, 30, 7);
  return b.build();
}

function gnome(v: number): Model {
  const b = new ModelBuilder();
  const coat: Style = { color: ['#2f6fa8', '#3f8a4c', '#a8472f'][v % 3], rough: 0.45 };
  const hat: Style = { color: ['#cc3a2a', '#d8892a', '#2f6fa8'][v % 3], rough: 0.42 };
  const skin: Style = { color: '#e8b08c', rough: 0.55 };
  const beard: Style = { color: '#f2efe6', rough: 0.7 };
  b.cyl(1.55, 1.5, 0.22, { color: '#7a9a52', rough: 0.9 }, {}, 24);
  for (const s of [-1, 1]) {
    b.add(rawSphere(1, 14, 9), { color: '#4a3020', rough: 0.4 }, { x: s * 0.52, y: 0.5, z: 0.42, sx: 0.48, sy: 0.36, sz: 0.78 });
    b.cyl(0.42, 0.48, 0.7, { color: '#6a5a40', rough: 0.7 }, { x: s * 0.48, y: 0.6, z: 0.1 }, 14);
  }
  b.lathe([[0.95, 1.15], [1.18, 1.4], [1.2, 2.0], [1.0, 2.8], [0.72, 3.2], [0, 3.3]], coat, {}, 24, 50);
  b.torus(1.17, 0.13, { color: '#3a2a1c', rough: 0.5 }, { y: 1.75, rx: Math.PI / 2 }, 7, 26);
  b.box(0.42, 0.34, 0.12, TOY.brass, { y: 1.75, z: 1.2 }, 0.04);
  for (const s of [-1, 1]) {
    b.limb([s * 0.85, 2.75, 0.1], [s * 1.18, 2.0, 0.55], 0.33, coat, 0.28, 10);
    b.ball(0.27, skin, { x: s * 1.0, y: 1.82, z: 0.85 }, 10, 7);
  }
  // Head, beard, nose, hat.
  b.ball(0.78, skin, { y: 3.55 }, 18, 12);
  b.add(displace(rawSphere(1, 16, 11), (p) => { p.multiplyScalar(1 + 0.08 * Math.sin(p.x * 14)); if (p.y < 0) p.x *= 1 + p.y * 0.55; }), beard, { y: 2.95, z: 0.5, sx: 0.8, sy: 1.0, sz: 0.52 });
  b.ball(0.2, { color: '#e2987a', rough: 0.45 }, { y: 3.6, z: 0.86 }, 10, 7);
  for (const s of [-1, 1]) {
    b.add(rawSphere(1, 8, 6), beard, { x: s * 0.3, y: 3.42, z: 0.82, sx: 0.32, sy: 0.14, sz: 0.16, rz: s * -0.25 });
    b.ball(0.085, TOY.black, { x: s * 0.27, y: 3.78, z: 0.7 }, 8, 5);
  }
  b.lathe([[0.9, 0], [0.98, 0.06], [0.92, 0.2], [0.7, 0.8], [0.42, 1.55], [0.16, 2.15], [0, 2.3]], hat, { y: 3.85, rx: -0.08 }, 22, 50);
  return b.build();
}

function ball(v: number): Model {
  const b = new ModelBuilder();
  const R = 2.2;
  if (v % 2 === 1) {
    b.shade = (x, y, z) => 0.92 + 0.16 * valueNoise(x * 9, y * 9 + z * 9, 2);
    b.ball(R, { color: '#c9d943', rough: 0.95 }, { y: R }, 28, 18);
    b.shade = null;
    const seam: V3[] = [];
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * Math.PI * 2;
      const y = Math.sin(t * 2) * 0.72;
      const r = Math.sqrt(1 - y * y * 0.75);
      const n = Math.hypot(Math.cos(t) * r, y, Math.sin(t) * r);
      seam.push([((Math.cos(t) * r) / n) * R, R + (y / n) * R, ((Math.sin(t) * r) / n) * R]);
    }
    b.tube(seam, 0.07, TOY.white, 90, 5, true);
    return b.build();
  }
  const cols = [TOY.red, TOY.white, TOY.blue, TOY.white, TOY.yellow, TOY.white];
  b.at({ y: R, rx: 0.5, rz: 0.35 }, () => {
    for (let i = 0; i < 6; i++) {
      const pts: [number, number][] = [];
      for (let k = 0; k <= 16; k++) {
        const t = Math.PI * (1 - k / 16);
        pts.push([Math.max(0, Math.sin(t) * R), Math.cos(t) * R]);
      }
      b.add(rawLathe(pts, 6, 89, Math.PI / 3 + 0.001), { ...cols[i], rough: 0.22 }, { ry: (i * Math.PI) / 3 });
    }
    b.cyl(0.34, 0.34, 0.05, TOY.white, { y: R - 0.04 }, 14);
    b.cyl(0.1, 0.09, 0.08, TOY.grey, { y: R }, 8);
  });
  return b.build();
}

function boot(v: number): Model {
  const b = new ModelBuilder();
  const s: Style = { color: ['#d8a22a', '#3f7a52', '#b83f34'][v % 3], rough: 0.3 };
  const sole: Style = { color: '#3a352c', rough: 0.8 };
  // Sole along x, shaft over the heel at -x.
  const outline: [number, number][] = [[-2.9, -0.75], [-2.7, -1.0], [-1.2, -0.95], [0.4, -1.12], [2.0, -1.15], [2.8, -0.75], [2.95, 0], [2.8, 0.75], [2.0, 1.15], [0.4, 1.12], [-1.2, 0.95], [-2.7, 1.0], [-2.9, 0.75]];
  b.extrude(outline, 0.45, sole, { y: 0.24, rx: -Math.PI / 2 }, 0.05);
  b.add(rawSphere(1, 20, 12), s, { x: 1.35, y: 0.75, sx: 1.55, sy: 0.95, sz: 1.08 });
  b.add(rawSphere(1, 18, 11), s, { x: -0.6, y: 0.9, sx: 1.8, sy: 1.15, sz: 1.0 });
  b.lathe([[0.98, 0], [1.02, 1.2], [1.12, 3.2], [1.24, 3.95], [1.3, 4.05], [1.28, 4.2], [1.12, 4.2], [1.05, 3.4], [0.6, 2.4], [0, 2.3]], s, { x: -1.7, y: 0.8, rz: 0.03 }, 22, 40);
  b.torus(1.2, 0.07, sole, { x: -1.82, y: 4.55, rx: Math.PI / 2 }, 6, 22);
  b.box(0.5, 0.3, 0.12, sole, { x: -1.75, y: 3.7, z: 1.2 }, 0.04);
  for (let i = 0; i < 9; i++) for (const z of [-1, 1]) b.box(0.18, 0.2, 0.1, sole, { x: -2.3 + i * 0.6, y: 0.14, z: z * 1.05 }, 0.03);
  return b.build();
}

function sprinkler(): Model {
  const b = new ModelBuilder();
  const g: Style = { color: '#3b8f5a', rough: 0.35 };
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    b.limb([0, 0.7, 0], [Math.cos(a) * 1.0, 0.14, Math.sin(a) * 1.0], 0.17, g, 0.13, 8);
    b.cyl(0.22, 0.18, 0.12, g, { x: Math.cos(a) * 0.98, z: Math.sin(a) * 0.98 }, 12);
  }
  b.cyl(0.42, 0.32, 0.9, g, { y: 0.4 }, 16);
  b.cyl(0.24, 0.24, 0.5, TOY.brass, { y: 1.25 }, 12);
  b.rig({ mode: RIG.spin, pivot: [0, 1.8, 0], amp: 1.5, extra: 1 }, () => {
    b.cyl(0.3, 0.26, 0.24, TOY.brass, { y: 1.68 }, 14);
    b.limb([-0.95, 2.05, 0.1], [0.95, 2.05, -0.1], 0.1, TOY.brass, 0.1, 8);
    b.limb([0.95, 2.05, -0.1], [1.05, 2.3, -0.3], 0.1, TOY.orange, 0.07, 8);
    b.limb([-0.95, 2.05, 0.1], [-1.05, 2.3, 0.3], 0.1, TOY.orange, 0.07, 8);
    b.ball(0.16, TOY.brass, { y: 2.12 }, 10, 7);
  });
  return b.build();
}

function lantern(): Model {
  const b = new ModelBuilder();
  const m: Style = { color: '#3a3f3e', rough: 0.45, metal: 0.4 };
  b.lathe([[0, 0], [1.08, 0], [1.1, 0.1], [0.98, 0.3], [0.8, 0.36], [0, 0.36]], m, {}, 20, 40);
  b.cyl(0.58, 0.58, 2.0, { color: '#ffe3a0', rough: 0.2, glow: 0.5 }, { y: 0.45 }, 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.cyl(0.06, 0.06, 2.2, m, { x: Math.cos(a) * 0.82, y: 0.34, z: Math.sin(a) * 0.82 }, 6);
  }
  b.lathe([[0.95, 0], [1.1, 0.06], [1.06, 0.16], [0.4, 0.85], [0.22, 1.0], [0, 1.02]], m, { y: 2.5 }, 20, 40);
  b.torus(0.3, 0.06, m, { y: 3.72 }, 7, 16);
  return b.build();
}

function bowl(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#4f8fb5', '#c9543f', '#e6dcc4'][v % 3], rough: 0.25 };
  b.lathe([[0, 0], [2.7, 0], [2.8, 0.12], [2.55, 1.35], [2.4, 1.6], [2.2, 1.55], [2.0, 0.9], [1.6, 0.6], [0, 0.55]], c, {}, 34, 40);
  b.lathe([[2.75, 0.4], [2.68, 0.7]], TOY.white, { s: 1.012 }, 34);
  if (v % 2 === 0) b.cyl(2.08, 2.08, 0.04, { color: '#7fb6c8', rough: 0.05 }, { y: 1.12 }, 28);
  else for (let i = 0; i < 44; i++) b.add(lump(0.24, i, 0.2, 7, 5), { color: i % 2 ? '#9a5a30' : '#b57a45', rough: 0.9 }, { x: Math.cos(i * 2.4) * 0.29 * Math.sqrt(i), y: 0.95 + rnd(i, 2) * 0.2, z: Math.sin(i * 2.4) * 0.29 * Math.sqrt(i) });
  return b.build();
}

function mushroom(v: number): Model {
  const b = new ModelBuilder();
  const cap: Style = { color: ['#b5402c', '#b98a55', '#d8c8a0'][v % 3], rough: 0.4 };
  const one = (x: number, z: number, s: number) =>
    b.at({ x, z, s, rz: x * 0.2 }, () => {
      b.lathe([[0.2, 0], [0.17, 0.4], [0.15, 0.95], [0, 1.0]], { color: '#efe4cb', rough: 0.8 }, {}, 12, 60);
      b.lathe([[0.14, 0.86], [0.6, 0.92], [0.7, 1.0], [0.62, 1.3], [0.36, 1.58], [0, 1.68]], cap, {}, 18, 50);
      if (v % 3 === 0) for (let i = 0; i < 7; i++) b.ball(0.075, TOY.white, { x: Math.cos(i * 2.4) * 0.17 * Math.sqrt(i), z: Math.sin(i * 2.4) * 0.17 * Math.sqrt(i), y: 1.66 - i * 0.055, sy: 0.5 }, 7, 5);
    });
  one(0, 0, 1);
  one(0.42, 0.34, 0.55);
  one(-0.4, 0.3, 0.42);
  return b.build();
}

function stump(): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => 0.7 + 0.5 * valueNoise(Math.atan2(z, x) * 9 + 20, y * 0.8, 4);
  const raw = rawLathe([[2.55, -0.1], [2.4, 0.4], [2.28, 1.1], [2.25, 1.9], [2.18, 2.0]], 48, 80);
  displace(raw, (p) => {
    const a = Math.atan2(p.z, p.x);
    const k = 1 + 0.05 * Math.sin(a * 13) + 0.1 * Math.max(0, 0.6 - p.y) * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 29 + p.y * 3);
    p.x *= k;
    p.z *= k;
  });
  b.add(raw, BARK);
  b.shade = null;
  for (let i = 9; i > 0; i--) b.cyl((i / 9) * 2.18, (i / 9) * 2.16, 0.012, { color: i % 2 ? '#c69a5e' : '#a87a44', rough: 0.88 }, { y: 1.97 + (9 - i) * 0.007 }, 30, 0.002);
  b.box(1.9, 0.02, 0.05, { color: '#5a3d22', rough: 1 }, { x: 0.9, y: 2.05, ry: 0.5 }, 0.004);
  b.box(1.3, 0.02, 0.05, { color: '#5a3d22', rough: 1 }, { x: -0.55, y: 2.05, z: -0.3, ry: -0.4 }, 0.004);
  // Bracket fungus and moss.
  for (let i = 0; i < 3; i++) b.add(rawSphere(1, 12, 6), { color: '#d8b47a', rough: 0.8 }, { x: 0.6 + i * 0.35, y: 0.7 + i * 0.3, z: 2.2 - i * 0.2, sx: 0.5, sy: 0.1, sz: 0.36 });
  b.add(lump(0.8, 9, 0.2, 12, 7, true), { color: '#6f8f3a', rough: 0.98 }, { x: -1.4, y: 1.95, z: 0.9, sy: 0.22 });
  return b.build();
}

function plankGrain(seed: number) {
  return (x: number, y: number, z: number) => 0.84 + 0.28 * valueNoise(x * 0.7 + y * 0.35 + z * 0.35, (y + z * 1.3) * 5 + x * 0.1, seed);
}

function benchLeg(): Model {
  const b = new ModelBuilder();
  b.shade = plankGrain(3);
  const w: Style = { color: '#8a6238', rough: 0.8 };
  b.box(1.9, 9, 1.9, w, { y: 4.5 }, 0.12);
  b.box(2.0, 0.3, 2.0, { color: '#5c4022', rough: 0.9 }, { y: 0.15 }, 0.06);
  b.shade = null;
  for (const y of [7.6, 8.3]) b.cyl(0.22, 0.2, 0.14, TOY.steel, { x: 0, y, z: 0.92, rx: Math.PI / 2 }, 10);
  return b.build();
}

function benchSeat(w: number, h: number): Model {
  const b = new ModelBuilder();
  b.shade = plankGrain(5);
  const n = Math.max(2, Math.round(h / 1.7));
  for (let i = 0; i < n; i++) b.box(w, 0.6, h / n - 0.22, { color: i % 2 ? '#9a6d3e' : '#a87846', rough: 0.75 }, { y: 9.2, z: -h / 2 + (i + 0.5) * (h / n) }, 0.08);
  for (const x of [-w * 0.42, w * 0.42]) b.box(0.9, 0.5, h * 0.96, { color: '#7a552e', rough: 0.8 }, { x, y: 8.7 }, 0.06);
  return b.build();
}

function planterBox(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  b.shade = plankGrain(7);
  const s: Style = { color: '#a5733f', rough: 0.82 };
  const d: Style = { color: '#8a5c30', rough: 0.85 };
  const T = 0.28;
  for (let k = 0; k < 3; k++) {
    const y = 0.42 + k * 0.76;
    for (const z of [-1, 1]) b.box(w - 0.1, 0.7, T, k % 2 ? d : s, { y, z: z * (h / 2 - T / 2) }, 0.05);
    for (const x of [-1, 1]) b.box(T, 0.7, h - 0.1, k % 2 ? s : d, { y, x: x * (w / 2 - T / 2) }, 0.05);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.42, 2.45, 0.42, d, { x: x * (w / 2 - 0.21), y: 1.22, z: z * (h / 2 - 0.21) }, 0.05);
  b.shade = (x, _y, z) => 0.75 + 0.45 * valueNoise(x * 2.6, z * 2.6, 11);
  b.box(w - T * 2, 0.1, h - T * 2, SOIL, { y: 2.02 }, 0.02);
  b.shade = null;
  const area = (w - 1.2) * Math.max(0.6, h - 1.2);
  const n = Math.max(2, Math.min(16, Math.round(area / 1.7)));
  const petals: Style[] = [
    { color: '#e0527a', rough: 0.6 }, { color: '#f0b428', rough: 0.6 }, { color: '#8f6fd0', rough: 0.6 }, { color: '#f3efe2', rough: 0.6 },
  ];
  const cols = Math.max(1, Math.round(Math.sqrt((n * w) / h)));
  const rows = Math.max(1, Math.ceil(n / cols));
  for (let i = 0; i < cols * rows; i++) {
    const x = ((i % cols) + 0.5) / cols - 0.5 + (rnd(i, 41) - 0.5) * 0.06;
    const z = (Math.floor(i / cols) + 0.5) / rows - 0.5;
    const px = x * (w - 0.8);
    const pz = z * (h - 0.8);
    rosette(b, px, 2.05, pz, 0.85 + rnd(i, 42) * 0.35, 6, i + 50);
    if ((i + v) % 2 === 0) {
      const hh = 2.9 + rnd(i, 43) * 0.6;
      b.limb([px, 2.05, pz], [px + 0.1, hh, pz + 0.1], 0.05, LEAF_D, 0.04, 5);
      flower(b, { x: px + 0.1, y: hh, z: pz + 0.1, rx: 0.35 }, petals[(i + v) % 4], 0.46, 7);
    }
  }
  return b.build();
}

function fence(w: number, h: number): Model {
  const b = new ModelBuilder();
  b.shade = plankGrain(13);
  const n = Math.max(1, Math.round(w / 1.35));
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * pw;
    const t = 6.6 + rnd(i, 61) * 0.5;
    const hw = pw / 2 - 0.07;
    b.extrude([[-hw, 0], [hw, 0], [hw, t - 0.6], [0, t], [-hw, t - 0.6]], 0.26, { color: i % 3 ? '#b08a5a' : '#9d7746', rough: 0.85 }, { x, z: h * 0.12, rz: (rnd(i, 62) - 0.5) * 0.02 }, 0.03);
  }
  for (const y of [1.5, 4.9]) b.box(w, 0.6, 0.32, { color: '#8a6438', rough: 0.88 }, { y, z: -h * 0.2 }, 0.05);
  return b.build();
}

function brick(v: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => 0.8 + 0.4 * valueNoise(x * 4 + 9, z * 4 + y * 5, v + 2);
  b.box(3.3, 1.15, 1.6, { color: ['#a8503a', '#96452f', '#b5674a'][v % 3], rough: 0.95 }, { y: 0.58 }, 0.09);
  b.shade = null;
  for (const x of [-0.95, 0, 0.95]) {
    b.cyl(0.33, 0.33, 0.02, { color: '#2a130d', rough: 1 }, { x, y: 1.15 }, 14);
    b.torus(0.34, 0.035, { color: '#8a3e2a', rough: 0.95 }, { x, y: 1.155, rx: Math.PI / 2 }, 5, 16);
  }
  return b.build();
}

function woodenRound(b: ModelBuilder, len: number, r: number, seed: number, bark: Style, y = r): void {
  b.shade = (x, py, z) => 0.66 + 0.55 * valueNoise(x * 0.8, Math.atan2(z, py - y) * 5 + 20, seed);
  const pts: [number, number][] = [];
  for (let i = 0; i <= 8; i++) pts.push([r * (0.93 + 0.07 * hash2(i, seed, 5)), (i / 8) * len - len / 2]);
  const raw = displace(rawLathe(pts, 18, 80), (p) => {
    const a = Math.atan2(p.z, p.x);
    const k = 1 + 0.05 * Math.sin(a * 9 + p.y * 1.5);
    p.x *= k;
    p.z *= k;
  });
  b.add(raw, bark, { y, rz: -Math.PI / 2 });
  b.shade = null;
  for (const s of [-1, 1])
    for (let i = 4; i > 0; i--) b.cyl((i / 4) * r * 0.96, (i / 4) * r * 0.96, 0.02, i % 2 ? WOOD_END : { color: '#a87a44', rough: 0.88 }, { x: s * (len / 2 + (4 - i) * 0.008), y, rz: (-s * Math.PI) / 2 }, 16, 0.002);
}

function log(w: number, h: number): Model {
  const b = new ModelBuilder();
  woodenRound(b, w - 0.1, h / 2, 6, BARK, h / 2 - 0.05);
  b.limb([w * 0.18, h * 0.6, 0], [w * 0.26, h * 1.05, h * 0.42], h * 0.13, BARK, h * 0.1, 8);
  b.add(lump(h * 0.42, 4, 0.2, 10, 6, true), { color: '#7a9a40', rough: 0.98 }, { x: -w * 0.22, y: h * 0.86, z: 0.05, sx: 1.7, sy: 0.3 });
  return b.build();
}

function stick(w: number, h: number): Model {
  const b = new ModelBuilder();
  const r = Math.min(0.27, h * 0.32);
  const n = 4;
  const p: V3[] = [];
  for (let i = 0; i <= n; i++) p.push([(i / n - 0.5) * (w - r * 2), r + 0.02 + hash2(i, 3, 7) * 0.08, (hash2(i, 9, 7) - 0.5) * (h - r * 2) * 0.9]);
  b.shade = (x, y, z) => 0.75 + 0.45 * valueNoise(x * 1.2, y * 6 + z * 6, 8);
  for (let i = 0; i < n; i++) b.limb(p[i], p[i + 1], r * (1 - i * 0.09), BARK, r * (0.93 - i * 0.09), 9);
  b.limb(p[2], [p[2][0] + w * 0.13, r * 2.6, h * 0.5], r * 0.55, BARK, r * 0.3, 7);
  b.limb(p[1], [p[1][0] + w * 0.1, r * 1.9, -h * 0.55], r * 0.5, BARK, r * 0.28, 7);
  b.shade = null;
  leafBlade(b, 0.75, 0.4, LEAF, { x: p[2][0] + w * 0.12, y: r * 2.5, z: h * 0.45, ry: -0.6, rz: 0.2 });
  return b.build();
}

function rake(): Model {
  const b = new ModelBuilder();
  b.shade = plankGrain(21);
  b.limb([-5.7, 0.36, 0], [3.9, 0.36, 0], 0.27, { color: '#c08a4e', rough: 0.6 }, 0.24, 12);
  b.shade = null;
  const r: Style = { color: '#c4452f', rough: 0.4, metal: 0.2 };
  b.lathe([[0.3, 0], [0.34, 0.1], [0.3, 1.2], [0.2, 1.5]], r, { x: 3.4, y: 0.36, rz: -Math.PI / 2 }, 12);
  b.limb([4.8, 0.36, 0], [5.55, 0.42, 0], 0.13, r, 0.13, 8);
  b.box(0.34, 0.34, 1.7, r, { x: 5.7, y: 0.42 }, 0.08);
  for (let i = 0; i < 6; i++) b.limb([5.72, 0.5, -0.72 + i * 0.288], [5.86, 0.95, -0.72 + i * 0.288], 0.075, r, 0.04, 6);
  return b.build();
}

function trowel(): Model {
  const b = new ModelBuilder();
  b.lathe([[0, 0], [0.3, 0.04], [0.36, 0.25], [0.28, 0.9], [0.34, 1.5], [0.3, 2.1], [0.2, 2.2], [0, 2.2]], { color: '#c9552f', rough: 0.4 }, { x: -2.95, y: 0.42, rz: -Math.PI / 2 }, 14, 50);
  b.torus(0.12, 0.045, TOY.black, { x: -2.72, y: 0.42, ry: Math.PI / 2 }, 5, 10);
  b.tube([[-0.8, 0.42, 0], [-0.2, 0.55, 0], [0.3, 0.45, 0]], 0.13, TOY.steel, 10, 8);
  // Scooped blade, two-sided.
  const seg = 10;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const hw = 0.7 * Math.min(1, (1 - Math.pow(t, 2.6)) * 1.02) * (0.72 + 0.28 * Math.min(1, t * 4)) + 0.01;
    for (let k = 0; k <= 6; k++) {
      const u = (k / 6) * 2 - 1;
      pos.push(0.1 + t * 2.85, 0.18 + u * u * hw * 0.42 + t * 0.04, u * hw);
      const nz = -u * 0.6;
      const l = Math.hypot(1, nz);
      nor.push(0, 1 / l, nz / l);
    }
    if (i < seg)
      for (let k = 0; k < 6; k++) {
        const a = i * 7 + k;
        idx.push(a, a + 1, a + 8, a, a + 8, a + 7);
      }
  }
  const n = pos.length / 3;
  const all = [...idx];
  for (let i = 0; i < idx.length; i += 3) all.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  b.add({ pos: [...pos, ...pos.map((v, i) => (i % 3 === 1 ? v - 0.05 : v))], nor: [...nor, ...nor.map((v) => -v)], idx: all }, TOY.steel);
  b.add(lump(0.5, 5, 0.2, 10, 6, true), SOIL, { x: 1.5, y: 0.22, sx: 1.5, sy: 0.4 });
  return b.build();
}

const GLYPHS: string[][] = [
  ['010', '101', '111', '101', '101'],
  ['110', '101', '110', '101', '110'],
  ['011', '100', '100', '100', '011'],
  ['111', '001', '011', '001', '111'],
];
const BLOCK_COLORS = ['#d24a36', '#3d7fc0', '#e8a82a', '#4f9a52', '#8a5fb0'];

function letterBlock(b: ModelBuilder, size: number, v: number, p: Place): void {
  const c: Style = { color: BLOCK_COLORS[v % 5], rough: 0.5 };
  const face: Style = { color: '#ecd9ae', rough: 0.7 };
  const g = GLYPHS[v % 4];
  b.at(p, () => {
    b.box(size, size, size, face, {}, size * 0.06);
    const f = size / 2 + 0.005;
    const e = size * 0.42;
    const t = size * 0.075;
    const sides: Place[] = [{ z: f }, { x: f, ry: Math.PI / 2 }, { x: -f, ry: -Math.PI / 2 }, { z: -f, ry: Math.PI }, { y: f, rx: -Math.PI / 2 }];
    for (const s of sides)
      b.at(s, () => {
        for (const k of [-1, 1]) {
          b.box(e * 2 + t, t, 0.04, c, { y: k * e }, 0.008);
          b.box(t, e * 2 + t, 0.04, c, { x: k * e }, 0.008);
        }
        const u = size * 0.115;
        g.forEach((row, j) => [...row].forEach((ch, i) => ch === '1' && b.box(u * 1.04, u * 1.04, 0.05, c, { x: (i - 1) * u, y: (2 - j) * u }, 0.004)));
      });
  });
}

function toyBlock(v: number): Model {
  const b = new ModelBuilder();
  letterBlock(b, 1.94, v, { y: 0.97 });
  return b.build();
}

/** Interlocking studded bricks, w tiles long. */
function blockWall(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  const rows = 2;
  const rh = 1.0;
  for (let r = 0; r < rows; r++) {
    const n = Math.max(1, Math.round(w / 2));
    const bw = w / n;
    const off = r % 2 ? bw / 2 : 0;
    for (let i = 0; i < n + (off ? 1 : 0); i++) {
      const x0 = Math.max(-w / 2, -w / 2 + i * bw - off);
      const x1 = Math.min(w / 2, -w / 2 + (i + 1) * bw - off);
      if (x1 - x0 < 0.2) continue;
      const s: Style = { color: BLOCK_COLORS[(i + r * 2 + v) % 5], rough: 0.3 };
      b.box(x1 - x0 - 0.04, rh - 0.03, h - 0.06, s, { x: (x0 + x1) / 2, y: r * rh + rh / 2 }, 0.06);
      if (r === rows - 1) {
        const sn = Math.max(1, Math.round(x1 - x0));
        for (let k = 0; k < sn; k++) for (const z of [-1, 1]) b.cyl(0.29, 0.27, 0.2, s, { x: x0 + ((k + 0.5) * (x1 - x0)) / sn, y: rows * rh - 0.03, z: z * h * 0.24 }, 12, 0.04);
      }
    }
  }
  return b.build();
}

function blockTower(v: number): Model {
  const b = new ModelBuilder();
  letterBlock(b, 1.94, v, { y: 0.97 });
  letterBlock(b, 1.7, v + 1, { y: 2.8, ry: 0.35, x: 0.06 });
  letterBlock(b, 1.36, v + 2, { y: 4.34, ry: -0.3, x: -0.05, z: 0.08 });
  return b.build();
}

function dice(): Model {
  const b = new ModelBuilder();
  b.box(0.98, 0.98, 0.98, { color: '#f2ede0', rough: 0.25 }, { y: 0.49 }, 0.13);
  const pip = (p: Place, pts: [number, number][]) => b.at(p, () => pts.forEach(([x, y]) => b.cyl(0.085, 0.085, 0.02, TOY.black, { x, y, rx: Math.PI / 2 }, 10, 0.004)));
  const q = 0.24;
  pip({ y: 0.98, rx: -Math.PI / 2 }, [[-q, -q], [q, q], [0, 0], [-q, q], [q, -q]]);
  pip({ y: 0.49, z: 0.48 }, [[-q, -q], [q, q], [0, 0]]);
  pip({ y: 0.49, x: 0.48, ry: Math.PI / 2 }, [[-q, -q], [q, q], [-q, q], [q, -q]]);
  pip({ y: 0.49, x: -0.48, ry: -Math.PI / 2 }, [[-q, q], [q, -q]]);
  return b.build();
}

function domino(v: number): Model {
  const b = new ModelBuilder();
  b.box(1.5, 1.5, 0.55, { color: '#26231f', rough: 0.28 }, { y: 0.75 }, 0.07);
  for (const s of [-1, 1])
    b.at({ y: 0.75, z: s * 0.27, ry: s > 0 ? 0 : Math.PI }, () => {
      b.box(0.04, 1.2, 0.03, TOY.brass, {}, 0.004);
      const pts: [number, number][] = v % 2 ? [[-0.55, 0.4], [-0.2, -0.4], [-0.37, 0], [0.2, 0.4], [0.55, -0.4]] : [[-0.55, 0.4], [-0.2, -0.4], [0.2, 0.4], [0.55, -0.4], [0.2, -0.4], [0.55, 0.4]];
      for (const [x, y] of pts) b.cyl(0.09, 0.09, 0.02, TOY.white, { x, y, rx: Math.PI / 2 }, 10, 0.004);
    });
  return b.build();
}

function rock(r: number, seed: number, v: number, hh: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z, n) => (0.78 + 0.34 * valueNoise(x * 2.4 + 5, z * 2.4 + y * 2, seed)) * (0.82 + 0.18 * Math.max(0, n.y));
  const c = ['#9b9a90', '#8a8578', '#a89a84', '#7d8480'][v % 4];
  b.add(lump(r, seed + v * 5, 0.13, 11, 7, true, true), { color: c, rough: 0.9 }, { y: 0.02, sy: hh / r });
  if (r > 1) {
    b.add(lump(r * 0.42, seed + 3, 0.18, 8, 5, true, true), { color: c, rough: 0.9 }, { x: r * 0.72, z: r * 0.5 });
    b.shade = null;
    b.add(lump(r * 0.36, seed + 4, 0.2, 9, 6, true), { color: '#718f3c', rough: 0.98 }, { x: -r * 0.35, y: hh * 0.86, z: r * 0.1, sx: 1.5, sy: 0.28 });
  }
  return b.build();
}

function pinecone(): Model {
  const b = new ModelBuilder();
  b.at({ x: -0.95, y: 0.72, rz: -Math.PI / 2 - 0.08 }, () => {
    b.lathe([[0, 0], [0.5, 0.2], [0.62, 0.7], [0.4, 1.5], [0, 1.95]], { color: '#4b321f', rough: 0.95 }, {}, 14, 60);
    const n = 64;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = i * 2.3999;
      const y = 0.08 + t * 1.75;
      const r = Math.sin(Math.min(1, 0.22 + t * 0.92) * Math.PI) ** 0.75 * 0.68;
      b.box(0.36 - t * 0.12, 0.07, 0.34 - t * 0.14, { color: i % 3 ? '#8a5f38' : '#a5784a', rough: 0.85 }, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: -a, rz: -0.5 + t * 0.9 }, 0.03);
    }
  });
  return b.build();
}

function acorn(): Model {
  const b = new ModelBuilder();
  b.at({ x: -0.42, y: 0.42, rz: -Math.PI / 2 + 0.2 }, () => {
    b.lathe([[0.3, 0.3], [0.44, 0.45], [0.42, 0.8], [0.22, 1.08], [0.06, 1.14], [0, 1.24]], { color: '#b5803c', rough: 0.35 }, {}, 16, 50);
    b.lathe([[0.05, -0.02], [0.3, 0.02], [0.5, 0.22], [0.52, 0.42], [0.44, 0.48], [0.3, 0.44]], { color: '#6e4d2c', rough: 0.95 }, {}, 16, 40);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const t = i / 26;
      b.ball(0.07, { color: '#7d5a35', rough: 0.95 }, { x: Math.cos(a) * (0.2 + t * 0.32), y: 0.02 + t * 0.38, z: Math.sin(a) * (0.2 + t * 0.32) }, 5, 4);
    }
    b.limb([0, 0, 0], [0.06, -0.22, 0], 0.05, BARK, 0.04, 6);
  });
  return b.build();
}

function marble(v: number): Model {
  const b = new ModelBuilder();
  const c = ['#4aa0c8', '#c94f7a', '#5fb070', '#d89a3a'][v % 4];
  b.shade = (x, y, z) => 0.55 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 2 + (y - 0.55) * 5), 2);
  b.ball(0.56, { color: c, rough: 0.04 }, { y: 0.55 }, 22, 16);
  return b.build();
}

function eggshell(): Model {
  const b = new ModelBuilder();
  const s: Style = { color: '#f1e3cc', rough: 0.7 };
  const inner: Style = { color: '#fbf6ea', rough: 0.6 };
  const jag = (v: THREE.Vector3) => {
    if (v.y > 0.8) v.y += 0.24 * Math.abs(Math.sin(Math.atan2(v.z, v.x) * 5.5 + 0.4)) - 0.14;
  };
  b.at({ x: -0.1, rz: 0.16 }, () => {
    b.add(displace(rawLathe([[0, 0], [0.5, 0.1], [0.92, 0.48], [1.08, 0.95], [1.06, 1.22]], 26, 80), jag), s);
    b.add(displace(rawLathe([[1.03, 1.22], [1.03, 0.95], [0.87, 0.5], [0.45, 0.16], [0, 0.07]], 26, 80), jag), inner);
  });
  b.add(facet(lump(0.3, 2, 0.1, 6, 3)), s, { x: 0.95, y: 0.05, z: 0.75, sy: 0.2 });
  b.add(facet(lump(0.24, 5, 0.1, 6, 3)), s, { x: -0.95, y: 0.05, z: 0.8, sy: 0.2 });
  return b.build();
}

function appleCore(): Model {
  const b = new ModelBuilder();
  const skin: Style = { color: '#c23a2c', rough: 0.3 };
  const flesh: Style = { color: '#ecd9a0', rough: 0.75 };
  b.at({ rz: 0.12 }, () => {
    b.lathe([[0, 0.06], [0.45, 0.02], [0.92, 0.22], [1.02, 0.5]], skin, {}, 20, 60);
    b.lathe([[1.0, 0.5], [0.66, 0.72], [0.46, 1.05], [0.64, 1.42], [0.98, 1.6]], flesh, {}, 20, 60);
    b.lathe([[1.0, 1.6], [0.98, 1.82], [0.6, 2.02], [0.22, 1.94], [0, 1.86]], skin, {}, 20, 60);
    b.limb([0, 1.85, 0], [0.14, 2.35, 0.06], 0.05, BARK, 0.045, 6);
    for (const a of [0.7, 1.9, 3.3]) b.add(rawSphere(1, 7, 5), { color: '#3a2115', rough: 0.35 }, { x: Math.cos(a) * 0.45, y: 1.05, z: Math.sin(a) * 0.45, sx: 0.06, sy: 0.15, sz: 0.09 });
  });
  return b.build();
}

function orangePeel(): Model {
  const b = new ModelBuilder();
  const s: Style = { color: '#e8812a', rough: 0.55 };
  const w: Style = { color: '#f4e2b8', rough: 0.85 };
  // A curling strip that widens towards the middle.
  const seg = 34;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const a = t * Math.PI * 3.3;
    const r = 1.12 - t * 0.62;
    const hw = 0.3 * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) + 0.03;
    const y = 0.34 + t * 0.22;
    for (const u of [-1, 0, 1]) {
      const rr = r + (u === 0 ? 0.1 : 0);
      pos.push(Math.cos(a) * rr, y + u * hw, Math.sin(a) * rr);
      const l = Math.hypot(1, u * 0.7);
      nor.push(Math.cos(a) / l, (u * 0.7) / l, Math.sin(a) / l);
    }
    if (i < seg)
      for (const k of [0, 1]) {
        const p = i * 3 + k;
        idx.push(p, p + 1, p + 4, p, p + 4, p + 3);
      }
  }
  b.add({ pos: pos.slice(), nor: nor.slice(), idx: idx.slice() }, s);
  const rev: number[] = [];
  for (let i = 0; i < idx.length; i += 3) rev.push(idx[i], idx[i + 2], idx[i + 1]);
  b.add({ pos: pos.map((v, i) => (i % 3 === 1 ? v : v * 0.95)), nor: nor.map((v) => -v), idx: rev }, w);
  return b.build();
}

// Decoration -----------------------------------------------------------------

function leafDecor(v: number): Model {
  const b = new ModelBuilder();
  const s: Style = { color: ['#c9772c', '#a8542a', '#d8a83a', '#7f8f3a'][v % 4], rough: 0.7 };
  leafBlade(b, 2.3, 1.35, s, { x: -1.1, y: 0.08, rz: 0.06 }, 0.12);
  b.limb([-1.55, 0.06, 0.05], [1.0, 0.36, 0], 0.028, { color: '#7a4a22', rough: 0.8 }, 0.014, 5);
  return b.build();
}

function clover(v: number): Model {
  const b = new ModelBuilder();
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + v;
    const x = k ? Math.cos(a) * 0.36 : 0;
    const z = k ? Math.sin(a) * 0.36 : 0;
    const h = 0.38 + rnd(k, 71) * 0.24;
    b.limb([x * 0.5, 0, z * 0.5], [x, h, z], 0.022, LEAF_L, 0.018, 5);
    const n = k === 0 && v % 5 === 0 ? 4 : 3;
    for (let i = 0; i < n; i++) b.add(rawSphere(1, 8, 5), k % 2 ? LEAF : LEAF_D, { x: x + Math.cos((i / n) * 6.283 + a) * 0.15, y: h + 0.02, z: z + Math.sin((i / n) * 6.283 + a) * 0.15, sx: 0.15, sy: 0.022, sz: 0.15 });
  }
  if (v % 3 === 0) b.ball(0.12, { color: '#efe3ea', rough: 0.9 }, { x: 0.1, y: 0.68, z: -0.1 }, 8, 6);
  return b.build();
}

function daisy(v: number): Model {
  const b = new ModelBuilder();
  const petals: Style = { color: ['#f6f2e6', '#f0c03a', '#e79ab4'][v % 3], rough: 0.65 };
  const put = (x: number, z: number, h: number, r: number) => {
    b.limb([x * 0.4, 0, z * 0.4], [x, h, z], 0.045, LEAF_D, 0.035, 6);
    flower(b, { x, y: h, z, rx: 0.4 + z * 0.3, rz: -x * 0.4 }, petals, r, 11);
  };
  put(0.05, 0.1, 2.0, 0.52);
  put(0.5, -0.3, 1.35, 0.4);
  put(-0.45, 0.2, 1.05, 0.36);
  rosette(b, 0, 0.02, 0, 0.75, 7, 4);
  return b.build();
}

function grassTuft(v: number): Model {
  const b = new ModelBuilder();
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + v;
    leafBlade(b, 1.0 + rnd(i, 81) * 0.75, 0.13, i % 3 ? LEAF : LEAF_L, { x: Math.cos(a) * 0.12, z: Math.sin(a) * 0.12, ry: -a, rz: 0.85 + rnd(i, 82) * 0.35 }, 0.55);
  }
  return b.build();
}

function bottleCapDecor(v: number): Model {
  const b = new ModelBuilder();
  const s = [TOY.red, TOY.blue, TOY.yellow, TOY.white][v % 4];
  if (v % 2) b.at({ y: 0.21, rx: Math.PI, rz: 0.08 }, () => bottleCap(b, 0.46, s, {}));
  else bottleCap(b, 0.46, s, { rz: 0.05 });
  return b.build();
}

function twig(): Model {
  const b = new ModelBuilder();
  b.limb([-0.8, 0.06, 0], [0, 0.1, 0.12], 0.05, BARK, 0.045, 6);
  b.limb([0, 0.1, 0.12], [0.8, 0.07, -0.02], 0.045, BARK, 0.03, 6);
  b.limb([0, 0.1, 0.12], [0.35, 0.16, 0.5], 0.03, BARK, 0.02, 5);
  return b.build();
}

function petal(v: number): Model {
  const b = new ModelBuilder();
  leafBlade(b, 0.85, 0.62, { color: ['#e78aa8', '#f4e6ec', '#f0c03a'][v % 3], rough: 0.6 }, { x: -0.4, y: 0.05 }, -0.1);
  return b.build();
}

type Factory = (p: { v: number; w: number; h: number }) => Model;

const FACTORIES: Record<PropKind, Factory> = {
  flowerpot: (p) => flowerpot(p.v),
  flowerpotSmall: (p) => flowerpotSmall(p.v),
  flowerpotTipped: (p) => flowerpotTipped(p.v),
  wateringCan: (p) => wateringCan(p.v),
  bucket: (p) => bucket(p.v),
  gnome: (p) => gnome(p.v),
  ball: (p) => ball(p.v),
  boot: (p) => boot(p.v),
  sprinkler: () => sprinkler(),
  lantern: () => lantern(),
  bowl: (p) => bowl(p.v),
  mushroom: (p) => mushroom(p.v),
  stump: () => stump(),
  benchLeg: () => benchLeg(),
  benchSeat: (p) => benchSeat(p.w, p.h),
  planterBox: (p) => planterBox(p.w, p.h, p.v),
  fence: (p) => fence(p.w, p.h),
  brick: (p) => brick(p.v),
  log: (p) => log(p.w, p.h),
  stick: (p) => stick(p.w, p.h),
  rake: () => rake(),
  trowel: () => trowel(),
  toyBlock: (p) => toyBlock(p.v),
  blockWall: (p) => blockWall(p.w, p.h, p.v),
  blockTower: (p) => blockTower(p.v),
  dice: () => dice(),
  domino: (p) => domino(p.v),
  crayon: (p) => {
    const b = new ModelBuilder();
    crayon(b, 3.95, 0.31, ['#d24a36', '#3d7fc0', '#4f9a52', '#e8a82a', '#8a5fb0'][p.v % 5], { y: 0.31 });
    return b.build();
  },
  rock: (p) => rock(1.4, 3, p.v, 1.35),
  pebble: (p) => rock(0.6, 9, p.v, 0.5),
  pinecone: () => pinecone(),
  acorn: () => acorn(),
  marble: (p) => marble(p.v),
  eggshell: () => eggshell(),
  appleCore: () => appleCore(),
  orangePeel: () => orangePeel(),
  leaf: (p) => leafDecor(p.v),
  clover: (p) => clover(p.v),
  daisy: (p) => daisy(p.v),
  grassTuft: (p) => grassTuft(p.v),
  bottleCap: (p) => bottleCapDecor(p.v),
  twig: () => twig(),
  petal: (p) => petal(p.v),
  paintCan: (p) => paintCan(p.v),
  crate: (p) => crate(p.w, p.h, p.v),
  shelf: (p) => shelf(p.w, p.h, p.v),
  workLamp: () => workLamp(),
  root: (p) => root(p.w, p.h, p.v),
  glowcap: (p) => glowcap(p.v),
  cocoon: (p) => cocoon(p.v),
  antEgg: (p) => antEgg(p.v),
  chairLeg: (p) => house.chairLeg(p.v),
  cupboard: (p) => house.cupboard(p.w, p.h, p.v),
  book: (p) => house.book(p.v),
  mug: (p) => house.mug(p.v),
  jar: (p) => house.jar(p.v),
  spoon: () => house.spoon(),
  cerealBox: (p) => house.cerealBox(p.v),
  sugarCube: (p) => house.sugarCube(p.v),
  slipper: (p) => house.slipper(p.v),
  cushion: (p) => house.cushion(p.v),
  yarn: (p) => house.yarn(p.v),
  powerStrip: (p) => house.powerStrip(p.v),
  toyTrain: (p) => house.toyTrain(p.v),
  cereal: (p) => house.cereal(p.v),
  dust: (p) => house.dust(p.v),
  paperclip: (p) => house.paperclip(p.v),
};

/** Unscaled width/depth used to build the model of this prop. */
export function propSize(p: PropDef): { w: number; h: number } {
  const def: PropShape = PROP_DEFS[p.kind];
  if (p.kind === 'benchSeat') return { w: p.w ?? 12, h: p.h ?? 4 };
  if (!def.shape) return { w: 1, h: 1 };
  if (def.shape.kind === 'circle') return { w: def.shape.r * 2, h: def.shape.r * 2 };
  return { w: def.resizable && p.w ? p.w : def.shape.w, h: def.resizable && p.h ? p.h : def.shape.h };
}

/** Stable variation when the map author did not pick one. */
export const propVariant = (p: PropDef): number => Math.max(0, Math.floor(p.variant ?? hash2(Math.round(p.x * 10), Math.round(p.y * 10), 77) * 4));

/** Props with equal keys share one model and one instanced batch. */
export function propKey(p: PropDef): string {
  const { w, h } = propSize(p);
  return `${p.kind}|${w}|${h}|${propVariant(p) % 60}`;
}

export function buildProp(p: PropDef): Model {
  const { w, h } = propSize(p);
  return FACTORIES[p.kind]({ v: propVariant(p), w, h });
}
