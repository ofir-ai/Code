import type { MapDef } from '../../shared/terrain';
import { valueNoise } from '../../shared/rng';
import { ModelBuilder, displace, rawSphere, type Model, type Style } from './geo';
import { rnd } from './kit';
import { kitchenPiece, loungePiece, playroomPiece } from './models-house';
import { TOY } from './palette';

/**
 * Scenery beyond the map edge. Pieces are 12 tiles wide along x, stand with
 * their back to -z, and are repeated along each side by backdrop.ts.
 */
export const PIECE = 12;

const grain = (seed: number) => (x: number, y: number, z: number) => 0.8 + 0.34 * valueNoise(x * 3.2 + 40, y * 0.35 + z * 2 + 9, seed);

function fencePiece(v: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => grain(3 + v)(x, y, z) * (0.72 + 0.28 * Math.min(1, y / 4));
  const n = 4;
  for (let i = 0; i < n; i++) {
    const w = PIECE / n;
    const c = ['#a37a4a', '#95693c', '#ab8453', '#8c6338'][(i + v) % 4];
    b.box(w - 0.18, 30, 0.7, { color: c, rough: 0.88 }, { x: -PIECE / 2 + (i + 0.5) * w, y: 14.4 - rnd(i, v) * 0.5, z: (i % 2) * 0.12 }, 0.12);
    b.shade = null;
    for (const y of [3.4, 13]) b.cyl(0.16, 0.14, 0.12, TOY.steel, { x: -PIECE / 2 + (i + 0.5) * w - 0.5, y, z: 0.4 + (i % 2) * 0.12, rx: Math.PI / 2 }, 8);
    b.shade = (x, y, z) => grain(3 + v)(x, y, z) * (0.72 + 0.28 * Math.min(1, y / 4));
  }
  b.box(PIECE, 1.5, 0.8, { color: '#7d5730', rough: 0.9 }, { y: 0.55, z: 0.5 }, 0.12);
  return b.build();
}

function leaves(b: ModelBuilder, n: number, spread: [number, number, number], y0: number, size: number, colors: string[], seed: number): void {
  for (let i = 0; i < n; i++) {
    const x = (rnd(i, seed) - 0.5) * spread[0];
    const y = y0 + rnd(i, seed + 1) * spread[1];
    const z = spread[2] * (0.6 + 0.5 * rnd(i, seed + 2));
    const s = size * (0.6 + rnd(i, seed + 3) * 0.7);
    b.add(rawSphere(1, 6, 4), { color: colors[i % colors.length], rough: 0.6 }, { x, y, z, rx: rnd(i, seed + 4) * 2, ry: rnd(i, seed + 5) * 3, rz: rnd(i, seed + 6) - 0.5, sx: s, sy: s * 0.13, sz: s * 0.62 });
  }
}

function hedgePiece(v: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => (0.55 + 0.75 * valueNoise(x * 1.1 + 20, y * 1.1 + z, 9 + v)) * (0.55 + 0.45 * Math.min(1, y / 5));
  for (let i = 0; i < 9; i++) {
    const r = 3 + rnd(i, v + 2) * 1.3;
    const raw = displace(rawSphere(1, 14, 10), (p) => {
      p.multiplyScalar(r * (0.86 + 0.3 * valueNoise(p.x * 3.4 + i * 3, p.y * 3.4 + p.z * 3.4 + 7, 5 + v)));
    });
    b.add(raw, { color: ['#3f6d2a', '#4b7a30', '#365f26'][i % 3], rough: 0.9 }, { x: -PIECE / 2 + ((i % 3) + 0.5) * 4, y: 1.8 + Math.floor(i / 3) * 4.4, z: -1.6 - Math.floor(i / 3) * 0.7 + rnd(i, v) * 0.6 });
  }
  b.shade = null;
  leaves(b, 130, [PIECE, 13, 2.4], 0.4, 0.62, ['#5a8c36', '#6d9f40', '#48762c', '#80aa4a'], 60 + v);
  return b.build();
}

