import type { PlayerUnitType } from '../../shared/types';
import { ModelBuilder, RIG, type Model, type Style, type V3 } from './geo';
import { gearOutline, popsicle, stadium } from './kit';
import { TOY, plastic } from './palette';

/**
 * Tin and plastic vehicles. Every one is built around a different household
 * object, so the silhouettes stay apart from a distance: a tape roll, a glue
 * bottle, a clothes peg, a ruler, a cardboard tube.
 */

const P = plastic(1);
const PD = plastic(0.62);
const PL = plastic(1.0, 0.28);
const PDD = plastic(0.36, 0.5);
const DARK: Style = { color: '#17160f', rough: 0.9 };
const GLASS: Style = { color: '#23302c', rough: 0.15 };
const LAMP: Style = { color: '#fff3cf', rough: 0.2, glow: 0.35 };
/** Radius the renderer assumes when it turns distance into wheel angle. */
const WHEEL = 0.24;

function wheel(b: ModelBuilder, x: number, y: number, z: number, r: number, w: number, tyre: Style, hub: Style): void {
  b.rig({ mode: RIG.spin, pivot: [x, y, z], amp: WHEEL / r, extra: 2 }, () => {
    b.at({ x, y, z: z - w / 2, rx: Math.PI / 2 }, () => {
      b.cyl(r, r, w, tyre, {}, 16, r * 0.14);
      b.cyl(r * 0.55, r * 0.5, w + 0.04, hub, { y: -0.02 }, 10, 0.01);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        b.box(r * 0.18, w + 0.06, r * 0.18, tyre, { x: Math.cos(a) * r * 0.32, y: w / 2, z: Math.sin(a) * r * 0.32 }, 0.01);
      }
    });
  });
}

/** Two-eared brass key at the back, turning while the spring runs down. */
function windKey(b: ModelBuilder, x: number, y: number, z: number, s: number, amp = 1): void {
  b.rig({ mode: RIG.spin, pivot: [x, y, z], amp, extra: 0 }, () => {
    b.at({ x, y, z, s }, () => {
      b.cyl(0.05, 0.05, 0.24, TOY.brass, { rz: Math.PI / 2 }, 10);
      for (const k of [-1, 1]) b.torus(0.16, 0.05, TOY.brass, { x: -0.27, z: k * 0.19, ry: Math.PI / 2 }, 7, 14);
      b.box(0.08, 0.1, 0.16, TOY.brass, { x: -0.26 }, 0.02);
    });
  });
}

/** Rubber-band track around two rollers. */
function track(b: ModelBuilder, x: number, z: number, length: number, height: number, width: number): void {
  const r = height / 2;
  b.at({ x, y: r + 0.02, z }, () => {
    b.extrude(stadium(length, height, 7), width, PDD, {}, 0.03);
    const n = Math.round((length - height) / 0.13);
    for (let i = 0; i <= n; i++) {
      const u = -(length - height) / 2 + ((length - height) * i) / n;
      b.box(0.065, 0.045, width + 0.03, PD, { x: u, y: r }, 0.014);
    }
    for (const a of [-0.85, -0.2, 0.45, 1.05]) {
      for (const k of [-1, 1]) b.box(0.045, 0.065, width + 0.03, PD, { x: k * ((length - height) / 2 + Math.cos(a) * r), y: Math.sin(a) * r, rz: k * a }, 0.014);
    }
  });
}

/** Steel coil running from a to b. */
function coil(b: ModelBuilder, from: V3, to: V3, r: number, turns: number, wire: number, style: Style): void {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const rz = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const pts: V3[] = [];
  const n = turns * 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    pts.push([t * len, Math.cos(a) * r, Math.sin(a) * r]);
  }
  b.at({ x: from[0], y: from[1], z: from[2], rz }, () => b.tube(pts, wire, style, n, 6));
}

