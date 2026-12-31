import type { BuildingType, NodeType } from '../../shared/types';
import { valueNoise } from '../../shared/rng';
import { ModelBuilder, RIG, displace, rawCyl, rawLathe, type Model, type Style, type V3 } from './geo';
import { bunker, tower } from './models-defences';
import { heartcap, sporecap } from './models-fungus';
import { battery, bottleCap, crayon, gearOutline, lump, popsicle, rnd, scatter } from './kit';
import { TOY, plastic } from './palette';

/**
 * Structures made from things found in a shed: boxes, sticks, batteries, caps.
 * Faction plastic carries ownership; household materials carry identity.
 * Fronts face +z, towards the camera.
 */

const P = plastic(1);
const PD = plastic(0.6);
const PL = plastic(1, 0.28);
const PDD = plastic(0.34, 0.5);
const DARK: Style = { color: '#17160f', rough: 0.9 };
const TAPE: Style = { color: '#d9c79a', rough: 0.35 };
const PAPER: Style = { color: '#efe7cf', rough: 0.9 };

/** Moulded base plate with sprue studs, shared by all player structures. */
function plate(b: ModelBuilder, size: number, h = 0.1): void {
  const s = size - 0.1;
  b.box(s, h, s, PD, { y: h / 2 }, 0.05);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(0.1, 0.09, 0.05, P, { x: x * (s / 2 - 0.2), y: h, z: z * (s / 2 - 0.2) }, 10, 0.015);
}

function flag(b: ModelBuilder, x: number, z: number, y0: number, y1: number, w = 0.9, h = 0.55): void {
  b.cyl(0.04, 0.035, y1 - y0, TOY.white, { x, y: y0, z }, 8);
  b.ball(0.075, TOY.orange, { x, y: y1 + 0.03, z }, 10, 7);
  b.rig({ mode: RIG.flag, pivot: [x, y1 - h / 2 - 0.05, z], phase: 4.2, amp: 0.13 }, () => {
    const n = 6;
    for (let i = 0; i < n; i++) b.box(w / n + 0.012, h, 0.035, i === 2 || i === 3 ? TOY.orange : P, { x: x + (w / n) * (i + 0.5), y: y1 - h / 2 - 0.05, z }, 0.006);
  });
}

function sandbag(b: ModelBuilder, x: number, y: number, z: number, ry: number, s = 1): void {
  b.at({ x, y, z, ry }, () => {
    b.box(0.44 * s, 0.17 * s, 0.25 * s, P, { y: 0.085 * s }, 0.075 * s);
  });
}

function hq(): Model {
  const b = new ModelBuilder();
  plate(b, 4, 0.12);
  // Upturned cardboard box as the bunker body.
  b.box(2.5, 1.5, 2.1, TOY.cardboard, { x: -0.35, y: 0.87, z: -0.35 }, 0.05);
  b.box(2.54, 0.1, 2.14, TOY.cardboardDark, { x: -0.35, y: 0.24, z: -0.35 }, 0.02);
  b.box(0.3, 1.52, 2.13, TAPE, { x: -0.35, y: 0.88, z: -0.35 }, 0.02); // packing tape
  // Moulded roof with raised lip and hatch.
  b.box(2.74, 0.16, 2.34, P, { x: -0.35, y: 1.68, z: -0.35 }, 0.05);
  b.box(2.3, 0.16, 1.9, PD, { x: -0.35, y: 1.8, z: -0.35 }, 0.04);
  b.cyl(0.42, 0.38, 0.2, P, { x: -0.85, y: 1.86, z: -0.55 }, 16, 0.05);
  b.torus(0.2, 0.035, PL, { x: -0.85, y: 2.07, z: -0.55, rx: Math.PI / 2 }, 6, 14);
  // Door and firing slits.
  b.box(0.78, 1.0, 0.08, PD, { x: -0.35, y: 0.62, z: 0.72 }, 0.03);
  b.box(0.58, 0.84, 0.06, DARK, { x: -0.35, y: 0.56, z: 0.76 }, 0.01);
  for (const x of [-1.2, 0.5]) {
    b.box(0.5, 0.26, 0.08, P, { x, y: 1.15, z: 0.71 }, 0.03);
    b.box(0.38, 0.1, 0.06, DARK, { x, y: 1.15, z: 0.75 }, 0.01);
  }
  b.box(0.07, 0.24, 0.6, P, { x: 0.92, y: 1.15, z: -0.3 }, 0.03);
  b.box(0.05, 0.1, 0.46, DARK, { x: 0.95, y: 1.15, z: -0.3 }, 0.01);
  b.box(0.8, 0.06, 0.55, PL, { x: -0.35, y: 0.15, z: 1.02, rx: 0.1 }, 0.02);
  // Drop-off bay: plastic crate with sorted scraps.
  b.at({ x: 1.3, y: 0.12, z: 0.95 }, () => {
    for (const z of [-0.42, 0.42]) b.box(0.95, 0.42, 0.07, PL, { y: 0.21, z }, 0.02);
    for (const x of [-0.44, 0.44]) b.box(0.07, 0.42, 0.84, PL, { x, y: 0.21 }, 0.02);
    b.box(0.3, 0.26, 0.28, TOY.red, { x: -0.2, y: 0.28, z: 0.14, ry: 0.4, rx: 0.2 }, 0.03);
    b.box(0.36, 0.2, 0.22, TOY.yellow, { x: 0.18, y: 0.3, z: 0.1, ry: -0.5, rz: 0.2 }, 0.03);
    b.box(0.26, 0.26, 0.3, TOY.blue, { x: 0.05, y: 0.32, z: -0.2, ry: 0.8, rx: -0.2 }, 0.03);
  });
  // Sandbag wall on two sides.
  for (let i = 0; i < 5; i++) sandbag(b, -1.72, 0.12, -1.3 + i * 0.47 + 0.1, Math.PI / 2 + (rnd(i, 3) - 0.5) * 0.2);
  for (let i = 0; i < 4; i++) sandbag(b, -1.72, 0.27, -1.1 + i * 0.47 + 0.1, Math.PI / 2 + (rnd(i, 4) - 0.5) * 0.2);
  for (let i = 0; i < 2; i++) sandbag(b, -1.38 + i * 0.47, 0.12, 1.25, (rnd(i, 5) - 0.5) * 0.3);
  sandbag(b, -1.15, 0.27, 1.25, 0.1);
  // Straw antenna with a paperclip dish.
  b.cyl(0.035, 0.03, 1.0, TOY.steel, { x: 0.45, y: 1.86, z: -0.95 }, 8);
  b.lathe([[0, 0], [0.16, 0.03], [0.3, 0.12], [0.31, 0.1], [0.17, 0.0], [0, -0.03]], TOY.white, { x: 0.45, y: 2.75, z: -0.95, rz: -0.9, ry: 0.7 }, 14, 80);
  flag(b, 1.35, -1.2, 0.12, 3.35, 1.05, 0.62);
  b.cyl(0.13, 0.11, 0.24, PD, { x: 1.35, y: 0.1, z: -1.2 }, 12);
  return b.build();
}

