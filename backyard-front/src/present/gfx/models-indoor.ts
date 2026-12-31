import { valueNoise } from '../../shared/rng';
import { ModelBuilder, type Model, type Style } from './geo';
import { popsicle, rnd } from './kit';
import { TOY } from './palette';

/** What stands around in a garden shed. Same rules as models-props: w along x, h along z. */

const LABELS = ['#c8452f', '#2f74ad', '#dda61c', '#3f8a52'];

export function paintCan(v: number): Model {
  const b = new ModelBuilder();
  const paint: Style = { color: LABELS[v % 4], rough: 0.25 };
  b.lathe([[0, 0], [1.6, 0], [1.66, 0.08], [1.6, 0.16], [1.6, 2.86], [1.67, 2.94], [1.6, 3.04]], TOY.steel, {}, 30, 30);
  b.lathe([[1.612, 0.42], [1.612, 2.52]], { color: '#e9e2cf', rough: 0.7 }, {}, 30);
  b.lathe([[1.62, 1.0], [1.62, 1.94]], { ...paint, rough: 0.6 }, {}, 30);
  if (v % 4 === 3) {
    // Left open, with a brush across the rim.
    b.lathe([[1.6, 3.04], [1.44, 3.06], [1.42, 2.66], [0, 2.66]], TOY.steel, {}, 30, 30);
    b.cyl(1.42, 1.42, 0.03, paint, { y: 2.68 }, 26);
    b.at({ y: 3.16, ry: 0.5 }, () => {
      b.box(2.0, 0.2, 0.36, TOY.woodDark, { x: 0.95 }, 0.09);
      b.box(0.62, 0.28, 0.72, TOY.steel, { x: -0.3 }, 0.04);
      b.box(0.8, 0.22, 0.66, paint, { x: -0.92 }, 0.08);
    });
  } else {
    b.lathe([[1.6, 3.02], [1.5, 3.1], [1.36, 3.0], [1.2, 3.06], [0, 3.08]], { color: '#b6bcbd', rough: 0.34, metal: 0.8 }, {}, 30, 30);
  }
  // Drips.
  for (let i = 0; i < 5; i++) {
    const a = 0.5 + i * 0.34 + v;
    const l = 0.3 + rnd(i, v) * 0.75;
    b.limb([Math.cos(a) * 1.63, 2.9, Math.sin(a) * 1.63], [Math.cos(a) * 1.63, 2.9 - l, Math.sin(a) * 1.63], 0.08, paint, 0.1, 7);
  }
  b.tube([[0, 2.4, 1.64], [0.3, 1.5, 1.95], [0.9, 1.0, 1.82], [1.5, 1.5, 1.05], [1.64, 2.4, 0]], 0.05, TOY.steel, 22, 6);
  return b.build();
}