function tank(): Model {
  const b = new ModelBuilder();
  // Tracks: a stadium outline extruded sideways, with treads and road wheels.
  for (const s of [-1, 1]) {
    const z = s * 0.62;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      pts.push([0.72 + Math.cos(a) * 0.27, 0.3 + Math.sin(a) * 0.27]);
    }
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI / 2 + (i / 8) * Math.PI;
      pts.push([-0.72 + Math.cos(a) * 0.27, 0.3 + Math.sin(a) * 0.27]);
    }
    b.extrude(pts, 0.36, PDD, { z }, 0.03);
    for (let i = 0; i < 13; i++) {
      const x = -0.78 + i * 0.13;
      b.box(0.07, 0.05, 0.4, PD, { x, y: 0.575, z }, 0.015);
    }
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      b.box(0.05, 0.07, 0.4, PD, { x: 0.72 + Math.cos(a) * 0.28, y: 0.3 + Math.sin(a) * 0.28, z, rz: a }, 0.015);
      b.box(0.05, 0.07, 0.4, PD, { x: -0.72 - Math.cos(a) * 0.28, y: 0.3 + Math.sin(a) * 0.28, z, rz: -a }, 0.015);
    }
    for (let i = 0; i < 4; i++) wheel(b, -0.6 + i * 0.4, 0.27, z + s * 0.17, 0.17, 0.08, PD, PL);
    b.box(1.9, 0.05, 0.44, P, { y: 0.65, z }, 0.02); // fenders
  }
  // Hull with a sloped glacis.
  b.extrude([[-0.92, 0.32], [0.86, 0.32], [1.0, 0.5], [0.62, 0.86], [-0.86, 0.86], [-0.98, 0.62]], 0.94, P, {}, 0.045);
  b.box(0.3, 0.05, 0.5, PD, { x: -0.62, y: 0.88 }, 0.015);
  for (let i = 0; i < 4; i++) b.box(0.025, 0.05, 0.44, PDD, { x: -0.72 + i * 0.07, y: 0.905 }, 0.008);
  for (const z of [-0.33, 0.33]) b.cyl(0.075, 0.065, 0.07, PL, { x: 0.83, y: 0.66, z, rz: -0.9 }, 10);
  for (const x of [-0.8, -0.4, 0, 0.4]) for (const z of [-0.475, 0.475]) b.ball(0.028, PL, { x, y: 0.76, z }, 6, 4);
  // Turret and cannon.
  const pv: V3 = [0.02, 0.86, 0];
  b.rig({ mode: RIG.turret, pivot: pv }, () => {
    b.lathe([[0.5, 0], [0.52, 0.04], [0.5, 0.2], [0.42, 0.34], [0.2, 0.41], [0, 0.42]], P, { x: 0.02, y: 0.87, sx: 1.05 }, 20, 40);
    b.cyl(0.17, 0.15, 0.1, PL, { x: -0.13, y: 1.25, z: 0.12 }, 14, 0.02);
    b.box(0.2, 0.12, 0.62, PD, { x: -0.5, y: 1.02 }, 0.04);
    b.limb([-0.4, 1.2, -0.26], [-0.46, 1.78, -0.28], 0.014, PDD, 0.008, 5);
  });
  b.rig({ mode: RIG.barrel, pivot: pv, amp: 0.2 }, () => {
    b.box(0.2, 0.26, 0.3, PD, { x: 0.52, y: 1.06 }, 0.05);
    b.cyl(0.085, 0.075, 0.74, P, { x: 0.58, y: 1.08, rz: -Math.PI / 2 }, 12);
    b.lathe([[0.075, 0], [0.12, 0.03], [0.12, 0.17], [0.07, 0.19], [0.06, 0.05], [0, 0.05]], PD, { x: 1.28, y: 1.08, rz: -Math.PI / 2 }, 12, 30);
  });
  windKey(b, -0.95, 0.66, 0, 1);
  return b.build();
}

function truck(): Model {
  const b = new ModelBuilder();
  for (const x of [-0.72, -0.22, 0.72]) for (const s of [-1, 1]) wheel(b, x, 0.24, s * 0.5, 0.24, 0.17, PDD, PL);
  b.box(2.1, 0.14, 0.62, PD, { y: 0.36 }, 0.03);
  // Cab and bonnet.
  b.box(0.42, 0.34, 0.82, P, { x: 0.88, y: 0.58 }, 0.07);
  b.box(0.03, 0.2, 0.5, PDD, { x: 1.1, y: 0.57 }, 0.01);
  for (const z of [-0.31, 0.31]) b.cyl(0.075, 0.075, 0.05, { color: '#fff3cf', rough: 0.2, glow: 0.35 }, { x: 1.075, y: 0.6, z, rz: -Math.PI / 2 }, 10);
  b.extrude([[0.24, 0.42], [0.72, 0.42], [0.72, 0.74], [0.58, 1.12], [0.24, 1.12]], 0.88, P, {}, 0.04);
  b.box(0.03, 0.26, 0.66, { color: '#23302c', rough: 0.15 }, { x: 0.665, y: 0.92, rz: 0.37 }, 0.01);
  for (const s of [-1, 1]) b.box(0.24, 0.22, 0.03, { color: '#23302c', rough: 0.15 }, { x: 0.42, y: 0.93, z: s * 0.44 }, 0.01);
  b.box(0.1, 0.07, 1.0, PD, { x: 1.1, y: 0.36 }, 0.02);
  // Slatted cargo bed with supplies.
  b.box(1.28, 0.07, 1.0, P, { x: -0.44, y: 0.48 }, 0.02);
  for (const s of [-1, 1]) for (const y of [0.62, 0.78]) b.box(1.28, 0.09, 0.05, P, { x: -0.44, y, z: s * 0.48 }, 0.02);
  for (const y of [0.62, 0.78]) b.box(0.05, 0.09, 0.95, P, { x: -1.06, y }, 0.02);
  for (const x of [-1.0, -0.44, 0.12]) for (const s of [-1, 1]) b.box(0.07, 0.42, 0.07, PD, { x, y: 0.66, z: s * 0.48 }, 0.015);
  b.box(0.42, 0.36, 0.4, TOY.cardboard, { x: -0.72, y: 0.7, z: 0.2, ry: 0.1 }, 0.02);
  b.box(0.44, 0.02, 0.08, TOY.popsicle, { x: -0.72, y: 0.885, z: 0.2, ry: 0.1 }, 0.004);
  b.box(0.4, 0.3, 0.38, TOY.red, { x: -0.7, y: 0.67, z: -0.23, ry: -0.08 }, 0.03);
  b.cyl(0.17, 0.17, 0.4, TOY.blue, { x: -0.18, y: 0.52, z: 0.22 }, 14);
  b.box(0.36, 0.44, 0.34, TOY.cardboard, { x: -0.17, y: 0.74, z: -0.22, ry: 0.15 }, 0.02);
  return b.build();
}

