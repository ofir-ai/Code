import type { UpgradeId } from '../../shared/types';
import { ModelBuilder, RIG, type Model, type Style, type V3 } from './geo';
import { battery, bottleCap, gearOutline, popsicle } from './kit';
import { TOY, plastic } from './palette';

/** Later structures and the parts that upgrades bolt onto standing buildings. */

const P = plastic(1);
const PD = plastic(0.6);
const PL = plastic(1, 0.28);
const PDD = plastic(0.34, 0.5);
const DARK: Style = { color: '#17160f', rough: 0.9 };
const TIN: Style = { color: '#b9382a', rough: 0.35, metal: 0.15 };
const TIN_DARK: Style = { color: '#8b2519', rough: 0.4, metal: 0.15 };

/** Height of the tower's gun above the ground. */
export const TOWER_DECK = 1.86;

/** Popsicle-stick tower under a cocktail umbrella. One tile, so it fits into a wall. */
export function tower(): Model {
  const b = new ModelBuilder();
  b.box(0.94, 0.07, 0.94, PD, { y: 0.035 }, 0.03);
  const H = 1.5;
  // Four splayed legs with crossed braces.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.at({ x: x * 0.33, y: 0.04, z: z * 0.33, rz: x * 0.07, rx: -z * 0.07 }, () => b.box(0.13, H, 0.07, x * z > 0 ? TOY.popsicle : TOY.wood, { y: H / 2 }, 0.025));
  }
  for (const s of [-1, 1]) {
    popsicle(b, 1.0, 0.1, { y: 0.52, z: s * 0.38, rz: s * 0.72 }, TOY.woodDark, 0.04);
    popsicle(b, 1.0, 0.1, { y: 0.96, z: s * 0.35, rz: -s * 0.72 }, TOY.woodDark, 0.04);
    popsicle(b, 1.0, 0.1, { y: 0.52, x: s * 0.38, ry: Math.PI / 2, rz: s * 0.72 }, TOY.woodDark, 0.04);
    popsicle(b, 1.0, 0.1, { y: 0.96, x: s * 0.35, ry: Math.PI / 2, rz: -s * 0.72 }, TOY.woodDark, 0.04);
  }
  // Rungs up the front.
  for (let i = 0; i < 6; i++) b.cyl(0.018, 0.018, 0.34, TOY.white, { x: -0.17, y: 0.22 + i * 0.22, z: 0.42 - i * 0.014, rz: -Math.PI / 2 }, 6);
  // Deck: a jar lid with a faction rim.
  b.cyl(0.55, 0.55, 0.09, TOY.woodDark, { y: H }, 20, 0.02);
  b.lathe([[0.54, 0], [0.6, 0.02], [0.6, 0.3], [0.55, 0.31], [0.54, 0.09], [0, 0.09]], P, { y: H }, 20, 30);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.box(0.03, 0.2, 0.1, PD, { x: Math.cos(a) * 0.605, y: H + 0.16, z: Math.sin(a) * 0.605, ry: -a }, 0.01);
  }
  // Umbrella on a toothpick.
  b.cyl(0.03, 0.022, 1.2, TOY.popsicle, { x: -0.2, y: H }, 7, 0.005);
  b.at({ x: -0.2, y: H + 0.92, rz: 0.12 }, () => {
    b.lathe([[0.75, -0.02], [0.6, 0.05], [0.3, 0.16], [0, 0.27]], P, {}, 20, 80);
    b.lathe([[0, 0.24], [0.3, 0.13], [0.6, 0.02], [0.75, -0.02]], PD, {}, 20, 80);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.at({ ry: -a }, () => b.extrude([[0.05, 0.268], [0.3, 0.178], [0.6, 0.07], [0.76, -0.005], [0.6, 0.05], [0.3, 0.158]], 0.2, TOY.orange, {}, 0));
    }
    b.ball(0.045, TOY.red, { y: 0.29 }, 8, 6);
  });
  // Lookout's gun and a pair of paper-tube binoculars.
  const pv: V3 = [0, TOWER_DECK, 0];
  b.rig({ mode: RIG.turret, pivot: pv }, () => {
    b.cyl(0.07, 0.05, 0.26, PDD, { y: H + 0.08 }, 10);
    b.box(0.26, 0.13, 0.15, PL, { x: 0.02, y: TOWER_DECK - 0.02 }, 0.035);
    for (const s of [-1, 1]) b.cyl(0.06, 0.07, 0.24, TOY.cardboard, { x: -0.02, y: TOWER_DECK + 0.13, z: s * 0.075, rz: -Math.PI / 2 }, 12, 0.01);
    b.box(0.08, 0.05, 0.12, TOY.black, { x: 0.05, y: TOWER_DECK + 0.13 }, 0.01);
  });
  b.rig({ mode: RIG.barrel, pivot: pv, amp: 0.1 }, () => {
    b.cyl(0.035, 0.03, 0.62, TOY.steel, { x: 0.12, y: TOWER_DECK - 0.01, rz: -Math.PI / 2 }, 9);
    b.cyl(0.05, 0.05, 0.08, TOY.orange, { x: 0.72, y: TOWER_DECK - 0.01, rz: -Math.PI / 2 }, 9, 0.012);
  });
  return b.build();
}