function depot(): Model {
  const b = new ModelBuilder();
  plate(b, 3);
  // Open slatted crate of popsicle sticks.
  for (const z of [-1.12, 1.12]) for (const y of [0.28, 0.58]) if (z < 0 || y < 0.4) popsicle(b, 2.5, 0.24, { y, z });
  popsicle(b, 2.5, 0.24, { y: 0.88, z: -1.12 });
  for (const x of [-1.14, 1.14]) for (const y of [0.28, 0.58]) popsicle(b, 2.35, 0.24, { x, y, ry: Math.PI / 2 }, y > 0.4 ? TOY.wood : TOY.popsicle);
  for (const x of [-1.16, 1.16]) for (const z of [-1.14, 1.14]) b.box(0.16, z < 0 ? 1.1 : 0.72, 0.16, PD, { x, y: (z < 0 ? 0.55 : 0.36) + 0.08, z }, 0.03);
  // Three sorting bins.
  const bins: [number, Style][] = [
    [-0.7, TOY.red],
    [0, TOY.yellow],
    [0.7, TOY.blue],
  ];
  bins.forEach(([x, s], k) => {
    b.at({ x, y: 0.1, z: -0.35 }, () => {
      b.box(0.62, 0.05, 1.1, PD, { y: 0.03 }, 0.02);
      for (const sx of [-0.29, 0.29]) b.box(0.05, 0.42, 1.1, P, { x: sx, y: 0.22 }, 0.02);
      for (const sz of [-0.53, 0.53]) b.box(0.62, 0.42, 0.05, P, { y: 0.22, z: sz }, 0.02);
      for (let i = 0; i < 6; i++) {
        const r1 = rnd(i, k * 3 + 1);
        const r2 = rnd(i, k * 3 + 2);
        b.box(0.24, 0.2, 0.2, s, { x: (r1 - 0.5) * 0.3, y: 0.32 + r2 * 0.12, z: -0.36 + i * 0.15, rx: r1 * 3, ry: r2 * 3 }, 0.03);
      }
    });
  });
  // Unloading apron with an arrow, and a hand-painted sign.
  b.box(1.5, 0.03, 0.62, PL, { y: 0.115, z: 0.72 }, 0.01);
  b.extrude([[-0.28, 0.02], [0, 0.26], [0.28, 0.02], [0.1, 0.02], [0.1, -0.24], [-0.1, -0.24], [-0.1, 0.02]], 0.02, TOY.orange, { y: 0.14, z: 0.72, rx: -Math.PI / 2 });
  b.cyl(0.05, 0.05, 1.5, TOY.popsicle, { x: 1.16, y: 0.1, z: 1.14 }, 8);
  b.box(0.72, 0.44, 0.06, P, { x: 1.0, y: 1.42, z: 1.18, ry: -0.2 }, 0.02);
  b.box(0.24, 0.24, 0.03, TOY.yellow, { x: 1.0, y: 1.42, z: 1.215, ry: -0.2 }, 0.03);
  return b.build();
}

function barracks(): Model {
  const b = new ModelBuilder();
  plate(b, 3);
  // Ridge tent in faction canvas with stitched seams.
  const canvas: Style = { ...P, rough: 0.82 };
  const canvasD: Style = { ...PD, rough: 0.85 };
  b.at({ x: -0.3, z: -0.1 }, () => {
    const H = 1.75;
    const W = 1.0;
    const L = 2.2;
    const slope = Math.atan2(H - 0.35, W);
    const len = Math.hypot(H - 0.35, W);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        b.box(len + 0.08, 0.06, L / 5 - 0.012, i % 2 ? canvas : canvasD, { x: s * (W / 2 + 0.02), y: 0.35 + (H - 0.35) / 2 + 0.1, z: -L / 2 + (i + 0.5) * (L / 5), rz: -s * slope }, 0.02);
      }
      b.box(0.06, 0.36, L, canvasD, { x: s * (W + 0.02), y: 0.26, z: 0 }, 0.02);
      // Pegs and guy lines.
      for (const z of [-0.9, 0, 0.9]) b.limb([s * (W + 0.0), 0.45, z], [s * (W + 0.24), 0.11, z], 0.014, TOY.white, 0.014, 5);
    }
    b.extrude([[-W, 0.12], [W, 0.12], [W, 0.42], [0, H + 0.05], [-W, 0.42]], 0.05, canvas, { z: -L / 2 + 0.06 });
    // Open front: dark interior, tied-back flaps.
    b.extrude([[-W + 0.05, 0.12], [W - 0.05, 0.12], [W - 0.05, 0.4], [0, H - 0.06], [-W + 0.05, 0.4]], 0.04, DARK, { z: L / 2 - 0.28 });
    b.extrude([[-W, 0.12], [-0.62, 0.12], [-0.3, 0.8], [0, H + 0.02], [-W, 0.42]], 0.06, canvas, { z: L / 2 - 0.04 }, 0.01);
    b.extrude([[W, 0.12], [0.62, 0.12], [0.3, 0.8], [0, H + 0.02], [W, 0.42]], 0.06, canvas, { z: L / 2 - 0.04 }, 0.01);
    // Crayon ridge pole.
    crayon(b, L + 0.7, 0.08, '#c93a2b', { y: H + 0.12, z: 0.1, ry: -Math.PI / 2 });
    b.cyl(0.05, 0.05, H, TOY.popsicle, { y: 0.1, z: L / 2 + 0.02 }, 8);
  });
  // Toy chest with lid ajar.
  b.at({ x: 1.08, y: 0.1, z: -0.55, ry: Math.PI / 2 }, () => {
    b.box(1.1, 0.5, 0.58, TOY.wood, { y: 0.25 }, 0.03);
    b.box(1.14, 0.09, 0.62, TOY.woodDark, { y: 0.63, z: -0.12, rx: -0.55 }, 0.03);
    b.box(0.14, 0.16, 0.03, TOY.brass, { y: 0.4, z: 0.3 }, 0.01);
    for (const x of [-0.42, 0.42]) b.box(0.08, 0.52, 0.6, P, { x, y: 0.25 }, 0.02);
    b.ball(0.16, TOY.red, { x: -0.2, y: 0.56 });
    b.box(0.2, 0.2, 0.2, TOY.blue, { x: 0.18, y: 0.55, rx: 0.4 });
  });
  // Rifle rack.
  b.at({ x: 1.12, y: 0.1, z: 0.72 }, () => {
    b.box(0.5, 0.06, 0.2, PD, { y: 0.03 }, 0.02);
    b.box(0.5, 0.06, 0.08, PD, { y: 0.42 }, 0.02);
    for (let i = 0; i < 3; i++) b.box(0.05, 0.66, 0.05, PDD, { x: -0.16 + i * 0.16, y: 0.36, z: 0.05, rx: -0.12 }, 0.015);
  });
  return b.build();
}