/** Dump truck with a clothes-peg grabber: the peg does the picking, the tub does the carrying. */
function scrapHauler(): Model {
  const b = new ModelBuilder();
  for (const x of [-0.62, 0.66]) for (const s of [-1, 1]) wheel(b, x, 0.3, s * 0.56, 0.3, 0.24, TOY.rubber, TOY.yellow);
  b.box(1.9, 0.14, 0.62, PDD, { y: 0.4 }, 0.03);
  // Cab-over front with a big window.
  b.box(0.6, 0.62, 1.0, P, { x: 0.72, y: 0.78 }, 0.1);
  b.box(0.05, 0.26, 0.8, GLASS, { x: 1.015, y: 0.88 }, 0.02);
  for (const s of [-1, 1]) b.box(0.3, 0.24, 0.04, GLASS, { x: 0.74, y: 0.88, z: s * 0.495 }, 0.015);
  b.box(0.1, 0.13, 1.06, TOY.yellow, { x: 1.02, y: 0.46 }, 0.03);
  for (const z of [-0.34, 0.34]) b.cyl(0.08, 0.08, 0.05, LAMP, { x: 1.0, y: 0.62, z, rz: -Math.PI / 2 }, 10);
  b.cyl(0.08, 0.06, 0.1, { color: '#ffb23e', rough: 0.2, glow: 0.5 }, { x: 0.6, y: 1.08, z: -0.32 }, 10);
  // Tub: a margarine tray with a flared rim.
  b.at({ x: -0.42, y: 0.52 }, () => {
    b.box(1.2, 0.08, 0.9, PD, {}, 0.03);
    for (const s of [-1, 1]) b.box(1.26, 0.52, 0.07, TOY.yellow, { y: 0.27, z: s * 0.5, rx: s * 0.13 }, 0.025);
    b.box(0.07, 0.62, 1.0, TOY.yellow, { x: 0.6, y: 0.32, rz: -0.08 }, 0.025);
    b.box(0.07, 0.42, 1.0, TOY.yellow, { x: -0.62, y: 0.22, rz: 0.24 }, 0.025);
    for (const s of [-1, 1]) for (const x of [-0.36, 0.06, 0.44]) b.box(0.08, 0.46, 0.05, PD, { x, y: 0.26, z: s * 0.555, rx: s * 0.13 }, 0.015);
  });
  // A load is a heap, not a handful.
  b.rig({ mode: RIG.cargo, extra: 1, pivot: [-0.42, 0.6, 0] }, () => {
    b.at({ x: -0.42, y: 0.72 }, () => {
      b.box(0.44, 0.34, 0.4, TOY.red, { x: 0.28, y: 0.12, z: 0.2, rx: 0.4, ry: 0.5 }, 0.05);
      b.box(0.52, 0.22, 0.3, TOY.blue, { x: -0.08, y: 0.18, z: -0.22, rz: 0.4, ry: -0.4 }, 0.04);
      b.cyl(0.2, 0.2, 0.14, TOY.rubber, { x: -0.36, y: 0.08, z: 0.16, rx: 0.8 }, 14, 0.03);
      b.box(0.34, 0.32, 0.26, TOY.teal, { x: 0.02, y: 0.34, z: 0.06, rx: -0.5, rz: 0.4 }, 0.04);
      b.box(0.36, 0.14, 0.24, TOY.white, { x: 0.36, y: 0.24, z: -0.2, rz: -0.5 }, 0.03);
    });
  });
  b.rig({ mode: RIG.cargo, extra: 2, pivot: [-0.42, 0.6, 0] }, () => {
    for (const [x, z, y] of [[-0.22, -0.24, 0.74], [-0.22, 0.02, 0.74], [-0.22, 0.28, 0.74], [-0.22, -0.11, 0.95], [-0.22, 0.15, 0.95]]) {
      b.at({ x: x - 0.62, y, z, rz: -Math.PI / 2 }, () => {
        b.cyl(0.13, 0.13, 0.58, TOY.black, {}, 12, 0.01);
        b.cyl(0.132, 0.13, 0.22, TOY.copper, { y: 0.57 }, 12, 0.015);
        b.cyl(0.05, 0.05, 0.05, TOY.steel, { y: 0.79 }, 8);
      });
    }
  });
  // Wooden clothes peg on a boom behind the cab.
  b.cyl(0.13, 0.1, 0.3, PDD, { x: 0.32, y: 0.62, z: 0.0 }, 12, 0.02);
  b.rig({ mode: RIG.workArm, pivot: [0.32, 1.12, 0], amp: 0.55 }, () => {
    b.limb([0.32, 0.9, 0], [0.5, 1.5, 0], 0.07, PL, 0.06, 8);
    b.limb([0.5, 1.5, 0], [1.02, 1.42, 0], 0.055, PL, 0.05, 8);
    b.ball(0.085, TOY.steel, { x: 0.5, y: 1.5 }, 10, 7);
    b.at({ x: 1.06, y: 1.4, rz: -0.95 }, () => {
      for (const k of [-1, 1]) b.extrude([[-0.16, -0.05], [0.42, -0.045], [0.5, 0.0], [0.42, 0.045], [-0.16, 0.05]], 0.12, TOY.popsicle, { y: k * 0.085, rz: -k * 0.12 }, 0.012);
      coil(b, [0.02, -0.02, 0], [0.02, 0.0, 0], 0.06, 2, 0.018, TOY.steel);
      b.cyl(0.055, 0.055, 0.15, TOY.steel, { x: 0.06, z: -0.075, rx: Math.PI / 2 }, 10);
    });
  });
  return b.build();
}