/** Two rails that tie a tower to the wall next to it. Reaches from the centre to x = 0.55. */
export function towerLink(): Model {
  const b = new ModelBuilder();
  for (const [y, s] of [[0.32, TOY.wood], [0.68, TOY.woodDark]] as const) popsicle(b, 0.78, 0.2, { x: 0.32, y, z: 0.08 }, s, 0.08);
  popsicle(b, 0.95, 0.24, { x: 0.36, y: 0.5, rz: Math.PI / 2 }, TOY.popsicle, 0.09);
  b.ball(0.05, TOY.white, { x: 0.36, y: 0.68, z: 0.14 }, 8, 5);
  return b.build();
}

/** Lunch box with a gun behind every slit. The lid is held down by four orange clips. */
export function bunker(): Model {
  const b = new ModelBuilder();
  const s = 1.84;
  b.box(1.94, 0.08, 1.94, PDD, { y: 0.04 }, 0.03);
  b.box(s, 0.74, s, P, { y: 0.43 }, 0.2);
  b.box(s - 0.08, 0.1, s - 0.08, PD, { y: 0.12 }, 0.05);
  // Dark slit band, broken by corner posts.
  b.box(s - 0.06, 0.17, s - 0.06, DARK, { y: 0.84 }, 0.16);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(0.24, 0.24, 0.26, P, { x: x * 0.66, y: 0.73, z: z * 0.66 }, 14, 0.02);
  for (const a of [0, 1, 2, 3]) {
    b.at({ ry: (a * Math.PI) / 2 }, () => {
      b.box(0.1, 0.2, 0.1, P, { x: 0.86, y: 0.84 }, 0.02);
      for (const z of [-0.22, 0.22]) {
        b.cyl(0.05, 0.045, 0.3, TOY.steel, { x: 0.76, y: 0.84, z, rz: -Math.PI / 2 }, 9);
        b.cyl(0.066, 0.066, 0.06, TOY.orange, { x: 1.02, y: 0.84, z, rz: -Math.PI / 2 }, 9, 0.01);
      }
      // Clip over the rim.
      b.box(0.07, 0.36, 0.34, TOY.orange, { x: 0.985, y: 0.99, z: 0.52, rz: -0.05 }, 0.03);
      b.box(0.1, 0.07, 0.38, TOY.orange, { x: 0.95, y: 1.16, z: 0.52 }, 0.025);
      for (let i = 0; i < 3; i++) b.box(0.03, 0.5, 0.05, PD, { x: 0.925, y: 0.4, z: -0.4 + i * 0.4 }, 0.012);
    });
  }
  // Lid with a stepped top and a folded handle.
  b.box(2.0, 0.2, 2.0, PL, { y: 1.04 }, 0.1);
  b.box(1.66, 0.13, 1.66, PL, { y: 1.18 }, 0.06);
  b.tube([[-0.52, 1.24, 0.56], [-0.48, 1.36, 0.58], [0.48, 1.36, 0.58], [0.52, 1.24, 0.56]], 0.05, TOY.orange, 20, 8);
  // Moulded lunch emblem: a bitten sandwich.
  b.at({ x: 0, y: 1.255, z: -0.32 }, () => {
    b.extrude([[-0.34, -0.22], [0.34, -0.22], [0, 0.3]], 0.03, TOY.popsicle, { rx: -Math.PI / 2 }, 0.01);
    b.extrude([[-0.26, -0.17], [0.26, -0.17], [0, 0.22]], 0.045, TOY.red, { rx: -Math.PI / 2 }, 0.01);
  });
  // Periscope that turns to the threat.
  b.rig({ mode: RIG.turret, pivot: [0, 1.24, 0.1] }, () => {
    b.cyl(0.12, 0.1, 0.12, PDD, { y: 1.22, z: 0.1 }, 12, 0.015);
    b.cyl(0.055, 0.055, 0.3, PD, { y: 1.3, z: 0.1 }, 10);
    b.box(0.2, 0.13, 0.15, P, { x: 0.05, y: 1.62, z: 0.1 }, 0.035);
    b.cyl(0.05, 0.05, 0.03, { color: '#9fe3ff', rough: 0.08, glow: 0.5 }, { x: 0.14, y: 1.62, z: 0.1, rz: -Math.PI / 2 }, 10);
  });
  return b.build();
}