function power(): Model {
  const b = new ModelBuilder();
  plate(b, 2);
  // Battery holder tray.
  b.box(1.72, 0.2, 1.3, TOY.black, { y: 0.2, z: -0.18 }, 0.05);
  for (const x of [-0.85, 0.85]) b.box(0.1, 0.62, 1.3, TOY.black, { x, y: 0.42, z: -0.18 }, 0.03);
  const r = 0.2;
  [-0.6, -0.18, 0.24].forEach((z, i) => {
    const flip = i % 2 === 1;
    battery(b, r, 1.46, { x: flip ? 0.73 : -0.73, y: 0.5, z: z, rz: flip ? Math.PI / 2 : -Math.PI / 2 }, i === 1 ? P : TOY.black);
    b.torus(0.12, 0.022, TOY.steel, { x: flip ? 0.78 : -0.78, y: 0.5, z, ry: Math.PI / 2 }, 5, 12);
  });
  // Wires up to an indicator bulb.
  b.tube([[-0.8, 0.7, -0.62], [-0.5, 1.15, -0.74], [0.0, 1.0, -0.8], [0.45, 1.05, -0.74]], 0.028, TOY.red, 16, 6);
  b.tube([[0.8, 0.7, -0.5], [0.86, 1.1, -0.68], [0.6, 1.08, -0.74]], 0.028, TOY.blue, 12, 6);
  b.cyl(0.15, 0.13, 0.75, P, { x: 0.52, y: 0.3, z: -0.76 }, 12);
  b.cyl(0.13, 0.13, 0.12, TOY.brass, { x: 0.52, y: 1.03, z: -0.76 }, 12);
  b.lathe([[0.11, 0], [0.2, 0.12], [0.2, 0.26], [0.12, 0.38], [0, 0.42]], { color: '#8fe0ff', rough: 0.1, glow: 0.75 }, { x: 0.52, y: 1.13, z: -0.76 }, 14, 80);
  // Volt meter on the front.
  b.box(0.7, 0.34, 0.16, P, { x: -0.3, y: 0.3, z: 0.62, rx: -0.3 }, 0.04);
  b.box(0.48, 0.2, 0.02, PAPER, { x: -0.3, y: 0.33, z: 0.7, rx: -0.3 }, 0.004);
  b.box(0.02, 0.15, 0.02, TOY.red, { x: -0.24, y: 0.34, z: 0.715, rx: -0.3, rz: -0.6 }, 0.002);
  b.box(0.22, 0.12, 0.18, TOY.orange, { x: 0.4, y: 0.2, z: 0.66 }, 0.03);
  return b.build();
}