/** Bulldozer with a ruler for a blade and a little hook crane for putting walls up. */
function dozer(): Model {
  const b = new ModelBuilder();
  for (const s of [-1, 1]) {
    track(b, -0.12, s * 0.5, 1.5, 0.52, 0.32);
    for (const x of [-0.56, -0.12, 0.32]) wheel(b, x, 0.28, s * 0.66, 0.15, 0.07, PD, TOY.yellow);
  }
  b.box(1.34, 0.36, 0.7, P, { x: -0.12, y: 0.56 }, 0.07);
  b.box(0.6, 0.3, 0.6, P, { x: 0.22, y: 0.82 }, 0.09); // engine cover
  for (let i = 0; i < 3; i++) b.box(0.03, 0.18, 0.44, PDD, { x: 0.53, y: 0.78 - i * 0.0, z: 0, rz: 0 }, 0.01);
  b.cyl(0.05, 0.045, 0.34, TOY.steel, { x: 0.3, y: 0.94, z: 0.2 }, 8);
  // Open cab: four posts, a roof, a seat.
  b.box(0.24, 0.12, 0.34, PDD, { x: -0.4, y: 0.82 }, 0.04);
  b.box(0.07, 0.34, 0.34, PDD, { x: -0.54, y: 0.98 }, 0.03);
  for (const x of [-0.66, -0.1]) for (const z of [-0.28, 0.28]) b.cyl(0.028, 0.028, 0.7, PD, { x, y: 0.72, z }, 7);
  b.box(0.74, 0.07, 0.72, TOY.yellow, { x: -0.38, y: 1.44 }, 0.03);
  // Blade: a piece of yellow ruler between two arms.
  b.rig({ mode: RIG.workArm, pivot: [0.1, 0.36, 0], amp: -0.5 }, () => {
    for (const s of [-1, 1]) b.limb([0.1, 0.36, s * 0.74], [0.86, 0.26, s * 0.62], 0.05, PD, 0.05, 7);
    b.at({ x: 0.92, y: 0.32 }, () => {
      for (const [y, x, rz] of [[-0.16, 0.05, 0.4], [0.02, 0, 0], [0.2, 0.05, -0.4]]) b.box(0.06, 0.22, 1.62, TOY.yellow, { x, y, rz }, 0.015);
      for (let i = 0; i < 15; i++) b.box(0.02, i % 5 === 0 ? 0.16 : 0.09, 0.022, TOY.black, { x: 0.035, y: 0.06, z: -0.7 + i * 0.1 }, 0.003);
      b.box(0.1, 0.05, 1.64, PDD, { x: 0.09, y: -0.26, rz: 0.4 }, 0.012);
    });
  });
  // Hook crane at the back.
  b.rig({ mode: RIG.workArm, pivot: [-0.74, 1.0, 0], amp: 0.6 }, () => {
    b.cyl(0.08, 0.07, 0.42, PDD, { x: -0.76, y: 0.68 }, 10, 0.015);
    b.limb([-0.76, 1.08, 0], [-0.32, 1.86, 0], 0.05, TOY.orange, 0.036, 7);
    b.limb([-0.32, 1.86, 0], [-0.28, 1.62, 0], 0.012, TOY.white, 0.012, 5);
    b.torus(0.06, 0.02, TOY.steel, { x: -0.28, y: 1.55 }, 6, 12, 4.4);
  });
  return b.build();
}