// --- upgrade kits --------------------------------------------------------------

/** Command Post, first step: a red toolbox wing and a ruler crane over the roof. */
function annex(): Model {
  const b = new ModelBuilder();
  b.at({ x: 1.44, y: 0.12, z: -0.32 }, () => {
    b.box(0.92, 0.86, 1.12, TIN, { y: 0.44 }, 0.05);
    b.box(0.98, 0.2, 1.18, TIN_DARK, { y: 0.96 }, 0.05);
    b.tube([[0, 1.04, -0.36], [0, 1.24, -0.34], [0, 1.24, 0.34], [0, 1.04, 0.36]], 0.05, TOY.black, 20, 8);
    // Three drawers with steel pulls.
    for (let i = 0; i < 3; i++) {
      b.box(0.72, 0.2, 0.05, TIN_DARK, { y: 0.2 + i * 0.24, z: 0.56 + (i === 1 ? 0.14 : 0) }, 0.02);
      b.box(0.3, 0.05, 0.05, TOY.steel, { y: 0.2 + i * 0.24, z: 0.6 + (i === 1 ? 0.14 : 0) }, 0.015);
    }
    b.box(0.66, 0.16, 0.2, DARK, { y: 0.44, z: 0.56 }, 0.01);
    for (const z of [-0.3, 0.3]) b.box(0.05, 0.24, 0.12, TOY.steel, { x: 0.48, y: 0.84, z }, 0.015);
  });
  // Folding yellow ruler as a building crane.
  b.at({ x: 0.55, y: 1.86, z: 0.35 }, () => {
    b.cyl(0.17, 0.13, 0.18, PD, {}, 14, 0.025);
    const seg = (x0: number, y0: number, x1: number, y1: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      b.at({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz: Math.atan2(y1 - y0, x1 - x0) }, () => {
        b.box(len, 0.15, 0.05, TOY.yellow, {}, 0.012);
        for (let i = 0; i < Math.floor(len / 0.09); i++) b.box(0.014, i % 5 ? 0.05 : 0.09, 0.056, TOY.black, { x: -len / 2 + 0.06 + i * 0.09, y: 0.045 - (i % 5 ? 0 : 0.02) }, 0.002);
      });
    };
    b.at({ ry: -0.5 }, () => {
      seg(0, 0.1, -0.12, 1.15);
      seg(-0.12, 1.15, 1.1, 1.42);
      b.cyl(0.05, 0.05, 0.1, TOY.steel, { x: -0.12, y: 1.15, z: -0.05, rx: Math.PI / 2 }, 10);
      b.limb([1.06, 1.4, 0], [1.06, 0.92, 0], 0.012, TOY.white, 0.012, 5);
      b.box(0.2, 0.16, 0.2, TOY.blue, { x: 1.06, y: 0.84 }, 0.03);
    });
  });
  return b.build();
}

