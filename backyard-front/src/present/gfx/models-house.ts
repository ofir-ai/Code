import { valueNoise } from '../../shared/rng';
import { ModelBuilder, displace, rawSphere, type Model, type Style, type V3 } from './geo';
import { rnd } from './kit';
import { TOY } from './palette';

/** What a toy soldier meets on the floors of a house. Same rules as models-props: w along x, h along z. */

const OAK: Style = { color: '#a9743f', rough: 0.5 };
const grain = (seed: number) => (x: number, y: number, z: number) => 0.84 + 0.26 * valueNoise(x * 2.2 + z * 1.7 + 11, y * 0.5 + 3, seed);

export function chairLeg(v: number): Model {
  const b = new ModelBuilder();
  const w: Style = { color: ['#a9743f', '#8a5a34', '#d8cfbd'][v % 3], rough: 0.45 };
  b.lathe([[0, 0], [0.86, 0], [0.92, 0.14], [0.86, 0.3], [0, 0.3]], { color: '#6f6a60', rough: 0.98 }, {}, 20); // felt pad
  b.shade = grain(4 + v);
  b.lathe([[0.72, 0.28], [0.74, 0.6], [0.6, 1.2], [0.92, 2.1], [0.98, 2.7], [0.72, 3.4], [0.76, 3.7], [0.84, 6], [0.98, 13.9], [0.9, 14], [0, 14]], w, {}, 22, 34);
  b.shade = null;
  return b.build();
}

const FRONTS = [
  { panel: '#7d9a92', body: '#6a857e', knob: TOY.brass },
  { panel: '#dcd3be', body: '#c5bba4', knob: TOY.steel },
  { panel: '#9a6a3f', body: '#80552f', knob: TOY.black },
];

/** Cabinets standing on a kick board. Doors along the front and back. */
export function cupboard(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  const f = FRONTS[v % 3];
  const body: Style = { color: f.body, rough: 0.5 };
  const panel: Style = { color: f.panel, rough: 0.42 };
  b.box(w - 0.7, 1.3, h - 0.7, { color: '#4b443a', rough: 0.8 }, { y: 0.65 }, 0.04);
  b.box(w - 0.04, 6.5, h - 0.04, body, { y: 4.5 }, 0.08);
  b.box(w, 0.42, h, v % 3 === 0 ? { color: '#c69a63', rough: 0.45 } : { color: '#8f8c84', rough: 0.3 }, { y: 7.86 }, 0.1);
  const doors = Math.max(1, Math.round(w / 4.4));
  const dw = w / doors;
  for (let i = 0; i < doors; i++)
    for (const s of [-1, 1]) {
      const x = -w / 2 + (i + 0.5) * dw;
      b.box(dw - 0.22, 5.9, 0.14, panel, { x, y: 4.5, z: s * h / 2 }, 0.06);
      b.box(dw - 1.2, 4.7, 0.1, body, { x, y: 4.5, z: s * (h / 2 + 0.06) }, 0.04);
      b.box(dw - 1.5, 4.4, 0.1, panel, { x, y: 4.5, z: s * (h / 2 + 0.1) }, 0.05);
      b.ball(0.2, f.knob, { x: x + (i % 2 ? -1 : 1) * (dw / 2 - 0.5), y: 5.6, z: s * (h / 2 + 0.28) }, 12, 8);
    }
  if (h > 5) for (const s of [-1, 1]) b.box(0.12, 5.4, h - 0.8, panel, { x: s * w / 2, y: 4.5 }, 0.05);
  return b.build();
}

const COVERS = ['#a63f34', '#2f5f86', '#3e7a4e', '#c98a2a', '#6a4b86', '#d8cdb4'];