/** Open buggy with a glue bottle strapped to its back. */
function buggy(): Model {
  const b = new ModelBuilder();
  for (const x of [-0.56, 0.56]) for (const s of [-1, 1]) wheel(b, x, 0.29, s * 0.52, 0.29, 0.26, TOY.rubber, TOY.white);
  b.extrude([[-0.86, 0.32], [0.7, 0.32], [0.94, 0.44], [0.86, 0.58], [0.34, 0.66], [-0.86, 0.6]], 0.62, P, {}, 0.05);
  for (const s of [-1, 1]) for (const x of [-0.56, 0.56]) b.box(0.66, 0.05, 0.3, P, { x, y: 0.64, z: s * 0.5 }, 0.02);
  b.box(0.05, 0.24, 0.6, GLASS, { x: 0.36, y: 0.76, rz: 0.45 }, 0.015);
  b.box(0.24, 0.1, 0.42, PDD, { x: 0.02, y: 0.66 }, 0.03);
  for (const z of [-0.2, 0.2]) b.cyl(0.075, 0.07, 0.05, LAMP, { x: 0.88, y: 0.52, z, rz: -Math.PI / 2 }, 10);
  // Glue bottle lying back, orange cap up.
  b.at({ x: -0.34, y: 0.66, rz: 0.32 }, () => {
    b.at({ rz: 0 }, () => {
      b.lathe([[0, 0], [0.25, 0], [0.29, 0.05], [0.29, 0.6], [0.22, 0.76], [0.11, 0.8]], TOY.white, { sz: 1.05 }, 18, 50);
      b.lathe([[0.294, 0.12], [0.294, 0.5]], TOY.orange, { sz: 1.05 }, 18);
      for (const a of [0, Math.PI]) {
        b.box(0.07, 0.24, 0.03, TOY.white, { x: Math.sin(a) * 0.3, y: 0.31, z: Math.cos(a) * 0.315, ry: a }, 0.006);
        b.box(0.2, 0.075, 0.03, TOY.white, { x: Math.sin(a) * 0.3, y: 0.31, z: Math.cos(a) * 0.315, ry: a }, 0.006);
      }
      b.lathe([[0.13, 0], [0.13, 0.1], [0.05, 0.3], [0.03, 0.34], [0, 0.34]], TOY.orange, { y: 0.79 }, 14, 40);
    });
  });
  for (const s of [-1, 1]) b.limb([-0.72, 0.62, s * 0.3], [-0.42, 1.18, s * 0.3], 0.03, PDD, 0.03, 6);
  // Hose with a brush, waved over whatever is broken.
  b.rig({ mode: RIG.workArm, pivot: [0.1, 0.78, 0.34], amp: 0.9 }, () => {
    b.tube([[-0.3, 0.86, 0.32], [-0.05, 1.02, 0.4], [0.3, 0.98, 0.38], [0.62, 0.9, 0.3]], 0.035, PDD, 14, 6);
    b.cyl(0.05, 0.05, 0.16, TOY.wood, { x: 0.6, y: 0.9, z: 0.3, rz: -Math.PI / 2 - 0.2 }, 8);
    b.cyl(0.07, 0.045, 0.14, TOY.orange, { x: 0.75, y: 0.87, z: 0.3, rz: -Math.PI / 2 - 0.2 }, 8);
  });
  // Spare tape roll on the bonnet.
  b.torus(0.13, 0.05, { color: '#d9c79a', rough: 0.35 }, { x: 0.62, y: 0.7, rx: Math.PI / 2 }, 8, 16);
  return b.build();
}