/** Command Post, second step: a bent coat hanger with lights on it. */
function mast(): Model {
  const b = new ModelBuilder();
  const wire = 0.035;
  const lamp: Style = { color: '#ff6a3d', rough: 0.2, glow: 1 };
  b.at({ x: -1.28, y: 1.84, z: 0.3 }, () => {
    b.cyl(0.24, 0.18, 0.2, P, {}, 16, 0.03);
    for (const [y0, w] of [[0.18, 0.5], [0.95, 0.38], [1.6, 0.27]] as const) {
      const h = y0 < 0.5 ? 0.86 : y0 < 1.2 ? 0.74 : 0.62;
      b.tube([[-w, y0, 0], [w, y0, 0], [w * 0.9, y0 + 0.06, 0], [0, y0 + h, 0], [-w * 0.9, y0 + 0.06, 0], [-w, y0, 0]], wire, TOY.steel, 36, 6);
      for (const s of [-1, 1]) b.ball(0.055, lamp, { x: s * w, y: y0 }, 8, 6);
    }
    // The hook on top.
    b.tube([[0, 2.18, 0], [0, 2.42, 0], [0.12, 2.56, 0], [0.24, 2.44, 0], [0.2, 2.3, 0]], wire, TOY.steel, 20, 6);
    b.ball(0.09, lamp, { y: 2.2 }, 10, 7);
    // Two bottle-cap dishes.
    bottleCap(b, 0.24, TOY.white, { x: 0.12, y: 1.28, z: 0.14, rx: -1.1 }, P);
    bottleCap(b, 0.19, TOY.blue, { x: -0.16, y: 0.72, z: 0.14, rx: -1.1, ry: 0.4 }, TOY.white);
  });
  // Parcel hoop where the Airmail Crate gets hooked.
  b.torus(0.32, 0.04, TOY.orange, { x: 0.0, y: 2.14, z: -1.18, ry: 0.4 }, 7, 22);
  b.cyl(0.05, 0.05, 0.2, PD, { x: 0, y: 1.84, z: -1.18 }, 8);
  return b.build();
}

/** Barracks: a tin locker with the odd gear hanging out of it. */
function locker(): Model {
  const b = new ModelBuilder();
  const blue: Style = { color: '#3f7f93', rough: 0.4, metal: 0.2 };
  const blueD: Style = { color: '#2c5a69', rough: 0.45, metal: 0.2 };
  b.at({ x: -1.08, y: 0.1, z: 1.14 }, () => {
    b.box(0.72, 1.3, 0.42, blue, { y: 0.65 }, 0.03);
    b.box(0.6, 1.12, 0.04, DARK, { y: 0.66, z: 0.2 }, 0.01);
    b.box(0.6, 0.04, 0.3, blueD, { y: 0.92, z: 0.1 }, 0.01);
    for (const s of [-1, 1]) {
      b.at({ x: s * 0.36, y: 0.65, z: 0.21, ry: s * -1.0 }, () => {
        b.box(0.34, 1.2, 0.04, blue, { x: -s * -0.17 }, 0.015);
        for (let i = 0; i < 3; i++) b.box(0.2, 0.025, 0.05, blueD, { x: s * 0.17, y: 0.38 + i * 0.06 }, 0.005);
      });
    }
    // Lobber caps on the shelf, a spray tank and a launch tube below.
    for (let i = 0; i < 3; i++) b.cyl(0.085, 0.075, 0.07, i % 2 ? TOY.yellow : TOY.red, { x: -0.17 + i * 0.17, y: 0.95, z: 0.14 }, 12, 0.015);
    b.cyl(0.1, 0.09, 0.42, PL, { x: -0.14, y: 0.12, z: 0.14 }, 12, 0.03);
    b.cyl(0.08, 0.1, 0.56, TOY.orange, { x: 0.14, y: 0.12, z: 0.13, rz: -0.12 }, 12, 0.015);
    b.box(0.26, 0.26, 0.05, TOY.orange, { y: 1.42, z: 0.1, rz: Math.PI / 4 }, 0.02);
    b.box(0.13, 0.13, 0.06, P, { y: 1.42, z: 0.105, rz: Math.PI / 4 }, 0.01);
  });
  return b.build();
}