function housePiece(v: number): Model {
  const b = new ModelBuilder();
  // Concrete footing, brick courses, then painted siding.
  b.shade = (x, y, z) => 0.82 + 0.3 * valueNoise(x * 1.7 + 30, y * 1.7 + z, 21 + v);
  b.box(PIECE, 4, 1.6, { color: '#a8a496', rough: 0.95 }, { y: 1.4, z: 0 }, 0.1);
  const cols = ['#a4523a', '#93452f', '#b1614a', '#9b4d38'];
  for (let r = 0; r < 5; r++) for (let i = 0; i < 3; i++) b.box(3.85, 1.5, 1.2, { color: cols[(i + r * 2 + v) % 4], rough: 0.95 }, { x: -PIECE / 2 + (i + (r % 2) * 0.5 + 0.25) * 4, y: 4.3 + r * 1.62, z: -0.1 }, 0.12);
  for (let r = 0; r < 4; r++) b.box(PIECE, 3.6, 0.7, { color: '#d9d2bd', rough: 0.75 }, { y: 13.6 + r * 3.3, z: 0.05, rx: -0.07 }, 0.06);
  b.shade = null;
  if (v % 3 === 1) {
    b.box(5, 2.4, 0.3, { color: '#6d7470', rough: 0.5, metal: 0.4 }, { y: 1.9, z: 0.85 }, 0.08);
    for (let i = 0; i < 5; i++) b.box(4.4, 0.2, 0.3, TOY.black, { y: 1.1 + i * 0.4, z: 0.96, rx: 0.5 }, 0.04);
  }
  if (v % 3 === 2) {
    b.cyl(0.9, 0.9, 30, { color: '#c9c7b8', rough: 0.45 }, { x: 3, y: 0.8, z: 1.7 }, 16);
    b.limb([3, 1.4, 1.7], [3, 0.6, 3.4], 0.9, { color: '#c9c7b8', rough: 0.45 }, 0.9, 14);
  }
  return b.build();
}

function patioPiece(v: number): Model {
  const b = new ModelBuilder();
  // Raised step with a furniture leg or a planter standing on it.
  b.shade = (x, y, z) => 0.84 + 0.28 * valueNoise(x * 1.4 + 12, z * 1.4 + y, 33 + v);
  b.box(PIECE - 0.12, 3.2, 14, { color: '#b9b0a0', rough: 0.85 }, { y: 1.2, z: -6.4 }, 0.16);
  b.box(PIECE - 0.12, 0.7, 14.5, { color: '#a59c8b', rough: 0.82 }, { y: 3.0, z: -6.3 }, 0.16);
  b.shade = null;
  if (v % 3 === 0) {
    b.cyl(0.85, 0.8, 26, { color: '#3b4340', rough: 0.4, metal: 0.5 }, { x: -2, y: 3.3, z: -4 }, 16);
    b.cyl(1.2, 1.1, 0.6, TOY.rubber, { x: -2, y: 3.3, z: -4 }, 16);
  } else if (v % 3 === 1) {
    b.lathe([[0, 0], [2.4, 0], [3.2, 5], [3.5, 5], [3.5, 6], [3.1, 6], [3, 5.2], [0, 5.2]], TOY.terracotta, { x: 1, y: 3.3, z: -5 }, 24, 25);
    leaves(b, 40, [6, 4, 2], 9, 1.1, ['#5a8c36', '#6d9f40', '#48762c'], 88);
  } else b.box(5, 0.9, 5, { color: '#b5503c', rough: 0.9 }, { x: 0.5, y: 3.7, z: -4.4, ry: 0.2 }, 0.3); // forgotten cushion
  return b.build();
}

function gardenPiece(v: number): Model {
  const b = new ModelBuilder();
  const stem: Style = { color: '#5c8a38', rough: 0.6 };
  // Tall crop row with broad leaves, tied to canes.
  for (let i = 0; i < 3; i++) {
    const x = -PIECE / 2 + (i + 0.5) * 4 + (rnd(i, v) - 0.5);
    const z = -1.5 - rnd(i, v + 3) * 2.5;
    b.limb([x, -0.3, z], [x + 0.4, 12, z - 0.4], 0.4, stem, 0.24, 9);
    b.limb([x + 0.8, -0.3, z - 0.3], [x + 0.9, 17, z - 0.3], 0.2, TOY.popsicle, 0.18, 7);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + i + v;
      const y = 1.4 + k * 1.2;
      const l = 2.6 - k * 0.12;
      b.add(rawSphere(1, 9, 5), { color: ['#4f7f30', '#64953c', '#406c28'][k % 3], rough: 0.6 }, { x: x + Math.cos(a) * l * 0.85, y: y + 0.4, z: z + Math.sin(a) * l * 0.85, ry: -a, rz: -0.25, sx: l, sy: 0.12, sz: l * 0.42 });
    }
    if ((i + v) % 2 === 0) for (let k = 0; k < 3; k++) b.ball(0.95, { color: k ? '#c8402c' : '#d9862c', rough: 0.25 }, { x: x + Math.cos(k * 2.1) * 1.1, y: 3 + k * 2.2, z: z + 0.9 }, 14, 9);
  }
  return b.build();
}