/** Half-track: wheels in front, tracks behind, and the coil spring that drives it in plain view. */
function halftrack(): Model {
  const b = new ModelBuilder();
  for (const s of [-1, 1]) {
    wheel(b, 0.72, 0.26, s * 0.52, 0.26, 0.2, TOY.rubber, PL);
    track(b, -0.42, s * 0.54, 1.16, 0.48, 0.28);
    for (const x of [-0.7, -0.42, -0.14]) wheel(b, x, 0.26, s * 0.68, 0.13, 0.07, PD, PL);
    b.box(0.5, 0.05, 0.28, P, { x: 0.72, y: 0.56, z: s * 0.52 }, 0.02);
    b.box(1.22, 0.05, 0.34, P, { x: -0.42, y: 0.55, z: s * 0.54 }, 0.02);
  }
  // Sloped bonnet and open box.
  b.extrude([[-0.96, 0.34], [1.02, 0.34], [1.06, 0.5], [0.96, 0.66], [0.42, 0.76], [0.26, 0.98], [0.12, 0.98], [0.12, 0.72], [-0.96, 0.72]], 0.68, P, {}, 0.035);
  b.box(0.03, 0.18, 0.4, PDD, { x: 1.05, y: 0.52 }, 0.01);
  b.box(0.03, 0.1, 0.5, GLASS, { x: 0.36, y: 0.86, rz: 0.62 }, 0.008);
  for (const s of [-1, 1]) b.box(1.08, 0.3, 0.06, P, { x: -0.44, y: 0.82, z: s * 0.4, rx: s * 0.12 }, 0.02);
  for (const z of [-0.26, 0.26]) b.cyl(0.07, 0.07, 0.05, LAMP, { x: 1.0, y: 0.6, z, rz: -Math.PI / 2 }, 10);
  // The mainspring, lying across the back between two plates.
  b.rig({ mode: RIG.spin, pivot: [-1.0, 0.66, 0], amp: 0.6, extra: 0 }, () => {
    b.at({ x: -1.22, y: 0.66 }, () => {
      coil(b, [0, 0, 0], [0.34, 0, 0], 0.2, 5, 0.032, TOY.steel);
      b.cyl(0.24, 0.24, 0.05, TOY.orange, { x: -0.04, rz: -Math.PI / 2 }, 16, 0.01);
      b.box(0.05, 0.08, 0.4, TOY.brass, { x: -0.06 }, 0.02);
    });
  });
  // Twin popper on a ring, high enough to look up.
  const pv: V3 = [-0.42, 0.98, 0];
  b.cyl(0.34, 0.32, 0.12, PDD, { x: pv[0], y: 0.78 }, 18, 0.02);
  b.rig({ mode: RIG.turret, pivot: pv }, () => {
    b.torus(0.3, 0.045, PL, { x: pv[0], y: 0.93, rx: Math.PI / 2 }, 7, 20);
    b.box(0.26, 0.24, 0.3, P, { x: pv[0], y: 1.08 }, 0.05);
    b.box(0.05, 0.4, 0.56, PL, { x: pv[0] + 0.2, y: 1.2, rz: 0.24 }, 0.02);
    for (const s of [-1, 1]) b.cyl(0.13, 0.13, 0.14, TOY.red, { x: pv[0] - 0.02, y: 1.12, z: s * 0.16 + (s > 0 ? 0 : -0.14), rx: Math.PI / 2 }, 14, 0.025);
  });
  b.rig({ mode: RIG.barrel, pivot: pv, amp: 0.09 }, () => {
    for (const s of [-1, 1]) {
      b.cyl(0.045, 0.04, 0.72, TOY.steel, { x: pv[0] + 0.14, y: 1.18, z: s * 0.1, rz: -Math.PI / 2 + 0.16 }, 10);
      b.cyl(0.065, 0.065, 0.1, TOY.orange, { x: pv[0] + 0.8, y: 1.287, z: s * 0.1, rz: -Math.PI / 2 + 0.16 }, 10, 0.015);
    }
  });
  return b.build();
}

/** Popsicle-stick rotor, soap-bubble canopy, paperclip skids. */
function helicopter(): Model {
  const b = new ModelBuilder();
  b.lathe([[0, -0.62], [0.2, -0.58], [0.34, -0.36], [0.38, -0.05], [0.33, 0.3], [0.2, 0.5], [0, 0.56]], P, { x: 0.02, y: 0.56, rz: -Math.PI / 2, sx: 0.92 }, 18, 60);
  b.lathe([[0, 0.42], [0.16, 0.39], [0.29, 0.26], [0.35, 0.06], [0.345, -0.06]], { color: '#a9dcea', rough: 0.05, glow: 0.05 }, { x: 0.28, y: 0.63, rz: -Math.PI / 2 + 0.25 }, 18, 80);
  b.torus(0.345, 0.03, PL, { x: 0.26, y: 0.62, ry: Math.PI / 2, rz: 0.25 }, 6, 22);
  b.box(0.42, 0.1, 0.5, PD, { x: -0.1, y: 0.9 }, 0.04);
  // Tail boom is a pencil; the eraser end carries the tail rotor.
  b.at({ x: -0.52, y: 0.66, rz: Math.PI / 2 - 0.1 }, () => {
    b.cyl(0.085, 0.06, 0.98, TOY.yellow, {}, 6, 0.005);
    b.cyl(0.075, 0.075, 0.09, TOY.steel, { y: 0.98 }, 10);
    b.cyl(0.07, 0.07, 0.1, { color: '#e58a8a', rough: 0.8 }, { y: 1.06 }, 10, 0.02);
  });
  b.extrude([[0, 0], [-0.3, 0.42], [-0.42, 0.42], [-0.3, 0]], 0.05, P, { x: -1.2, y: 0.74 }, 0.012);
  b.box(0.26, 0.04, 0.62, P, { x: -1.28, y: 0.74 }, 0.015);
  b.rig({ mode: RIG.spin, pivot: [-1.5, 0.98, 0.09], amp: 1.6, extra: 2 }, () => {
    b.cyl(0.05, 0.05, 0.07, TOY.steel, { x: -1.5, y: 0.98, z: 0.05, rx: Math.PI / 2 }, 8);
    for (const a of [0, Math.PI / 2]) popsicle(b, 0.52, 0.09, { x: -1.5, y: 0.98, z: 0.1, rz: a }, TOY.red, 0.02);
  });
  // Mast and rotor.
  b.cyl(0.05, 0.045, 0.34, TOY.steel, { x: -0.06, y: 0.92 }, 10);
  b.rig({ mode: RIG.spin, pivot: [-0.06, 1.28, 0], amp: 1, extra: 1 }, () => {
    b.cyl(0.13, 0.1, 0.09, TOY.orange, { x: -0.06, y: 1.23 }, 14, 0.02);
    for (const a of [0, Math.PI / 2]) popsicle(b, 2.3, 0.17, { x: -0.06, y: 1.28 + a * 0.012, rx: -Math.PI / 2, rz: a }, a ? TOY.wood : TOY.popsicle, 0.035);
  });
  // Paperclip skids.
  for (const s of [-1, 1]) {
    b.tube([[-0.5, 0.1, s * 0.34], [-0.1, 0.05, s * 0.35], [0.4, 0.05, s * 0.35], [0.6, 0.14, s * 0.34], [0.52, 0.2, s * 0.33], [0.2, 0.17, s * 0.32], [-0.3, 0.17, s * 0.32]], 0.025, TOY.steel, 28, 6);
    for (const x of [-0.2, 0.26]) b.limb([x, 0.14, s * 0.33], [x, 0.38, s * 0.2], 0.024, TOY.steel, 0.024, 6);
  }
  windKey(b, -0.5, 0.42, 0, 0.72, 0.12);
  // Chin gun follows the target.
  b.rig({ mode: RIG.barrel, pivot: [0.42, 0.27, 0], amp: 0.06 }, () => {
    b.ball(0.12, PDD, { x: 0.42, y: 0.27 }, 10, 7);
    for (const s of [-1, 1]) b.cyl(0.03, 0.028, 0.34, TOY.steel, { x: 0.46, y: 0.25, z: s * 0.05, rz: -Math.PI / 2 - 0.12 }, 8);
  });
  return b.build();
}