/** Workshop: landing pad, jib crane and an open gear train on the roof. */
function gearworks(): Model {
  const b = new ModelBuilder();
  b.at({ x: 0.72, y: 1.7, z: 0.42 }, () => {
    for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]]) b.cyl(0.05, 0.05, 0.3, TOY.steel, { x, z }, 8);
    b.cyl(0.86, 0.86, 0.08, PD, { y: 0.28 }, 26, 0.02);
    b.lathe([[0.78, 0.0], [0.86, 0.0], [0.86, 0.03], [0.78, 0.03]], TOY.yellow, { y: 0.34 }, 26, 30);
    for (const x of [-0.2, 0.2]) b.box(0.1, 0.02, 0.56, TOY.white, { x, y: 0.375 }, 0.004);
    b.box(0.34, 0.02, 0.1, TOY.white, { y: 0.375 }, 0.004);
    for (let i = 0; i < 6; i++) b.ball(0.045, { color: '#8fe0ff', rough: 0.1, glow: 0.9 }, { x: Math.cos((i / 6) * 6.283) * 0.82, y: 0.39, z: Math.sin((i / 6) * 6.283) * 0.82 }, 8, 5);
  });
  // Gear pair standing on the left tray; turns with the assembly line.
  b.rig({ mode: RIG.spin, pivot: [-0.72, 2.12, 0.34], amp: 0.6, extra: 2 }, () => {
    b.extrude(gearOutline(0.46, 12, 0.1), 0.12, TOY.brass, { x: -0.72, y: 2.12, z: 0.34 }, 0.015);
    b.cyl(0.13, 0.13, 0.2, TOY.steel, { x: -0.72, y: 2.12, z: 0.24, rx: Math.PI / 2 }, 12);
    for (let i = 0; i < 5; i++) b.cyl(0.06, 0.06, 0.13, TOY.black, { x: -0.72 + Math.cos(i * 1.257) * 0.24, y: 2.12 + Math.sin(i * 1.257) * 0.24, z: 0.277, rx: Math.PI / 2 }, 8);
  });
  b.rig({ mode: RIG.spin, pivot: [-1.28, 1.98, 0.34], amp: -0.92, phase: 0.2, extra: 2 }, () => {
    b.extrude(gearOutline(0.3, 8, 0.09), 0.12, TOY.teal, { x: -1.28, y: 1.98, z: 0.34 }, 0.015);
    b.cyl(0.08, 0.08, 0.18, TOY.steel, { x: -1.28, y: 1.98, z: 0.25, rx: Math.PI / 2 }, 10);
  });
  for (const x of [-0.72, -1.28]) b.box(0.12, 0.5, 0.06, PDD, { x, y: 1.86, z: 0.18 }, 0.02);
  // Jib crane over the garage door.
  b.cyl(0.08, 0.07, 1.1, TOY.orange, { x: -1.55, y: 1.42, z: 0.86 }, 10, 0.015);
  b.limb([-1.55, 2.46, 0.86], [-0.55, 2.62, 1.3], 0.055, TOY.orange, 0.045, 7);
  b.limb([-1.55, 2.1, 0.86], [-1.0, 2.55, 1.1], 0.03, TOY.orange, 0.03, 6);
  b.limb([-0.58, 2.6, 1.28], [-0.58, 2.02, 1.28], 0.014, TOY.white, 0.014, 5);
  b.torus(0.09, 0.028, TOY.steel, { x: -0.58, y: 1.94, z: 1.28 }, 6, 14, 4.5);
  return b.build();
}