function workshop(): Model {
  const b = new ModelBuilder();
  plate(b, 4, 0.12);
  const red: Style = { color: '#b9382a', rough: 0.35, metal: 0.15 };
  const redD: Style = { color: '#8b2519', rough: 0.4, metal: 0.15 };
  // Steel toolbox body with the front cut out as a garage.
  b.box(3.1, 1.2, 0.12, red, { y: 0.75, z: -1.32 }, 0.04);
  for (const s of [-1, 1]) {
    b.box(0.12, 1.2, 2.3, red, { x: s * 1.52, y: 0.75, z: -0.2 }, 0.04);
    b.box(0.62, 1.2, 0.12, red, { x: s * 1.24, y: 0.75, z: 0.92 }, 0.04);
    b.box(0.14, 0.24, 0.05, TOY.steel, { x: s * 1.24, y: 1.2, z: 1.0 }, 0.02);
  }
  b.box(1.9, 0.22, 0.12, redD, { y: 1.24, z: 0.92 }, 0.04);
  b.box(3.0, 0.04, 2.2, { color: '#3a3833', rough: 0.9 }, { y: 0.14, z: -0.2 }, 0.01);
  for (let i = 0; i < 7; i++) b.box(0.26, 0.17, 0.03, i % 2 ? TOY.black : TOY.yellow, { x: -0.78 + i * 0.26, y: 1.24, z: 0.99 }, 0.006);
  b.box(1.7, 0.95, 0.04, DARK, { y: 0.62, z: 0.62 }, 0.01);
  b.box(1.75, 0.05, 1.0, PL, { y: 0.14, z: 1.36, rx: 0.05 }, 0.02);
  // Tilted cantilever trays and lid.
  b.box(3.14, 0.1, 1.1, redD, { y: 1.44, z: -0.9, rx: -0.16 }, 0.03);
  b.box(2.9, 0.3, 0.8, red, { y: 1.52, z: 0.2, rx: 0.02 }, 0.05);
  b.box(2.7, 0.04, 0.62, { color: '#3a3833', rough: 0.8 }, { y: 1.675, z: 0.2 }, 0.01);
  // Tools lying in the tray.
  b.box(1.0, 0.08, 0.12, TOY.steel, { x: -0.6, y: 1.74, z: 0.25, ry: 0.14 }, 0.03);
  b.torus(0.13, 0.05, TOY.steel, { x: -1.16, y: 1.74, z: 0.18, rx: Math.PI / 2 }, 6, 12, 4.6);
  b.cyl(0.09, 0.09, 0.5, TOY.yellow, { x: 0.35, y: 1.76, z: 0.2, rz: -Math.PI / 2 }, 10);
  b.cyl(0.035, 0.03, 0.5, TOY.steel, { x: 0.84, y: 1.76, z: 0.2, rz: -Math.PI / 2 }, 8);
  // Carry handle.
  b.tube([[-0.9, 1.6, -0.55], [-0.86, 2.02, -0.55], [-0.5, 2.16, -0.55], [0.5, 2.16, -0.55], [0.86, 2.02, -0.55], [0.9, 1.6, -0.55]], 0.07, TOY.black, 28, 8);
  // Drive gears on the side wall, turning while powered.
  b.rig({ mode: RIG.spin, pivot: [1.62, 0.92, 0.0], amp: 0.5, extra: 0 }, () => {
    b.extrude(gearOutline(0.52, 10, 0.12), 0.14, TOY.yellow, { x: 1.66, y: 0.92, z: 0, ry: Math.PI / 2 }, 0.015);
    b.cyl(0.16, 0.14, 0.12, TOY.steel, { x: 1.72, y: 0.92, z: 0, rz: -Math.PI / 2 }, 12);
    for (let i = 0; i < 4; i++) b.cyl(0.07, 0.07, 0.02, TOY.black, { x: 1.735, y: 0.92 + Math.sin((i * Math.PI) / 2) * 0.27, z: Math.cos((i * Math.PI) / 2) * 0.27, rz: -Math.PI / 2 }, 8);
  });
  b.rig({ mode: RIG.spin, pivot: [1.62, 0.55, -0.72], amp: -0.78, phase: 0.2, extra: 0 }, () => {
    b.extrude(gearOutline(0.36, 8, 0.1), 0.12, TOY.blue, { x: 1.66, y: 0.55, z: -0.72, ry: Math.PI / 2 }, 0.015);
    b.cyl(0.1, 0.09, 0.1, TOY.steel, { x: 1.71, y: 0.55, z: -0.72, rz: -Math.PI / 2 }, 10);
  });
  // Faction banner and spare parts.
  b.box(0.9, 0.5, 0.04, P, { x: -1.24, y: 0.74, z: 1.0 }, 0.01);
  b.box(0.3, 0.3, 0.03, TOY.orange, { x: -1.24, y: 0.74, z: 1.025, rz: Math.PI / 4 }, 0.01);
  b.torus(0.2, 0.08, TOY.rubber, { x: 1.55, y: 0.2, z: 1.45, rx: Math.PI / 2 }, 8, 14);
  b.torus(0.2, 0.08, TOY.rubber, { x: 1.55, y: 0.34, z: 1.45, rx: Math.PI / 2 }, 8, 14);
  return b.build();
}

function barricade(): Model {
  const b = new ModelBuilder();
  const w: Style[] = [TOY.popsicle, TOY.wood, TOY.popsicle, TOY.wood];
  for (let i = 0; i < 4; i++) {
    popsicle(b, 1.05 + (i % 2) * 0.14, 0.24, { x: -0.375 + i * 0.25, y: 0.5 + (i % 2) * 0.05, z: (i % 2) * 0.04, rz: Math.PI / 2 + (rnd(i, 8) - 0.5) * 0.12 }, w[i], 0.09);
  }
  popsicle(b, 1.12, 0.2, { y: 0.68, z: 0.11, rz: 0.05 }, TOY.woodDark, 0.08);
  popsicle(b, 1.12, 0.2, { y: 0.32, z: 0.11, rz: -0.06 }, TOY.woodDark, 0.08);
  popsicle(b, 0.95, 0.18, { x: -0.2, y: 0.36, z: -0.26, rx: 0.72, rz: Math.PI / 2 }, TOY.wood, 0.08);
  popsicle(b, 0.95, 0.18, { x: 0.25, y: 0.36, z: -0.26, rx: 0.72, rz: Math.PI / 2 }, TOY.wood, 0.08);
  // Blob of glue and a faction clip so ownership is visible.
  for (const x of [-0.375, 0.125]) b.ball(0.05, TOY.white, { x, y: 0.68, z: 0.16 }, 8, 5);
  b.box(0.2, 0.26, 0.24, P, { x: 0.38, y: 0.93, z: 0.04 }, 0.05);
  b.box(0.2, 0.26, 0.24, P, { x: -0.38, y: 0.89, z: 0.02 }, 0.05);
  return b.build();
}

function gunnest(): Model {
  const b = new ModelBuilder();
  plate(b, 2, 0.08);
  // Low wall of bottle caps on edge, open at the back.
  const colors: Style[] = [P, TOY.red, PD, P, TOY.blue, PD, P, TOY.yellow];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.82 + (i / 7) * Math.PI * 1.64 + Math.PI / 2;
    const x = Math.cos(a) * 0.72;
    const z = Math.sin(a) * 0.72;
    b.at({ x, y: 0.33, z, ry: -a }, () => bottleCap(b, 0.29, colors[i], { rz: -Math.PI / 2 - 0.12, x: -0.02 }));
  }
  b.cyl(0.42, 0.36, 0.2, PD, { y: 0.06 }, 16, 0.04);
  b.cyl(0.13, 0.1, 0.5, TOY.steel, { y: 0.2 }, 12);
  const pv: V3 = [0, 0.8, 0];
  // Swivelling cap gun with a ring of caps as its magazine.
  b.rig({ mode: RIG.turret, pivot: pv }, () => {
    b.box(0.5, 0.3, 0.3, P, { x: -0.05, y: 0.82 }, 0.07);
    b.at({ x: -0.02, y: 0.86, z: 0.24, rx: Math.PI / 2 }, () => {
      b.cyl(0.24, 0.24, 0.13, TOY.red, {}, 18, 0.03);
      for (let i = 0; i < 8; i++) b.cyl(0.04, 0.03, 0.05, TOY.black, { x: Math.cos((i / 8) * 6.283) * 0.17, y: 0.12, z: Math.sin((i / 8) * 6.283) * 0.17 }, 6);
    });
    b.box(0.2, 0.36, 0.14, TOY.woodDark, { x: -0.36, y: 0.68, rz: -0.5 }, 0.05);
    b.box(0.14, 0.14, 0.07, TOY.steel, { x: -0.28, y: 1.02, rz: 0.4 }, 0.03); // hammer
    b.box(0.05, 0.46, 0.66, PL, { x: 0.22, y: 0.92, rz: 0.12 }, 0.02); // gun shield
  });
  b.rig({ mode: RIG.barrel, pivot: pv, amp: 0.12 }, () => {
    b.cyl(0.09, 0.08, 0.78, TOY.steel, { x: 0.18, y: 0.86, rz: -Math.PI / 2 }, 12);
    b.cyl(0.12, 0.12, 0.16, TOY.orange, { x: 0.92, y: 0.86, rz: -Math.PI / 2 }, 12, 0.02);
    b.cyl(0.07, 0.07, 0.02, DARK, { x: 1.075, y: 0.86, rz: -Math.PI / 2 }, 10);
  });
  return b.build();
}