/** A desk tape dispenser that learned to drive. */
function stickerLayer(): Model {
  const b = new ModelBuilder();
  const tape: Style = { color: '#ffd84a', rough: 0.25 };
  for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) wheel(b, x, 0.22, s * 0.44, 0.22, 0.18, TOY.rubber, TOY.orange);
  // Snail-shaped body in two halves, the roll shows between them.
  const shell: [number, number][] = [[-0.92, 0.26], [0.86, 0.26], [0.92, 0.42], [0.62, 0.62], [0.56, 0.86], [0.42, 1.1], [0.18, 1.24], [-0.1, 1.22], [-0.32, 1.06], [-0.44, 0.82], [-0.62, 0.62], [-0.96, 0.54]];
  for (const s of [-1, 1]) b.extrude(shell, 0.13, P, { z: s * 0.27 }, 0.035);
  b.box(1.6, 0.16, 0.5, PD, { x: 0, y: 0.34 }, 0.04);
  b.rig({ mode: RIG.spin, pivot: [0.1, 0.8, 0], amp: 0.6, extra: 2 }, () => {
    b.at({ x: 0.1, y: 0.8, z: -0.18, rx: Math.PI / 2 }, () => {
      b.lathe([[0.22, 0], [0.42, 0], [0.42, 0.36], [0.22, 0.36], [0.22, 0]], tape, {}, 24, 30);
      b.lathe([[0.18, -0.02], [0.225, -0.02], [0.225, 0.38], [0.18, 0.38], [0.18, -0.02]], TOY.cardboard, {}, 18, 30);
    });
  });
  b.cyl(0.09, 0.09, 0.72, TOY.steel, { x: 0.1, y: 0.8, z: -0.36, rx: Math.PI / 2 }, 12, 0.015);
  for (const s of [-1, 1]) b.cyl(0.17, 0.15, 0.06, TOY.orange, { x: 0.1, y: 0.8, z: s > 0 ? 0.33 : -0.39, rx: Math.PI / 2 }, 14, 0.015);
  // Tape runs down the tail to a saw-tooth cutter.
  b.box(0.62, 0.02, 0.32, tape, { x: -0.52, y: 0.68, rz: 0.42 }, 0.004);
  b.box(0.1, 0.1, 0.42, TOY.steel, { x: -0.96, y: 0.52 }, 0.02);
  for (let i = 0; i < 7; i++) b.cyl(0.035, 0.002, 0.09, TOY.steel, { x: -1.02, y: 0.54, z: -0.18 + i * 0.06, rz: Math.PI / 2 }, 4);
  // Printed stickers waiting on the front deck.
  for (let i = 0; i < 3; i++) b.cyl(0.2, 0.2, 0.03, i % 2 ? TOY.white : tape, { x: 0.74, y: 0.5 + i * 0.035, rz: -0.12 }, 16, 0.006);
  for (const z of [-0.2, 0.2]) b.cyl(0.055, 0.05, 0.05, LAMP, { x: 0.9, y: 0.36, z, rz: -Math.PI / 2 }, 10);
  return b.build();
}