/** Zapper refit for the ground: a fat copper coil with a ball on top. */
function arcCoil(): Model {
  const b = new ModelBuilder();
  const glow: Style = { color: '#b48bff', rough: 0.15, glow: 1 };
  b.cyl(0.3, 0.24, 0.12, TOY.black, { y: 1.98 }, 16, 0.02);
  b.cyl(0.13, 0.1, 0.72, TOY.white, { y: 2.06 }, 12);
  for (let i = 0; i < 6; i++) b.torus(0.3 - i * 0.028, 0.055, TOY.copper, { y: 2.14 + i * 0.105, rx: Math.PI / 2 }, 8, 22);
  b.ball(0.23, glow, { y: 2.92 }, 16, 11);
  b.torus(0.24, 0.03, TOY.copper, { y: 2.92, rx: Math.PI / 2 }, 6, 22);
  // Four grounding posts at the corners, all wired to the base.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.cyl(0.07, 0.05, 0.82, PD, { x: x * 0.74, y: 0.1, z: z * 0.74 }, 10, 0.015);
    b.ball(0.1, TOY.copper, { x: x * 0.74, y: 0.98, z: z * 0.74 }, 10, 7);
    b.limb([x * 0.72, 0.8, z * 0.72], [x * 0.4, 1.0, z * 0.4], 0.02, TOY.copper, 0.02, 5);
  }
  return b.build();
}

/** Zapper refit for the sky: three emitters on a yoke, all looking up. */
function skyZapper(): Model {
  const b = new ModelBuilder();
  const glow: Style = { color: '#8fe8ff', rough: 0.12, glow: 1 };
  b.cyl(0.36, 0.3, 0.14, TOY.black, { y: 1.96 }, 18, 0.025);
  b.rig({ mode: RIG.turret, pivot: [0, 2.1, 0] }, () => {
    b.cyl(0.15, 0.15, 0.2, PD, { y: 2.06 }, 14, 0.02);
    for (const s of [-1, 1]) b.box(0.18, 0.5, 0.08, P, { y: 2.42, z: s * 0.42 }, 0.03);
    b.box(0.24, 0.12, 0.92, PD, { y: 2.22 }, 0.03);
    b.cyl(0.05, 0.05, 1.0, TOY.steel, { y: 2.54, z: -0.5, rx: Math.PI / 2 }, 10);
  });
  b.rig({ mode: RIG.barrel, pivot: [0, 2.1, 0], amp: 0.05 }, () => {
    b.at({ y: 2.54, rz: 0.82 }, () => {
      for (const z of [-0.24, 0, 0.24]) {
        const y = z ? -0.1 : 0.12;
        b.lathe([[0.05, 0], [0.09, 0.02], [0.24, 0.22], [0.26, 0.21], [0.12, 0.0]], z ? TOY.white : P, { x: 0.12, y, z, rz: -Math.PI / 2 }, 16, 50);
        b.cyl(0.03, 0.03, 0.42, TOY.steel, { x: 0.02, y, z, rz: -Math.PI / 2 }, 8);
        b.ball(0.075, glow, { x: 0.46, y, z }, 10, 7);
      }
    });
  });
  // Extra cells strapped to the base.
  for (const s of [-1, 1]) battery(b, 0.12, 0.62, { x: s * 0.76, y: 0.12, z: -0.62 }, s > 0 ? P : TOY.black);
  b.tube([[0.76, 0.76, -0.62], [0.62, 1.3, -0.5], [0.52, 1.8, -0.2], [0.3, 2.02, -0.1]], 0.026, TOY.blue, 16, 6);
  b.tube([[-0.76, 0.76, -0.62], [-0.62, 1.3, -0.5], [-0.52, 1.8, -0.2], [-0.3, 2.02, -0.1]], 0.026, TOY.red, 16, 6);
  return b.build();
}

/** Drawn over the finished building, in its own coordinates. */
export const UPGRADE_MODELS: Record<UpgradeId, () => Model> = { annex, mast, locker, gearworks, arcCoil, skyZapper };

// --- small stuff ---------------------------------------------------------------