export function book(v: number): Model {
  const b = new ModelBuilder();
  const n = v % 4 === 0 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const c: Style = { color: COVERS[(v + k * 2) % 6], rough: 0.55 };
    const t = 0.78 + rnd(v + k, 3) * 0.3;
    b.at({ y: k * 1.02, ry: k * 0.22 }, () => {
      const W = 5.9 - k * 0.8, D = 4.3 - k * 0.5;
      b.box(W, 0.12, D, c, { y: 0.06 }, 0.04);
      b.box(W, 0.12, D, c, { y: t + 0.06 }, 0.04);
      b.lathe([[t / 2 + 0.06, -D / 2], [t / 2 + 0.06, D / 2]], c, { x: -W / 2 + 0.06, y: t / 2 + 0.06, rx: Math.PI / 2 }, 14);
      b.box(W - 0.4, t - 0.1, D - 0.32, { color: '#efe6cf', rough: 0.95 }, { x: 0.02, y: t / 2 + 0.06 }, 0.02);
      for (let i = 0; i < 3; i++) b.box(W - 0.38, 0.02, D - 0.3, { color: '#cfc3a4', rough: 0.95 }, { x: 0.03, y: 0.24 + i * 0.2 }, 0.005);
      const y = t + 0.13;
      b.box(W * 0.62, 0.02, D * 0.2, { color: '#efe2bd', rough: 0.6 }, { x: 0.2, y, z: -D * 0.2 }, 0.005);
      b.box(W * 0.4, 0.02, D * 0.07, { color: '#efe2bd', rough: 0.6 }, { x: 0.2, y, z: 0.1 }, 0.005);
      b.torus(D * 0.1, 0.03, { color: '#efe2bd', rough: 0.6 }, { x: 0.2, y, z: D * 0.27, rx: Math.PI / 2 }, 5, 18);
    });
  }
  return b.build();
}

export function mug(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#d9d2c0', '#3f7f93', '#c8553c', '#e0a93a'][v % 4], rough: 0.24 };
  b.lathe([[0, 0], [1.42, 0], [1.56, 0.14], [1.6, 0.4], [1.6, 3.2], [1.54, 3.34], [1.44, 3.26], [1.42, 0.5], [0, 0.42]], c, {}, 30, 40);
  const drink = v % 2 === 0;
  if (drink) b.cyl(1.42, 1.42, 0.02, { color: '#3c2413', rough: 0.1 }, { y: 2.3 }, 28, 0.002);
  b.torus(0.92, 0.24, c, { x: 1.52, y: 1.75, rz: -Math.PI / 2 }, 9, 22, Math.PI);
  b.lathe([[1.615, 1.0], [1.615, 1.35]], { color: '#f0e8d4', rough: 0.3 }, {}, 30);
  b.lathe([[1.615, 2.3], [1.615, 2.5]], { color: '#f0e8d4', rough: 0.3 }, {}, 30);
  return b.build();
}

export function jar(v: number): Model {
  const b = new ModelBuilder();
  const jam: Style = { color: ['#8e1f2c', '#c8781c', '#5a2c5e'][v % 3], rough: 0.14 };
  b.lathe([[0, 0], [1.3, 0], [1.46, 0.2], [1.46, 2.5], [1.2, 2.95], [1.16, 3.05]], jam, {}, 26, 40);
  b.lathe([[1.17, 2.86], [1.17, 3.1]], TOY.glass, {}, 26);
  b.lathe([[1.3, 2.98], [1.34, 3.05], [1.34, 3.55], [1.26, 3.64], [0, 3.66]], { color: '#d9c9a2', rough: 0.5 }, {}, 26, 30);
  for (let i = 0; i < 10; i++) b.box(0.24, 0.02, 2.6, i % 2 ? TOY.red : TOY.white, { x: -1.08 + i * 0.24, y: 3.67 }, 0.004);
  b.lathe([[1.475, 0.75], [1.475, 2.1]], { color: '#efe6cf', rough: 0.85 }, {}, 26);
  b.lathe([[1.485, 1.15], [1.485, 1.7]], { color: '#7f3b2f', rough: 0.8 }, {}, 26);
  return b.build();
}