export function crate(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  const H = 3.9;
  if (v % 3 === 1) {
    // Cardboard box, one flap open.
    b.shade = (x, y, z) => 0.9 + 0.16 * valueNoise(x * 0.8 + 3, z * 0.8 + y, 6);
    b.box(w - 0.1, H - 0.5, h - 0.1, TOY.cardboard, { y: (H - 0.5) / 2 }, 0.08);
    b.shade = null;
    b.box(w - 0.3, 0.05, h - 0.3, TOY.cardboardDark, { y: H - 0.48 }, 0.02);
    b.box(w - 0.12, 0.08, h * 0.49, TOY.cardboard, { y: H - 0.4, z: h * 0.25, rx: 0.05 }, 0.02);
    b.box(w - 0.12, 0.08, h * 0.49, { color: '#c79862', rough: 0.88 }, { y: H + 0.24, z: -h * 0.42, rx: 1.05 }, 0.02);
    b.box(w * 0.3, 1.1, 0.03, { color: '#e2cfa6', rough: 0.8 }, { x: -w * 0.18, y: 1.8, z: h / 2 - 0.03 }, 0.01);
    b.box(0.7, H - 0.52, 0.03, { color: '#d8b98a', rough: 0.35 }, { x: w * 0.26, y: (H - 0.5) / 2, z: h / 2 - 0.03 }, 0.01);
    return b.build();
  }
  if (v % 3 === 2) {
    // Storage tub with a snap-on lid.
    const tub: Style = { color: '#5b7f95', rough: 0.4 };
    b.box(w - 0.5, H - 0.5, h - 0.5, tub, { y: (H - 0.5) / 2 }, 0.3);
    for (let i = 0; i < Math.floor(w / 1.1); i++) for (const s of [-1, 1]) b.box(0.22, H - 1.2, 0.14, tub, { x: -w / 2 + 0.9 + i * 1.1, y: 1.55, z: s * (h / 2 - 0.24) }, 0.05);
    b.box(w - 0.04, 0.42, h - 0.04, { color: '#e2dccb', rough: 0.42 }, { y: H - 0.32 }, 0.16);
    b.box(w - 0.9, 0.12, h - 0.9, { color: '#d3ccb9', rough: 0.45 }, { y: H - 0.06 }, 0.05);
    return b.build();
  }
  // Slatted wooden crate, packed with straw.
  const slats = 4;
  b.shade = (x, y, z) => 0.78 + 0.4 * valueNoise(x * 0.5 + z * 2.6 + 5, y * 3.1 + 4, 3);
  for (let i = 0; i < slats; i++) {
    const y = 0.48 + i * ((H - 0.5) / (slats - 1)) * 0.97;
    const wood: Style = { color: ['#b08a56', '#a27a47', '#bb9560', '#96713f'][i], rough: 0.88 };
    for (const s of [-1, 1]) {
      b.box(w - 0.06, 0.78, 0.18, wood, { y, z: s * (h / 2 - 0.12) }, 0.04);
      b.box(0.18, 0.78, h - 0.4, wood, { y, x: s * (w / 2 - 0.12) }, 0.04);
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.36, H, 0.36, TOY.woodDark, { x: x * (w / 2 - 0.36), y: H / 2, z: z * (h / 2 - 0.36) }, 0.05);
  b.shade = null;
  b.box(w - 0.5, 0.6, h - 0.5, { color: '#a8843f', rough: 0.98 }, { y: H - 0.72 }, 0.2);
  const straws = Math.round(w * h * 1.6);
  for (let i = 0; i < straws; i++)
    b.box(0.9 + rnd(i, 9) * 0.6, 0.04, 0.06, { color: i % 2 ? '#d8b967' : '#c09c4b', rough: 0.95 }, { x: (rnd(i, 10) - 0.5) * (w - 1.6), y: H - 0.38 + rnd(i, 11) * 0.16, z: (rnd(i, 12) - 0.5) * (h - 1.2), ry: rnd(i, 13) * 6, rz: (rnd(i, 14) - 0.5) * 0.4 }, 0.005);
  return b.build();
}

export function shelf(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  const post: Style = { color: '#6f7672', rough: 0.45, metal: 0.6 };
  const board: Style = { color: '#a47d4c', rough: 0.85 };
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      b.box(0.28, 7.8, 0.28, post, { x: x * (w / 2 - 0.16), y: 3.9, z: z * (h / 2 - 0.16) }, 0.03);
      b.box(0.5, 0.12, 0.5, TOY.rubber, { x: x * (w / 2 - 0.22), y: 0.06, z: z * (h / 2 - 0.22) }, 0.03);
    }
  for (const x of [-1, 1]) for (const [y0, y1] of [[0.6, 3.3], [3.9, 6.7]]) b.limb([x * (w / 2 - 0.16), y0, -h / 2 + 0.2], [x * (w / 2 - 0.16), y1, h / 2 - 0.2], 0.06, post, 0.06, 5);
  b.shade = (x, y, z) => 0.8 + 0.36 * valueNoise(x * 0.4 + 2, z * 3.4 + y, 8);
  for (const y of [0.55, 3.7, 6.9]) b.box(w - 0.1, 0.24, h - 0.1, board, { y }, 0.03);
  b.shade = null;
  // Jars, tins and boxes, packed by a hand that was in a hurry.
  for (const [level, room] of [[0.67, 2.7], [3.82, 2.8], [7.02, 1.5]] as const) {
    let x = -w / 2 + 0.7;
    for (let i = 0; x < w / 2 - 0.9; i++) {
      const k = rnd(i + Math.round(level * 3), v + 20);
      const s = 0.55 + rnd(i, v + 21) * 0.35;
      const z = (rnd(i, v + 22) - 0.5) * (h - 1.6);
      if (k < 0.3) {
        b.cyl(s, s, room * 0.62, { color: '#b9d2cc', rough: 0.12 }, { x: x + s, y: level, z }, 14);
        b.cyl(s * 0.94, s * 0.94, room * 0.14, i % 2 ? TOY.brass : TOY.red, { x: x + s, y: level + room * 0.62, z }, 14);
      } else if (k < 0.55) {
        b.cyl(s * 1.05, s * 1.05, room * 0.55, { color: LABELS[(i + v) % 4], rough: 0.5 }, { x: x + s, y: level, z }, 14);
        b.cyl(s * 1.08, s * 1.08, 0.08, TOY.steel, { x: x + s, y: level + room * 0.55, z }, 14);
      } else if (k < 0.82) b.box(s * 2, room * (0.4 + k * 0.3), s * 1.7, k < 0.7 ? TOY.cardboard : { color: '#8a5b4b', rough: 0.8 }, { x: x + s, y: level + room * (0.2 + k * 0.15), z, ry: (k - 0.7) * 0.8 }, 0.05);
      x += s * 2 + 0.28;
    }
  }
  popsicle(b, 1.6, 0.36, { x: -w * 0.1, y: 7.1, z: h * 0.3, rx: Math.PI / 2, ry: 0.4 });
  return b.build();
}