/** Round sticker with a smile on it, radius 1. */
export function stickerPad(): Model {
  const b = new ModelBuilder();
  const face: Style = { color: '#ffd84a', rough: 0.2 };
  b.lathe([[1, 0], [1, 0.02], [0.96, 0.03], [0, 0.03]], TOY.white, {}, 34, 40);
  b.lathe([[0.88, 0.032], [0, 0.036]], face, {}, 34, 80);
  for (const s of [-1, 1]) b.cyl(0.1, 0.1, 0.014, TOY.black, { x: s * 0.28, y: 0.034, z: -0.24 }, 14, 0.002);
  b.torus(0.5, 0.05, TOY.black, { y: 0.036, rx: Math.PI / 2, sz: 0.4 }, 5, 20, Math.PI);
  // One corner peels up.
  b.box(0.34, 0.02, 0.3, TOY.white, { x: 0.78, y: 0.09, z: 0.52, ry: -0.6, rz: 0.5 }, 0.004);
  return b.build();
}

/** Folded paper dart that drops the Airmail Crate. */
export function paperPlane(): Model {
  const b = new ModelBuilder();
  const paper: Style = { color: '#f4efe0', rough: 0.85 };
  const edge: Style = { color: '#cf4a3a', rough: 0.8 };
  for (const s of [-1, 1]) {
    b.at({ rx: -s * 0.18 }, () => {
      const o: [number, number][] = [[1.2, 0], [-0.9, 0.95], [-0.72, 0.1], [-0.9, 0]];
      b.extrude(s > 0 ? o.map(([x, y]): [number, number] => [x, -y]).reverse() : o, 0.025, paper, { rx: -Math.PI / 2 }, 0);
      b.limb([-0.88, 0.02, s * 0.9], [-0.1, 0.02, s * 0.57], 0.03, edge, 0.02, 5);
    });
  }
  b.extrude([[1.1, 0], [-0.86, 0], [-0.8, -0.34]], 0.04, paper, {}, 0);
  return b.build();
}

/** Parcel under a handkerchief parachute. */
export function parcel(): Model {
  const b = new ModelBuilder();
  b.box(0.62, 0.46, 0.54, TOY.cardboard, { y: 0.23 }, 0.03);
  b.box(0.64, 0.48, 0.09, TOY.red, { y: 0.23 }, 0.01);
  b.box(0.09, 0.48, 0.56, TOY.red, { y: 0.23 }, 0.01);
  return b.build();
}
export function parachute(): Model {
  const b = new ModelBuilder();
  const cloth: Style = { color: '#e9eef2', rough: 0.9 };
  b.lathe([[0.86, 0], [0.8, 0.2], [0.58, 0.42], [0.28, 0.54], [0, 0.58]], cloth, { y: 1.35 }, 16, 60);
  b.lathe([[0, 0.55], [0.27, 0.51], [0.56, 0.39], [0.77, 0.18], [0.83, 0]], TOY.orange, { y: 1.34 }, 16, 60);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.785;
    b.limb([Math.cos(a) * 0.84, 1.36, Math.sin(a) * 0.84], [Math.cos(a) * 0.2, 0.46, Math.sin(a) * 0.2], 0.012, TOY.white, 0.012, 4);
  }
  return b.build();
}

/** Diamond kite with a lit tail, hangs over a lit spot. */
export function flareKite(): Model {
  const b = new ModelBuilder();
  const lit: Style = { color: '#ff8a2a', rough: 0.4, glow: 0.35 };
  b.extrude([[0, -0.75], [0.5, 0.1], [0, 0.55], [-0.5, 0.1]], 0.04, lit, {}, 0.01);
  b.box(0.05, 1.3, 0.07, TOY.popsicle, { y: -0.1 }, 0.01);
  b.box(1.0, 0.05, 0.07, TOY.popsicle, { y: 0.1 }, 0.01);
  b.rig({ mode: RIG.flag, pivot: [0, -0.75, 0], phase: 5, amp: 0.2 }, () => {
    for (let i = 0; i < 5; i++) b.box(0.05, 0.16, 0.04, i % 2 ? TOY.red : TOY.white, { x: 0.05 * i, y: -0.86 - i * 0.17 }, 0.01);
  });
  return b.build();
}