export function spoon(): Model {
  const b = new ModelBuilder();
  b.add(displace(rawSphere(1, 22, 10, 0, 0.5), (p) => p.set(p.x * 1.55, p.y * 0.5, p.z * 0.98)), TOY.steel, { x: -2.3, y: 0.56 });
  b.lathe([[0.97, 0], [1, 0.05], [0.95, 0.09], [0.6, -0.2], [0, -0.32]], { color: '#c3cacc', rough: 0.2, metal: 0.9 }, { x: -2.3, y: 0.56, sx: 1.55 }, 24);
  b.limb([-0.9, 0.58, 0], [0.2, 0.86, 0], 0.3, TOY.steel, 0.2, 9);
  b.limb([0.2, 0.86, 0], [2.2, 0.62, 0], 0.2, TOY.steel, 0.26, 9);
  b.limb([2.2, 0.62, 0], [3.0, 0.4, 0], 0.26, TOY.steel, 0.36, 9);
  return b.build();
}

const ring = (b: ModelBuilder, x: number, y: number, z: number, i: number, flat = true): void => {
  b.torus(0.27, 0.13, { color: ['#d59a45', '#c98234', '#e0b064'][i % 3], rough: 0.85 }, { x, y, z, rx: flat ? Math.PI / 2 : 0.9, ry: i }, 6, 12);
};

export function cerealBox(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#d9852b', '#3d7f9e', '#b8443a'][v % 3], rough: 0.6 };
  b.box(6.4, 2.3, 4.9, c, { x: 0.7, y: 1.16 }, 0.06);
  b.box(6.0, 0.03, 4.5, { color: '#f2e7c9', rough: 0.65 }, { x: 0.7, y: 2.32 }, 0.01);
  b.box(3.4, 0.03, 0.9, c, { x: 1.6, y: 2.35, z: -1.4 }, 0.01);
  b.cyl(1.15, 1.15, 0.03, { color: '#f0c44c', rough: 0.6 }, { x: 0.9, y: 2.33, z: 0.7 }, 24, 0.004);
  for (let i = 0; i < 7; i++) ring(b, 0.9 + Math.cos(i * 0.9) * (i ? 0.7 : 0), 2.42, 0.7 + Math.sin(i * 0.9) * (i ? 0.7 : 0), i);
  // Torn open; the inner bag hangs out.
  b.box(0.08, 2.0, 4.6, { color: '#3a2c1c', rough: 1 }, { x: -2.47, y: 1.15 }, 0.02);
  b.box(1.5, 0.05, 4.7, c, { x: -3.1, y: 2.5, rz: -0.35 }, 0.01);
  b.box(1.4, 0.05, 4.7, c, { x: -3.1, y: 0.06 }, 0.01);
  b.box(1.1, 1.5, 3.9, { color: '#ece6d2', rough: 0.35 }, { x: -2.8, y: 0.9 }, 0.3);
  for (let i = 0; i < 26; i++) ring(b, -3.0 - rnd(i, 5) * 0.95, 0.14 + (rnd(i, 6) > 0.7 ? 0.24 : 0), (rnd(i, 7) - 0.5) * 4.4, i, rnd(i, 8) > 0.3);
  return b.build();
}

export function sugarCube(v: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => 0.88 + 0.22 * valueNoise(x * 9 + 7, y * 9 + z * 9, 5 + v);
  b.box(1.06, 1.02, 1.06, { color: '#f4f0e4', rough: 0.75 }, { y: 0.51 }, 0.1);
  b.shade = null;
  for (let i = 0; i < 6; i++) b.box(0.09, 0.09, 0.09, { color: '#f4f0e4', rough: 0.6 }, { x: (rnd(i, v) - 0.5) * 1.8, y: 0.05, z: (rnd(i, v + 9) - 0.5) * 1.8, ry: i }, 0.01);
  return b.build();
}