function zapper(): Model {
  const b = new ModelBuilder();
  plate(b, 2);
  b.lathe([[0.78, 0], [0.8, 0.06], [0.72, 0.26], [0.56, 0.36], [0, 0.36]], P, { y: 0.08 }, 20, 40);
  b.lathe([[0.55, 0], [0.55, 0.1], [0, 0.1]], TOY.black, { y: 0.44 }, 18);
  // Violet tubes behind a wire cage.
  const glow: Style = { color: '#9a7bff', rough: 0.2, glow: 1 };
  for (const [x, z] of [[-0.17, -0.1], [0.17, -0.1], [0, 0.2]]) b.cyl(0.1, 0.1, 1.05, glow, { x, y: 0.5, z }, 10);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.cyl(0.022, 0.022, 1.12, TOY.steel, { x: Math.cos(a) * 0.5, y: 0.5, z: Math.sin(a) * 0.5 }, 5, 0.004);
  }
  for (const y of [0.78, 1.06, 1.34]) b.torus(0.5, 0.02, TOY.steel, { y, rx: Math.PI / 2 }, 5, 20);
  b.lathe([[0.52, 0], [0.72, 0.04], [0.7, 0.1], [0.4, 0.34], [0.2, 0.42], [0, 0.42]], P, { y: 1.6 }, 20, 40);
  b.torus(0.16, 0.035, TOY.steel, { y: 2.12 }, 6, 14);
  // Coiled lead and warning plate.
  b.tube([[0.6, 0.2, 0.5], [0.82, 0.16, 0.66], [0.62, 0.14, 0.84], [0.3, 0.14, 0.8]], 0.035, TOY.black, 14, 6);
  b.at({ y: 0.3, z: 0.72, rx: -0.35 }, () => {
    b.extrude([[-0.2, -0.14], [0.2, -0.14], [0, 0.2]], 0.03, TOY.yellow, {});
    b.box(0.04, 0.14, 0.02, TOY.black, { y: -0.02, z: 0.02 }, 0.004);
  });
  return b.build();
}

function lightpost(): Model {
  const b = new ModelBuilder();
  b.cyl(0.4, 0.34, 0.12, PD, {}, 16, 0.03);
  b.cyl(0.2, 0.15, 0.16, P, { y: 0.1 }, 12, 0.03);
  // Pencil post.
  b.cyl(0.085, 0.085, 2.3, TOY.yellow, { y: 0.2 }, 6, 0.004);
  b.cyl(0.092, 0.092, 0.14, TOY.steel, { y: 2.42 }, 10);
  // Torch heads on a crossbar.
  b.box(0.8, 0.09, 0.1, P, { y: 2.62 }, 0.03);
  const lamp: Style = { color: '#fff0b8', rough: 0.15, glow: 1 };
  for (const s of [-1, 1]) {
    b.at({ x: s * 0.4, y: 2.62, rz: s * 0.85 }, () => {
      b.lathe([[0.09, 0.24], [0.11, 0.1], [0.21, -0.12], [0.22, -0.18], [0.2, -0.18]], PL, {}, 14, 40);
      b.lathe([[0, -0.2], [0.1, -0.19], [0.2, -0.15]], lamp, {}, 14, 80);
    });
  }
  b.ball(0.1, lamp, { y: 2.78 }, 10, 7);
  return b.build();
}

function outpost(): Model {
  const b = new ModelBuilder();
  b.box(2.9, 0.08, 2.9, { color: '#8c6a43', rough: 0.95 }, { y: 0.04 }, 0.04);
  // Toy-block wall around a soup-can hut.
  const cols: Style[] = [TOY.red, TOY.blue, TOY.yellow, P];
  const put = (x: number, z: number, y: number, i: number) => b.box(0.5, 0.42, 0.5, cols[i % 4], { x, y: y + 0.21, z, ry: (rnd(i, 21) - 0.5) * 0.12 }, 0.045);
  let k = 0;
  for (let i = 0; i < 6; i++) put(-1.28 + i * 0.51, -1.2, 0.08, k++);
  for (let i = 1; i < 5; i += 1) put(-1.02 + i * 0.51, -1.2, 0.5, k++);
  for (let i = 1; i < 5; i++) {
    put(-1.28, -1.2 + i * 0.51, 0.08, k++);
    if (i !== 3) put(1.28, -1.2 + i * 0.51, 0.08, k++);
  }
  put(-1.28, -0.95, 0.5, 2);
  put(-1.28, 1.2, 0.08, 3);
  put(-0.77, 1.2, 0.08, 1);
  put(1.28, 1.2, 0.08, 0);
  b.at({ x: -0.35, y: 0.08, z: -0.25 }, () => {
    b.cyl(0.72, 0.72, 1.35, TOY.steel, {}, 22, 0.04);
    b.lathe([[0.735, 0], [0.735, 0.9]], P, { y: 0.22 }, 22);
    for (const y of [0.22, 0.67, 1.12]) b.torus(0.74, 0.02, TOY.steel, { y, rx: Math.PI / 2 }, 5, 24);
    b.cyl(0.66, 0.66, 0.03, TOY.steel, { y: 1.34 }, 22);
    b.box(0.5, 0.72, 0.1, DARK, { y: 0.42, z: 0.71 }, 0.03);
    b.box(0.56, 0.78, 0.08, PD, { y: 0.42, z: 0.68 }, 0.03);
    b.box(0.5, 0.05, 0.36, PL, { y: 0.92, z: 0.84, rx: 0.3 }, 0.01);
  });
  b.at({ x: 0.72, y: 0.08, z: 0.6 }, () => {
    b.box(0.7, 0.36, 0.6, TOY.cardboard, { y: 0.18 }, 0.02);
    b.box(0.56, 0.05, 0.46, DARK, { y: 0.35 }, 0.01);
    b.box(0.22, 0.2, 0.2, TOY.red, { x: -0.12, y: 0.36, rx: 0.5 }, 0.03);
    b.box(0.2, 0.2, 0.22, TOY.yellow, { x: 0.14, y: 0.36, z: 0.05, ry: 0.5 }, 0.03);
  });
  flag(b, 0.62, -0.62, 0.08, 2.7, 0.8, 0.48);
  return b.build();
}