/** Bench lamp. The bulb and the inside of the shade follow the `lamp` channel. */
export function workLamp(): Model {
  const b = new ModelBuilder();
  const shell: Style = { color: '#c8452f', rough: 0.32 };
  b.lathe([[0, 0], [1.28, 0], [1.3, 0.12], [1.18, 0.34], [0.3, 0.46], [0, 0.48]], shell, {}, 28, 30);
  b.lathe([[1.3, 0], [1.34, 0.05], [1.3, 0.1]], TOY.rubber, {}, 28);
  b.limb([-0.4, 0.4, 0], [-0.95, 2.6, 0], 0.1, TOY.steel, 0.1, 8);
  b.limb([-0.95, 2.6, 0], [0.2, 4.5, 0], 0.1, TOY.steel, 0.09, 8);
  b.ball(0.2, TOY.black, { x: -0.95, y: 2.6 }, 10, 7);
  b.ball(0.17, TOY.black, { x: 0.2, y: 4.5 }, 10, 7);
  // Shade opens downwards, tipped towards the bench.
  b.at({ x: 0.55, y: 4.35, rz: 0.42 }, () => {
    b.lathe([[1.12, -1.1], [1.06, -1.08], [0.46, -0.1], [0.4, 0.28], [0, 0.34]], shell, {}, 24, 40);
    b.lathe([[0.02, -0.1], [0.4, -0.14], [1.04, -1.06]].reverse() as [number, number][], { color: '#fff0c8', rough: 0.4, glow: 0.7 }, {}, 24, 50);
    b.ball(0.34, { color: '#ffe9b8', rough: 0.2, glow: 1 }, { y: -0.62 }, 12, 8);
  });
  b.tube([[-0.9, 0.3, 0.2], [-1.25, 0.1, 0.5], [-1.0, 0.07, 1.0], [-0.3, 0.07, 1.25]], 0.06, TOY.rubber, 18, 6);
  return b.build();
}