export function slipper(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#8b4a55', '#4f6787', '#6c7a4c'][v % 3], rough: 0.96 };
  const sole: [number, number][] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x = Math.cos(a) * 3.2;
    sole.push([x, Math.sin(a) * (1.02 + 0.3 * Math.max(0, -Math.cos(a)))]);
  }
  b.extrude(sole, 0.32, { color: '#3d352c', rough: 0.9 }, { y: 0.16, rx: -Math.PI / 2 }, 0.06);
  b.extrude(sole.map(([x, y]) => [x * 0.94, y * 0.9]), 0.2, { color: '#e3d6ba', rough: 1 }, { y: 0.4, rx: -Math.PI / 2 }, 0.04);
  b.shade = (x, y, z) => 0.8 + 0.34 * valueNoise(x * 4 + 9, y * 4 + z * 4, 6);
  b.add(displace(rawSphere(1, 20, 12, 0.44, 1), (p) => p.set(p.x * 1.95, p.y * 1.75, p.z * 1.28)), c, { x: -1.3, y: 0.34 });
  b.shade = null;
  b.tube(Array.from({ length: 9 }, (_, i): V3 => [0.55 + Math.sin((i / 8) * Math.PI) * 0.16, 0.42 + Math.sin((i / 8) * Math.PI) * 1.35, -1.2 + i * 0.3]), 0.2, { color: '#eadfc8', rough: 1 }, 20, 7);
  b.ball(0.5, { color: '#eadfc8', rough: 1 }, { x: -1.6, y: 2.1 }, 12, 8);
  return b.build();
}

export function cushion(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#c2703a', '#3f6f78', '#b98f3a', '#7a4256'][v % 4], rough: 0.95 };
  b.shade = (x, y, z) => 0.82 + 0.3 * valueNoise(x * 1.1 + 4, z * 1.1 + y * 2, 12 + v);
  b.add(displace(rawSphere(1, 26, 14), (p) => {
    // A square that somebody filled with feathers.
    const e = 0.42;
    const sq = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), e);
    const k = 1 - 0.42 * Math.pow(Math.max(Math.abs(p.x), Math.abs(p.z)), 3);
    p.set(sq(p.x) * 3.95, p.y * 1.5 * k, sq(p.z) * 3.95);
  }), c, { y: 1.05 });
  b.shade = null;
  b.ball(0.32, { color: '#efe3c6', rough: 0.7 }, { y: 2.5, sy: 0.4 }, 12, 6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 5; i++) b.limb([x * 3.7, 0.9, z * 3.7], [x * (4.1 + rnd(i, 2) * 0.3), 0.12, z * (4.0 + rnd(i, 3) * 0.4)], 0.07, { color: '#efe3c6', rough: 0.95 }, 0.05, 5);
  return b.build();
}

export function yarn(v: number): Model {
  const b = new ModelBuilder();
  const c: Style = { color: ['#c14f63', '#4b84a8', '#d3a13a'][v % 3], rough: 0.98 };
  b.ball(1.78, { ...c }, { y: 1.85 }, 20, 14);
  for (let k = 0; k < 9; k++) {
    const pts: V3[] = [];
    const ax = rnd(k, 31) * 3, ay = rnd(k, 32) * 6;
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 1.82 + rnd(k, 33) * 0.08;
      const p = [Math.cos(a) * r, (rnd(k, 34) - 0.5) * 1.1, Math.sin(a) * r];
      const y1 = p[1] * Math.cos(ax) - p[2] * Math.sin(ax), z1 = p[1] * Math.sin(ax) + p[2] * Math.cos(ax);
      pts.push([p[0] * Math.cos(ay) + z1 * Math.sin(ay), 1.85 + y1, -p[0] * Math.sin(ay) + z1 * Math.cos(ay)]);
    }
    b.tube(pts, 0.11, { color: k % 2 ? c.color : ['#d36c7e', '#6a9dbd', '#e0b45c'][v % 3], rough: 0.98 }, 40, 6);
  }
  b.tube([[1.5, 0.7, 0.8], [2.2, 0.12, 1.4], [3.2, 0.1, 1.0], [3.8, 0.1, 1.9], [4.8, 0.1, 1.7]], 0.1, c, 24, 6);
  return b.build();
}