/** Dirt cone with a shaft; `holes` adds side tunnels facing given angles. */
function dirtMound(radius: number, height: number, crater: number, holes: number[], seed: number): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z, n) => (0.72 + 0.36 * valueNoise(x * 2.7 + 9, z * 2.7 + y * 1.3, seed)) * (0.8 + 0.2 * Math.max(0, n.y));
  const pts: [number, number][] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([radius * (1 - t) + crater * t, height * (1 - Math.pow(1 - t, 1.7))]);
  }
  pts.unshift([radius * 1.02, -0.3]);
  pts.push([crater * 0.86, height * 1.03], [crater * 0.7, height * 0.8], [crater * 0.55, height * 0.35], [0, height * 0.2]);
  const raw = rawLathe(pts, 40, 80);
  displace(raw, (v) => {
    const a = Math.atan2(v.z, v.x);
    const d = Math.hypot(v.x, v.z);
    const n = valueNoise(Math.cos(a) * 3 + 11, Math.sin(a) * 3 + v.y * 1.5 + 5, seed) - 0.5;
    const m = valueNoise(v.x * 4 + 3, v.z * 4 + v.y * 4, seed + 1) - 0.5;
    const k = 1 + (n * 0.26 + m * 0.09) * Math.min(1, d);
    v.x *= k;
    v.z *= k;
    v.y += m * 0.16;
  });
  b.add(raw, { color: '#8a5f38', rough: 0.97 });
  b.shade = null;
  b.add(rawCyl(crater * 0.62, crater * 0.62, 0.02, 18), { color: '#140c07', rough: 1 }, { y: height * 0.42 });
  for (const a of holes) {
    const r = radius * 0.62;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    b.at({ x, z, y: height * 0.26, ry: -a }, () => {
      b.add(rawLathe([[0.5, 0], [0.56, 0.1], [0.42, 0.22], [0.36, 0.05], [0.3, -0.4], [0, -0.4]], 16, 60), { color: '#6d472a', rough: 0.97 }, { rz: -Math.PI / 2 + 0.35, s: radius * 0.32 });
      b.cyl(0.36 * radius * 0.32, 0.36 * radius * 0.32, 0.03, { color: '#0e0805', rough: 1 }, { x: 0.02, rz: -Math.PI / 2 + 0.35 }, 14);
    });
  }
  b.shade = null;
  scatter(b, Math.round(radius * 14), radius * 0.72, radius * 1.08, 0.13, { color: '#9a6d42', rough: 0.97 }, seed);
  scatter(b, 14, crater * 1.05, crater * 1.5, 0.12, { color: '#a87a4c', rough: 0.97 }, seed + 9, height * 0.9);
  return b.build();
}

const nest = (): Model => dirtMound(2.35, 2.3, 0.72, [Math.PI * 0.32, Math.PI * 0.86, -Math.PI * 0.45], 5);
const burrow = (): Model => dirtMound(1.38, 1.05, 0.5, [Math.PI * 0.42], 17);
/** Fresh, low and ringed with loose turf: something came up here a moment ago. */
const tunnel = (): Model => dirtMound(0.94, 0.42, 0.46, [], 29);

function mound(): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z, n) => (0.66 + 0.44 * valueNoise(x * 3.1 + 2, z * 3.1 + y * 2, 41)) * (0.78 + 0.22 * Math.max(0, n.y));
  const dirt: Style = { color: '#805734', rough: 0.97 };
  b.add(lump(1.3, 3, 0.2, 18, 11, true), dirt, { y: 0, sy: 0.85 });
  b.add(lump(0.85, 4, 0.24, 14, 9, true), { color: '#8f6540', rough: 0.97 }, { x: -0.72, z: 0.5, sy: 0.9 });
  b.add(lump(0.8, 5, 0.24, 14, 9, true), { color: '#74502f', rough: 0.97 }, { x: 0.74, z: 0.42, sy: 0.95 });
  b.add(lump(0.75, 6, 0.24, 14, 9, true), dirt, { x: 0.5, z: -0.74 });
  b.add(lump(0.62, 7, 0.24, 12, 8, true), { color: '#8f6540', rough: 0.97 }, { x: -0.72, z: -0.66 });
  b.shade = null;
  // Twigs and a pebble jammed into the plug.
  b.limb([-1.1, 0.5, 0.9], [0.5, 1.15, 0.65], 0.06, TOY.woodDark, 0.04, 6);
  b.limb([0.95, 0.35, 0.85], [-0.2, 1.3, -0.1], 0.05, TOY.wood, 0.03, 6);
  b.add(lump(0.26, 8, 0.18, 8, 6, false, true), { color: '#9a9a90', rough: 0.8 }, { x: 0.35, y: 0.95, z: 0.7 });
  scatter(b, 18, 1.0, 1.42, 0.12, dirt, 12);
  return b.build();
}

/** Bamboo-skewer scaffold shown around anything under construction. */
export function scaffoldModel(size: number): Model {
  const b = new ModelBuilder();
  const h = 0.9 + size * 0.42;
  const e = size / 2 - 0.08;
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(0.04, 0.035, h, TOY.popsicle, { x: x * e, z: z * e }, 6, 0.005);
  for (const y of [h * 0.45, h * 0.88]) {
    for (const s of [-1, 1]) {
      b.box(size - 0.1, 0.05, 0.05, TOY.wood, { y, z: s * e }, 0.01);
      b.box(0.05, 0.05, size - 0.1, TOY.wood, { y, x: s * e }, 0.01);
    }
  }
  b.limb([-e, 0.05, e], [e, h * 0.86, e], 0.024, TOY.wood, 0.024, 5);
  b.limb([e, 0.05, -e], [-e, h * 0.86, -e], 0.024, TOY.wood, 0.024, 5);
  if (size > 1) {
    popsicle(b, size * 0.8, 0.24, { y: h * 0.47, z: e - 0.1, rx: Math.PI / 2 });
    for (let i = 0; i < 2; i++) popsicle(b, 0.9, 0.2, { x: -e * 0.4 + i * 0.3, y: 0.05 + i * 0.06, z: e + 0.1 - size * 0.12, rx: Math.PI / 2, ry: 0.3 * i }, TOY.wood);
  }
  return b.build();
}