/** Inside of a plank wall: studs, a rail, and whatever hangs on the nails. */
function shedPiece(v: number): Model {
  const b = new ModelBuilder();
  const steel: Style = { color: '#8f979a', rough: 0.35, metal: 0.8 };
  b.shade = (x, y, z) => grain(11 + v)(x, y, z) * (0.6 + 0.4 * Math.min(1, y / 5));
  const n = 5;
  for (let i = 0; i < n; i++) b.box(PIECE / n - 0.06, 32, 0.5, { color: ['#7d6243', '#735839', '#86694a', '#6b5135', '#7a5d3e'][(i + v) % 5], rough: 0.92 }, { x: -PIECE / 2 + (i + 0.5) * (PIECE / n), y: 15.4, z: -0.5 }, 0.06);
  b.box(1.5, 32, 1.2, { color: '#8f7350', rough: 0.9 }, { x: -PIECE / 2 + 0.75, y: 15.4, z: 0.2 }, 0.08);
  b.box(PIECE, 1.4, 1.1, { color: '#876b48', rough: 0.9 }, { y: 11, z: 0.2 }, 0.08);
  b.box(PIECE, 1.3, 1.4, { color: '#6f5738', rough: 0.92 }, { y: 0.5, z: 0.3 }, 0.08);
  b.shade = null;
  if (v % 3 === 0) {
    // Hand saw.
    b.at({ x: 1.6, y: 8.4, z: 0.5, rz: -0.25 }, () => {
      b.extrude([[-3.4, 0.9], [2.6, 0.7], [2.6, -0.9], [-3.4, -0.1]], 0.12, steel, {}, 0.02);
      b.box(1.7, 2.1, 0.5, TOY.woodDark, { x: 3.2, y: -0.1 }, 0.3);
    });
  } else if (v % 3 === 1) {
    // Window with a cold night behind it.
    b.box(6.4, 7.4, 0.3, { color: '#5b4a34', rough: 0.9 }, { x: 1.2, y: 17, z: -0.1 }, 0.08);
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.box(2.6, 3.0, 0.1, { color: '#7fa6dc', rough: 0.1, glow: 0.3 }, { x: 1.2 + x * 1.5, y: 17 + y * 1.7, z: 0.1 }, 0.03);
    b.cyl(0.9, 0.9, 3.2, { color: '#b9a37a', rough: 0.95 }, { x: 2, y: 5, z: 1.2 }, 14); // hank of twine
    b.torus(0.9, 0.26, TOY.woodDark, { x: 2, y: 6.6, z: 1.2, rx: Math.PI / 2 }, 6, 16);
  } else {
    // Spade and a coil of wire.
    b.limb([1.2, 22, 0.7], [1.2, 7.4, 0.7], 0.42, TOY.wood, 0.42, 9);
    b.extrude([[-1.7, 3.6], [1.7, 3.6], [1.5, -1.4], [0, -3], [-1.5, -1.4]], 0.24, steel, { x: 1.2, y: 4, z: 0.7 }, 0.05);
    for (let i = 0; i < 4; i++) b.torus(1.5 - i * 0.1, 0.16, { color: '#c5602f', rough: 0.4 }, { x: -2.6, y: 7.6, z: 0.6 + i * 0.16 }, 6, 22);
  }
  return b.build();
}

/** Deep underground there is no far side to look at. */
export function backdropPieces(kind: Exclude<MapDef['backdrop'], 'earth'>): { front: Model[]; side: Model[] } {
  const three = (f: (v: number) => Model) => [f(0), f(1), f(2)];
  switch (kind) {
    case 'fence': {
      const f = three(fencePiece);
      return { front: f, side: f };
    }
    case 'hedge': {
      const h = three(hedgePiece);
      return { front: h, side: h };
    }
    case 'house':
      return { front: three(housePiece), side: three(fencePiece) };
    case 'patio':
      return { front: three(patioPiece), side: three(hedgePiece) };
    case 'garden':
      return { front: three(gardenPiece), side: three(gardenPiece) };
    case 'shed': {
      const s = three(shedPiece);
      return { front: s, side: s };
    }
    case 'kitchen': {
      const k = three(kitchenPiece);
      return { front: k, side: k };
    }
    case 'lounge': {
      const l = three(loungePiece);
      return { front: l, side: l };
    }
    case 'playroom': {
      const p = three(playroomPiece);
      return { front: p, side: p };
    }
  }
}