export function powerStrip(v: number): Model {
  const b = new ModelBuilder();
  const shell: Style = { color: '#e9e5da', rough: 0.38 };
  b.box(7.8, 1.0, 1.7, shell, { y: 0.52 }, 0.2);
  for (let i = 0; i < 4; i++) {
    const x = -2.1 + i * 1.6;
    b.cyl(0.56, 0.56, 0.05, { color: '#cfcabd', rough: 0.4 }, { x, y: 1.0 }, 20, 0.01);
    if (i === v % 4) {
      b.box(0.95, 0.9, 1.0, TOY.black, { x, y: 1.45 }, 0.16);
      b.tube([[x, 1.7, -0.4], [x + 0.2, 1.9, -1.2], [x + 0.4, 0.5, -1.9], [x + 1.6, 0.14, -2.4]], 0.14, TOY.black, 18, 7);
    } else for (const s of [-1, 1]) b.cyl(0.09, 0.09, 0.03, TOY.black, { x: x + s * 0.2, y: 1.04 }, 8, 0.004);
  }
  b.box(0.7, 0.22, 0.9, { color: '#d2392b', rough: 0.3, glow: 0.7 }, { x: -3.3, y: 1.06 }, 0.06);
  b.tube([[3.8, 0.5, 0], [4.4, 0.4, 0.1], [5.2, 0.16, 0.7], [6.4, 0.16, 0.6]], 0.16, shell, 16, 7);
  return b.build();
}

/** Two carriages of a wind-up train, left where the track ended. */
export function toyTrain(v: number): Model {
  const b = new ModelBuilder();
  const [a, c] = [[TOY.red, TOY.yellow], [TOY.blue, TOY.orange], [TOY.teal, TOY.red]][v % 3];
  const wheels = (x: number) => {
    for (const s of [-1, 1]) b.cyl(0.44, 0.44, 0.22, TOY.black, { x, y: 0.44, z: s * 0.86 + 0.11 * s - 0.11, rx: Math.PI / 2 }, 16);
  };
  b.box(3.9, 0.34, 1.6, TOY.woodDark, { x: 2.1, y: 0.7 }, 0.06);
  b.cyl(0.72, 0.72, 2.4, a, { x: 3.9, y: 1.55, rz: Math.PI / 2 }, 20);
  b.box(1.25, 1.7, 1.55, a, { x: 0.9, y: 1.7 }, 0.1);
  b.box(1.6, 0.2, 1.9, c, { x: 0.9, y: 2.6 }, 0.08);
  for (const s of [-1, 1]) b.box(0.6, 0.6, 0.04, { color: '#9fc6d2', rough: 0.12 }, { x: 0.9, y: 1.9, z: s * 0.78 }, 0.02);
  b.lathe([[0.18, 0], [0.18, 0.5], [0.34, 0.75], [0.3, 0.8], [0, 0.8]], TOY.black, { x: 3.4, y: 2.15 }, 14);
  b.ball(0.24, TOY.brass, { x: 2.4, y: 2.25 }, 12, 8);
  for (const x of [0.8, 2.1, 3.3]) wheels(x);
  b.limb([0, 0.62, 0], [-0.6, 0.62, 0], 0.1, TOY.steel, 0.1, 7);
  b.box(3.4, 0.3, 1.6, TOY.woodDark, { x: -2.3, y: 0.7 }, 0.06);
  b.box(3.3, 0.9, 0.14, c, { x: -2.3, y: 1.25, z: 0.74 }, 0.05);
  b.box(3.3, 0.9, 0.14, c, { x: -2.3, y: 1.25, z: -0.74 }, 0.05);
  for (const x of [-3.9, -0.72]) b.box(0.14, 0.9, 1.5, c, { x, y: 1.25 }, 0.05);
  for (let i = 0; i < 5; i++) b.ball(0.34, [TOY.blue, TOY.white, TOY.orange][i % 3], { x: -3.4 + i * 0.55, y: 1.35, z: (i % 2) * 0.5 - 0.25 }, 12, 8);
  for (const x of [-3.3, -1.3]) wheels(x);
  return b.build();
}

export function cereal(v: number): Model {
  const b = new ModelBuilder();
  for (let i = 0; i < 3; i++) ring(b, Math.cos(v + i * 2.2) * 0.45 * i, 0.13, Math.sin(v + i * 2.2) * 0.45 * i, i + v, i !== 2);
  return b.build();
}