export const BUILDING_MODELS: Record<BuildingType, () => Model> = {
  hq, depot, barracks, power, workshop, barricade, gunnest, zapper, lightpost, outpost, tower, bunker, nest, burrow, mound, tunnel, sporecap, heartcap,
};

// ---------------------------------------------------------------------------
// Resource nodes
// ---------------------------------------------------------------------------

function toyTruck(): Model {
  const b = new ModelBuilder();
  const Y = TOY.yellow;
  b.at({ y: 0.42, rx: 0.16, rz: -0.07 }, () => {
    b.box(2.1, 0.16, 0.72, TOY.black, { y: 0.0 }, 0.04);
    b.box(0.56, 0.42, 0.9, Y, { x: 0.84, y: 0.24 }, 0.09);
    b.box(0.42, 0.74, 0.92, Y, { x: 0.36, y: 0.42 }, 0.08);
    b.box(0.3, 0.3, 0.95, { color: '#20302f', rough: 0.15 }, { x: 0.42, y: 0.6 }, 0.03);
    b.box(0.04, 0.3, 0.6, TOY.steel, { x: 1.12, y: 0.22 }, 0.02);
    // Tipped red bucket.
    b.at({ x: -0.5, y: 0.34, rz: 0.36 }, () => {
      b.box(1.25, 0.07, 0.98, TOY.red, {}, 0.02);
      for (const s of [-1, 1]) b.box(1.25, 0.42, 0.07, TOY.red, { y: 0.2, z: s * 0.46, rx: s * 0.1 }, 0.02);
      b.box(0.07, 0.46, 0.96, TOY.red, { x: 0.6, y: 0.22 }, 0.02);
    });
    for (const [x, z] of [[0.75, 0.48], [-0.6, 0.48], [-0.6, -0.48]]) {
      b.at({ x, y: -0.1, z, rx: Math.PI / 2 }, () => {
        b.cyl(0.32, 0.32, 0.22, TOY.rubber, { y: -0.11 }, 16, 0.05);
        b.cyl(0.17, 0.15, 0.26, TOY.white, { y: -0.13 }, 10, 0.02);
      });
    }
  });
  // The lost wheel and broken bits.
  b.cyl(0.32, 0.32, 0.22, TOY.rubber, { x: 0.95, z: -0.86, y: 0.02, rx: 0.1 }, 16, 0.05);
  b.cyl(0.17, 0.15, 0.26, TOY.white, { x: 0.95, z: -0.86, y: 0.0, rx: 0.1 }, 10, 0.02);
  b.box(0.4, 0.1, 0.26, Y, { x: -0.3, y: 0.08, z: 1.0, ry: 0.6, rx: 0.2 }, 0.03);
  b.box(0.26, 0.12, 0.2, TOY.red, { x: 0.35, y: 0.08, z: 1.05, ry: -0.6 }, 0.03);
  b.box(0.3, 0.08, 0.14, Y, { x: -1.1, y: 0.06, z: 0.55, ry: 1.1 }, 0.02);
  return b.build();
}

function toyRobot(): Model {
  const b = new ModelBuilder();
  const T = TOY.teal;
  const W = TOY.white;
  // Lying on its back, one arm raised, head knocked aside.
  b.at({ y: 0.36, ry: 0.5, rx: -0.08 }, () => {
    b.box(0.95, 0.55, 0.86, T, {}, 0.09);
    b.box(0.5, 0.06, 0.5, W, { y: 0.29 }, 0.03);
    b.cyl(0.09, 0.09, 0.06, TOY.red, { x: -0.1, y: 0.31, z: 0.1 }, 10);
    b.cyl(0.09, 0.09, 0.06, TOY.yellow, { x: -0.1, y: 0.31, z: -0.12 }, 10);
    b.box(0.2, 0.03, 0.3, TOY.black, { x: 0.12, y: 0.32 }, 0.01);
    for (const s of [-1, 1]) {
      b.cyl(0.14, 0.14, 0.12, TOY.grey, { x: -0.5, y: -0.05, z: s * 0.24, rz: Math.PI / 2 }, 10);
      b.box(0.5, 0.32, 0.3, W, { x: -0.8, y: -0.06, z: s * 0.25, ry: s * 0.12 }, 0.06);
      b.box(0.2, 0.42, 0.36, TOY.orange, { x: -1.08, y: 0.0, z: s * 0.28 }, 0.06);
    }
    b.limb([0.25, 0.05, 0.5], [0.35, 0.62, 0.78], 0.11, W, 0.1);
    b.torus(0.15, 0.06, TOY.orange, { x: 0.38, y: 0.86, z: 0.88, ry: 0.4 }, 7, 12, 4.7);
    b.limb([0.25, -0.1, -0.5], [-0.2, -0.24, -0.86], 0.11, W, 0.1);
    b.torus(0.15, 0.06, TOY.orange, { x: -0.36, y: -0.28, z: -0.98, rx: Math.PI / 2 }, 7, 12, 4.7);
  });
  b.at({ x: 0.72, y: 0.32, z: 0.62, ry: -0.5, rz: 0.4, rx: 0.25 }, () => {
    b.box(0.6, 0.52, 0.62, W, {}, 0.1);
    for (const s of [-1, 1]) b.cyl(0.11, 0.1, 0.08, { color: '#ffcf4a', rough: 0.2, glow: 0.25 }, { x: s * 0.14, y: 0.24, z: 0.06 }, 12);
    b.box(0.3, 0.03, 0.08, TOY.black, { y: 0.26, z: 0.22 }, 0.01);
    b.cyl(0.03, 0.03, 0.24, TOY.steel, { x: 0.28, y: 0.1, rz: -Math.PI / 2 }, 6);
    b.ball(0.08, TOY.red, { x: 0.56, y: 0.1 }, 8, 6);
  });
  b.at({ x: -0.6, y: 0.1, z: 0.98, rx: 0.2 }, () => b.extrude(gearOutline(0.22, 8, 0.06), 0.09, TOY.yellow, { rx: -Math.PI / 2 }, 0.01));
  b.box(0.3, 0.12, 0.2, T, { x: 0.98, y: 0.07, z: -0.5, ry: 0.8 }, 0.03);
  return b.build();
}