/** Clockwork tin robot with a lid for a head and a foam charge for brains. */
function popbot(): Model {
  const b = new ModelBuilder();
  const foam: Style = { color: '#dff4ff', rough: 0.85 };
  for (const s of [-1, 1]) {
    wheel(b, 0.12, 0.13, s * 0.24, 0.13, 0.1, TOY.rubber, TOY.orange);
    wheel(b, -0.16, 0.1, s * 0.22, 0.1, 0.09, TOY.rubber, TOY.orange);
  }
  b.box(0.46, 0.1, 0.34, PDD, { y: 0.17 }, 0.03);
  // Tin drum body.
  b.cyl(0.27, 0.27, 0.46, P, { y: 0.2 }, 20, 0.035);
  for (const y of [0.28, 0.6]) b.torus(0.272, 0.018, PL, { y, rx: Math.PI / 2 }, 5, 22);
  for (const s of [-1, 1]) {
    b.cyl(0.075, 0.075, 0.05, TOY.white, { x: 0.23, y: 0.48, z: s * 0.1, rz: -Math.PI / 2 }, 12, 0.012);
    b.cyl(0.036, 0.036, 0.03, DARK, { x: 0.27, y: 0.48, z: s * 0.1, rz: -Math.PI / 2 }, 8);
  }
  b.box(0.03, 0.03, 0.18, DARK, { x: 0.265, y: 0.35 }, 0.008);
  // Foam pushing the lid up already.
  for (const [x, z, r] of [[0.1, 0.1, 0.12], [-0.08, 0.13, 0.11], [0.02, -0.13, 0.13], [-0.13, -0.04, 0.1], [0.15, -0.06, 0.1]]) b.ball(r, foam, { x, y: 0.67, z }, 9, 6);
  b.at({ x: -0.24, y: 0.74, rz: 0.42 }, () => {
    b.cyl(0.29, 0.27, 0.07, TOY.red, { x: 0.26 }, 20, 0.02);
    b.cyl(0.05, 0.04, 0.07, TOY.yellow, { x: 0.26, y: 0.07 }, 10, 0.012);
  });
  windKey(b, -0.26, 0.42, 0, 0.62, 0.7);
  return b.build();
}

/** Cardboard tube on a cart, propped up at a steep angle. */
function mortar(): Model {
  const b = new ModelBuilder();
  const foam: Style = { color: '#dff4ff', rough: 0.85 };
  for (const s of [-1, 1]) {
    wheel(b, -0.12, 0.42, s * 0.58, 0.42, 0.14, TOY.woodDark, TOY.brass);
    wheel(b, 0.72, 0.2, s * 0.34, 0.2, 0.14, TOY.rubber, PL);
  }
  b.box(1.5, 0.12, 0.6, PD, { x: 0.1, y: 0.42 }, 0.03);
  popsicle(b, 1.1, 0.22, { x: -0.76, y: 0.36, rx: -Math.PI / 2, rz: 0 }, TOY.wood, 0.07);
  b.box(0.16, 0.16, 0.7, PDD, { x: -1.22, y: 0.24 }, 0.04); // recoil spade
  // Elevation gear on both sides.
  for (const s of [-1, 1]) {
    b.extrude(gearOutline(0.3, 12, 0.06), 0.06, TOY.yellow, { x: -0.12, y: 0.66, z: s * 0.34 }, 0.01);
    b.extrude([[-0.34, 0.4], [0.16, 0.4], [0.02, 0.88], [-0.2, 0.88]], 0.07, P, { z: s * 0.28 }, 0.02);
  }
  b.rig({ mode: RIG.recoil, amp: 0.16, pivot: [-0.12, 0.74, 0], extra: 0.12 }, () => {
    b.at({ x: -0.12, y: 0.74, rz: -0.62 }, () => {
      b.lathe([[0, -0.46], [0.26, -0.46], [0.27, -0.4], [0.27, 0.86], [0.21, 0.86], [0.2, 0.2], [0, 0.2]], TOY.cardboard, {}, 20, 30);
      b.lathe([[0.275, -0.48], [0.285, -0.3], [0.275, -0.28]], P, {}, 20, 30);
      for (const y of [0.1, 0.62]) b.lathe([[0.274, 0], [0.284, 0.02], [0.284, 0.14], [0.274, 0.16]], y > 0.5 ? TOY.orange : PL, { y }, 20, 30);
      b.lathe([[0, 0.5], [0.12, 0.48], [0.2, 0.36]], foam, {}, 14, 80);
      b.box(0.05, 0.22, 0.05, TOY.steel, { x: 0.3, y: 0.42 }, 0.01); // sight
    });
  });
  // Foam rounds in an egg-box rack up front.
  b.box(0.46, 0.1, 0.62, TOY.cardboardDark, { x: 0.62, y: 0.52 }, 0.03);
  for (const x of [0.5, 0.74]) for (const z of [-0.2, 0, 0.2]) b.ball(0.105, foam, { x, y: 0.61, z }, 10, 7);
  windKey(b, -0.66, 0.5, 0, 0.6);
  return b.build();
}

type Vehicle = 'tank' | 'truck' | 'scrapHauler' | 'dozer' | 'buggy' | 'halftrack' | 'helicopter' | 'stickerLayer' | 'popbot' | 'mortar';
export const VEHICLE_MODELS: Record<Extract<PlayerUnitType, Vehicle>, () => Model> = {
  tank, truck, scrapHauler, dozer, buggy, halftrack, helicopter, stickerLayer, popbot, mortar,
};