export function dust(v: number): Model {
  const b = new ModelBuilder();
  const s: Style = { color: '#8f8b86', rough: 1 };
  for (let i = 0; i < 16; i++) {
    const p = (k: number): V3 => [(rnd(i, v + k) - 0.5) * 1.1, 0.06 + rnd(i, v + k + 1) * 0.42, (rnd(i, v + k + 2) - 0.5) * 0.9];
    b.tube([p(1), p(4), p(7), p(10)], 0.018, s, 10, 4);
  }
  return b.build();
}

export function paperclip(v: number): Model {
  const b = new ModelBuilder();
  const y = 0.06;
  b.tube([[0.5, y, 0.2], [-0.45, y, 0.2], [-0.62, y, 0], [-0.45, y, -0.2], [0.55, y, -0.2], [0.72, y, 0.02], [0.55, y, 0.3], [-0.6, y, 0.32]], 0.035, [TOY.steel, TOY.red, TOY.blue][v % 3], 40, 6);
  return b.build();
}

// Beyond the edge of the floor --------------------------------------------------

/** Kitchen units with a toe kick; an oven or a hanging towel now and then. */
export function kitchenPiece(v: number): Model {
  const b = new ModelBuilder();
  const body: Style = { color: '#5f7d76', rough: 0.5 };
  const panel: Style = { color: '#7d9a92', rough: 0.42 };
  b.box(12, 3.2, 3, { color: '#3f3a31', rough: 0.85 }, { y: 1.5, z: -2.2 }, 0.05);
  b.box(12, 30, 3, body, { y: 18, z: -1.4 }, 0.05);
  if (v % 3 === 1) {
    b.box(11.2, 14, 0.4, { color: '#c4c8c6', rough: 0.3, metal: 0.6 }, { y: 11.4, z: 0.2 }, 0.2);
    b.box(8.4, 7.6, 0.2, { color: '#1c1e20', rough: 0.08 }, { y: 11, z: 0.44 }, 0.3);
    b.limb([-4.6, 16.4, 1.1], [4.6, 16.4, 1.1], 0.34, TOY.steel, 0.34, 12);
    for (const x of [-4.4, 4.4]) b.limb([x, 16.4, 1.1], [x, 16.4, 0.3], 0.24, TOY.steel, 0.24, 8);
  } else {
    for (const s of [-1, 1]) {
      b.box(5.7, 22, 0.3, panel, { x: s * 2.96, y: 15.2, z: 0.2 }, 0.12);
      b.box(4.1, 19.4, 0.2, body, { x: s * 2.96, y: 15.2, z: 0.32 }, 0.06);
      b.box(3.7, 19, 0.2, panel, { x: s * 2.96, y: 15.2, z: 0.4 }, 0.08);
      b.ball(0.5, TOY.brass, { x: s * 0.75, y: 14, z: 0.9 }, 14, 9);
    }
    if (v % 3 === 2) {
      b.box(4.4, 9, 0.26, { color: '#e8dfc8', rough: 0.95 }, { x: 2.9, y: 11.6, z: 0.95, rz: 0.02 }, 0.1);
      for (const y of [8.4, 9.2]) b.box(4.42, 0.4, 0.28, { color: '#b8443a', rough: 0.95 }, { x: 2.9, y, z: 0.95, rz: 0.02 }, 0.06);
    }
  }
  return b.build();
}