function toyCastle(): Model {
  const b = new ModelBuilder();
  const stone: Style = { color: '#c9b6d6', rough: 0.4 };
  const stoneD: Style = { color: '#9f86b8', rough: 0.45 };
  const roof: Style = { color: '#3f6fb8', rough: 0.35 };
  const pink: Style = { color: '#e07a96', rough: 0.35 };
  const tower = (h: number, r: number, cone: boolean) => {
    b.cyl(r, r * 0.94, h, stone, {}, 14, 0.03);
    b.torus(r, 0.04, stoneD, { y: 0.08, rx: Math.PI / 2 }, 5, 16);
    b.cyl(r * 1.16, r * 1.16, 0.14, stoneD, { y: h - 0.05 }, 14, 0.03);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.box(0.13, 0.16, 0.12, stone, { x: Math.cos(a) * r, y: h + 0.15, z: Math.sin(a) * r, ry: -a }, 0.02);
    }
    b.box(0.12, 0.26, 0.05, TOY.black, { y: h * 0.62, z: r * 0.96 }, 0.02);
    if (cone) b.cyl(r * 1.1, 0.02, r * 2.1, roof, { y: h + 0.1 }, 14, 0.01);
  };
  b.box(2.7, 0.12, 2.3, { color: '#79a84a', rough: 0.5 }, { y: 0.06, ry: 0.1 }, 0.05);
  b.at({ x: -0.95, z: -0.7, y: 0.1 }, () => tower(1.7, 0.42, true));
  b.at({ x: 0.95, z: -0.75, y: 0.1 }, () => tower(1.1, 0.42, false));
  // Curtain wall with a gate, snapped in the middle.
  b.box(1.35, 0.85, 0.2, stone, { x: -0.2, y: 0.5, z: -0.8, rz: -0.02 }, 0.03);
  for (let i = 0; i < 4; i++) b.box(0.2, 0.16, 0.22, stoneD, { x: -0.72 + i * 0.36, y: 1.0, z: -0.8 }, 0.02);
  b.box(0.2, 0.8, 1.2, stone, { x: -1.05, y: 0.48, z: 0.1 }, 0.03);
  b.box(0.2, 0.44, 0.9, stone, { x: 1.05, y: 0.3, z: 0.0, rx: 0.12 }, 0.03);
  // Fallen tower.
  b.at({ x: -0.6, y: 0.5, z: 0.85, rz: -Math.PI / 2 + 0.12, ry: 0.3 }, () => tower(1.35, 0.38, false));
  b.cyl(0.44, 0.02, 0.85, pink, { x: 1.32, y: 0.4, z: 0.72, rz: -1.35, ry: 0.4 }, 14, 0.01);
  b.box(0.62, 0.62, 0.12, TOY.woodDark, { x: 0.35, y: 0.24, z: 0.05, rx: -1.2, ry: 0.4 }, 0.03);
  for (let i = 0; i < 9; i++) b.box(0.28, 0.2, 0.22, i % 3 ? stone : pink, { x: 0.3 + rnd(i, 31) * 1.1, y: 0.2 + rnd(i, 33) * 0.16, z: -0.4 + rnd(i, 32) * 1.6, rx: rnd(i, 34) * 3, ry: rnd(i, 35) * 3 }, 0.03);
  return b.build();
}

function batteryPack(): Model {
  const b = new ModelBuilder();
  b.box(1.5, 0.12, 1.1, TOY.blue, { y: 0.08, ry: 0.15 }, 0.04);
  battery(b, 0.24, 1.0, { x: -0.36, y: 0.12, z: -0.25 }, TOY.black);
  battery(b, 0.24, 1.0, { x: 0.18, y: 0.12, z: -0.3 }, { color: '#d63a2a', rough: 0.3 });
  battery(b, 0.24, 1.0, { x: -0.5, y: 0.36, z: 0.28, rz: -Math.PI / 2, ry: 0.15 }, { color: '#d63a2a', rough: 0.3 });
  battery(b, 0.24, 1.0, { x: 0.9, y: 0.25, z: -0.45, rx: Math.PI / 2, rz: 0.25 }, TOY.black);
  b.box(0.7, 0.5, 0.36, { color: '#3b3d40', rough: 0.4 }, { x: 0.05, y: 0.26, z: 0.75, ry: -0.2 }, 0.05);
  for (const x of [-0.12, 0.12]) b.cyl(0.07, 0.06, 0.1, TOY.steel, { x: 0.05 + x, y: 0.5, z: 0.75 - x * -0.2 }, 8);
  b.lathe([[0, 0], [0.09, 0], [0.13, 0.08], [0.1, 0.2], [0, 0.24]], { color: '#8fe0ff', rough: 0.1, glow: 0.9 }, { x: -0.05, y: 0.12, z: -0.62 }, 10, 80);
  return b.build();
}

function crumbs(): Model {
  const b = new ModelBuilder();
  const c1: Style = { color: '#e2bd7c', rough: 0.97 };
  const c2: Style = { color: '#c98f4a', rough: 0.95 };
  b.add(lump(0.6, 3, 0.24, 11, 7, true, true), c1, { x: -0.12, z: -0.05, y: 0.02 });
  b.add(lump(0.4, 4, 0.26, 9, 6, true, true), c2, { x: 0.5, z: 0.3, y: 0.02 });
  b.add(lump(0.34, 5, 0.26, 9, 6, true, true), c1, { x: 0.28, z: -0.5, y: 0.02 });
  b.add(lump(0.28, 6, 0.26, 8, 5, true, true), c2, { x: -0.58, z: 0.42, y: 0.02 });
  for (const [x, y, z] of [[-0.3, 0.5, 0.12], [0.02, 0.56, -0.2], [0.52, 0.34, 0.42], [-0.1, 0.4, 0.4]]) b.ball(0.085, { color: '#4a2413', rough: 0.5 }, { x, y, z }, 7, 5);
  scatter(b, 16, 0.5, 0.95, 0.08, c1, 3);
  return b.build();
}

export const NODE_MODELS: Record<NodeType, () => Model> = { toyTruck, toyRobot, toyCastle, batteryPack, crumbs };