/** Skirting board and striped wallpaper; a socket, a sideboard or a curtain. */
export function loungePiece(v: number): Model {
  const b = new ModelBuilder();
  b.box(12, 34, 0.5, { color: '#b9ab86', rough: 0.95 }, { y: 17, z: -1 }, 0.02);
  for (let i = 0; i < 4; i++) b.box(1.5, 34, 0.1, { color: '#a89870', rough: 0.95 }, { x: -4.5 + i * 3, y: 17, z: -0.74 }, 0.02);
  b.box(12, 4.4, 0.7, { color: '#ece4d0', rough: 0.45 }, { y: 2.1, z: -0.55 }, 0.16);
  b.box(12, 0.5, 0.95, { color: '#ece4d0', rough: 0.45 }, { y: 4.4, z: -0.5 }, 0.16);
  if (v % 3 === 0) {
    b.box(3.4, 3.4, 0.4, { color: '#f3eee0', rough: 0.35 }, { x: 1.5, y: 8, z: -0.6 }, 0.3);
    for (const s of [-1, 1]) b.cyl(0.26, 0.26, 0.1, TOY.black, { x: 1.5 + s * 0.55, y: 8, z: -0.42, rx: Math.PI / 2 }, 12, 0.02);
  } else if (v % 3 === 1) {
    b.shade = grain(9);
    b.box(9.6, 12, 4, OAK, { y: 11, z: -2.6 }, 0.2);
    for (const x of [-4, 4]) b.lathe([[0.5, 0], [0.8, 3], [0.9, 5.2]], OAK, { x, z: -1.4 }, 16);
    b.shade = null;
    for (const y of [8.4, 13.4]) {
      b.box(8.8, 4.3, 0.3, { color: '#b8824c', rough: 0.5 }, { y, z: -0.55 }, 0.12);
      b.ball(0.44, TOY.brass, { y, z: -0.1 }, 14, 9);
    }
  } else {
    for (let i = 0; i < 7; i++) b.limb([-5 + i * 1.6, 0.4, 0.4 + (i % 2) * 0.5], [-5 + i * 1.6, 34, 0.1 + (i % 2) * 0.3], 1.05, { color: i % 2 ? '#7c3b40' : '#8d464b', rough: 0.95 }, 0.95, 10);
  }
  return b.build();
}

/** Low open shelves with boxes of toys, painted in nursery colours. */
export function playroomPiece(v: number): Model {
  const b = new ModelBuilder();
  b.box(12, 34, 0.5, { color: '#93b4bd', rough: 0.95 }, { y: 17, z: -4.4 }, 0.02);
  b.box(12, 3.4, 0.7, { color: '#f0ead8', rough: 0.45 }, { y: 1.6, z: -4 }, 0.16);
  if (v % 3 === 2) {
    // Crayon drawings at the height a child can reach.
    for (const [x, y, c] of [[-3.4, 8.5, '#c8452f'], [0.8, 10, '#2f74ad'], [3.9, 8, '#d9a02c']] as const) {
      b.box(3.4, 4.2, 0.08, { color: '#f6f0df', rough: 0.9 }, { x, y, z: -4.05, rz: (x % 1) * 0.08 }, 0.02);
      b.torus(0.8, 0.12, { color: c, rough: 0.8 }, { x, y: y + 0.4, z: -3.98 }, 5, 18);
      b.box(1.8, 0.2, 0.06, { color: c, rough: 0.8 }, { x, y: y - 1.1, z: -3.98 }, 0.02);
    }
    return b.build();
  }
  const w: Style = { color: '#ead9b4', rough: 0.55 };
  for (const x of [-5.9, 0, 5.9]) b.box(0.4, 17, 4.6, w, { x, y: 8.5, z: -1.8 }, 0.08);
  for (const y of [0.5, 8.2, 16.8]) b.box(12, 0.5, 4.6, w, { y, z: -1.8 }, 0.08);
  const bins = ['#c8452f', '#dda61c', '#3f8a52', '#2f74ad'];
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 ? 1 : -1) * 2.95, y = i < 2 ? 0.8 : 8.5;
    const c: Style = { color: bins[(i + v) % 4], rough: 0.4 };
    b.box(4.9, 4.4, 3.8, c, { x, y: y + 2.3, z: -1.6 }, 0.25);
    b.box(1.6, 0.6, 0.1, { color: '#f6f0df', rough: 0.6 }, { x, y: y + 3.2, z: 0.34 }, 0.04);
    for (let k = 0; k < 4; k++) b.ball(0.8 + rnd(k, i) * 0.4, [TOY.red, TOY.yellow, TOY.blue, TOY.white][(k + i) % 4], { x: x - 1.6 + k * 1.05, y: y + 4.7, z: -1.4 + rnd(k, i + 3) }, 12, 8);
  }
  return b.build();
}
