import type { UnitType } from '../../shared/types';
import { P, PD, PDD, PL, arm, base, head, legs, rifle, torso } from './figure';
import { ModelBuilder, RIG, type Model, type V3 } from './geo';
import { TOY } from './palette';

/** Specialists, the three heroes and what they leave in the grass. */

const STRAW = { color: '#d8453a', rough: 0.4 } as const;
const CORK = { color: '#b98753', rough: 0.9 } as const;

/** Champagne cork, base at the origin, pointing along +y. */
function cork(b: ModelBuilder, s = 1): void {
  b.lathe([[0, 0], [0.085 * s, 0], [0.09 * s, 0.02 * s], [0.085 * s, 0.13 * s], [0.115 * s, 0.15 * s], [0.12 * s, 0.22 * s], [0.08 * s, 0.27 * s], [0, 0.28 * s]], CORK, {}, 12, 60);
}

/** Sniper: lies on one knee behind a striped drinking straw with a bottle for a scope. */
function marksman(): Model {
  const b = new ModelBuilder();
  base(b);
  // One knee on the ground.
  b.limb([0, 0.47, 0.12], [0.3, 0.46, 0.16], 0.098, P, 0.085);
  b.limb([0.3, 0.46, 0.16], [0.28, 0.14, 0.16], 0.078, P, 0.07);
  b.box(0.235, 0.115, 0.145, PD, { x: 0.33, y: 0.115, z: 0.16 }, 0.035);
  b.limb([0, 0.47, -0.12], [0.06, 0.16, -0.16], 0.098, P, 0.082);
  b.limb([0.06, 0.16, -0.16], [-0.3, 0.13, -0.18], 0.078, P, 0.07);
  b.box(0.12, 0.2, 0.14, PD, { x: -0.36, y: 0.16, z: -0.18 }, 0.03);
  const y = 0.42;
  b.rig({ mode: RIG.recoil, amp: 0.16, pivot: [0, 0.4, 0], extra: 0.2 }, () => {
    torso(b, y);
    // Grass cloak: strips hanging from the shoulders.
    for (let i = 0; i < 9; i++) {
      const z = -0.24 + i * 0.06;
      b.box(0.05, 0.42 + (i % 3) * 0.07, 0.05, i % 2 ? PD : PL, { x: -0.2 - (i % 2) * 0.03, y: y + 0.18, z, rz: -0.18 - (i % 3) * 0.05 }, 0.015);
    }
    head(b, 'hood', y + 0.56);
    arm(b, 1, y, [0.16, y + 0.18, 0.3], [0.26, y + 0.36, 0.14]);
    arm(b, -1, y, [0.3, y + 0.24, -0.22], [0.62, y + 0.36, 0.06]);
    // The rifle: a wooden stock and a very long striped straw.
    b.box(0.42, 0.13, 0.07, TOY.wood, { x: 0.1, y: y + 0.4, z: 0.1, rz: 0.06 }, 0.03);
    for (let i = 0; i < 7; i++) b.cyl(0.04, 0.04, 0.17, i % 2 ? TOY.white : STRAW, { x: 0.3 + i * 0.165, y: y + 0.44, z: 0.1, rz: -Math.PI / 2 }, 10, 0.002);
    b.cyl(0.055, 0.055, 0.05, PDD, { x: 1.44, y: y + 0.44, z: 0.1, rz: -Math.PI / 2 }, 10);
    b.cyl(0.05, 0.065, 0.3, TOY.black, { x: 0.12, y: y + 0.55, z: 0.1, rz: -Math.PI / 2 }, 12);
    b.cyl(0.055, 0.055, 0.01, TOY.glass, { x: 0.42, y: y + 0.55, z: 0.1, rz: -Math.PI / 2 }, 12);
    // Matchstick bipod.
    for (const s of [-1, 1]) b.limb([0.85, y + 0.42, 0.1], [0.92, 0.09, 0.1 + s * 0.17], 0.022, TOY.wood, 0.02, 6);
  });
  return b.build();
}

/** Machine gunner: wide stance, a drum the size of a yoghurt lid under the gun. */
function gunner(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.25, 0.06);
  const y = 0.56;
  b.rig({ mode: RIG.recoil, amp: 0.06, pivot: [0, 0.6, 0], extra: 0.2 }, () => {
    b.at({ sx: 1.12, sz: 1.14 }, () => torso(b, y));
    // Belts of push pins crossed over the chest.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.cyl(0.026, 0.02, 0.07, TOY.brass, { x: 0.185, y: y + 0.12 + i * 0.075, z: s * (-0.15 + i * 0.075), rz: -Math.PI / 2 }, 7);
    head(b, 'helmet', y + 0.58);
    b.box(0.2, 0.34, 0.36, PD, { x: -0.28, y: y + 0.24 }, 0.05);
    b.tube([[-0.24, y + 0.42, -0.2], [0.0, y + 0.3, -0.42], [0.3, y + 0.2, -0.24], [0.36, y + 0.16, -0.04]], 0.045, TOY.brass, 14, 6);
    arm(b, 1, y, [0.06, y + 0.12, 0.36], [0.24, y + 0.18, 0.2]);
    arm(b, -1, y, [0.3, y + 0.16, -0.3], [0.62, y + 0.26, -0.02]);
    b.box(0.62, 0.15, 0.12, PD, { x: 0.36, y: y + 0.2, z: 0.08 }, 0.03);
    b.box(0.2, 0.1, 0.09, PDD, { x: -0.02, y: y + 0.16, z: 0.08 }, 0.025);
    b.lathe([[0, 0], [0.2, 0], [0.215, 0.02], [0.215, 0.1], [0.2, 0.12], [0, 0.12]], PL, { x: 0.34, y: y + 0.0, z: 0.02, rx: Math.PI / 2 }, 20, 40);
    b.cyl(0.055, 0.055, 0.44, PDD, { x: 0.66, y: y + 0.22, z: 0.08, rz: -Math.PI / 2 }, 12);
    for (let i = 0; i < 4; i++) b.torus(0.07, 0.016, PL, { x: 0.74 + i * 0.09, y: y + 0.22, z: 0.08, ry: Math.PI / 2 }, 6, 14);
    b.cyl(0.07, 0.085, 0.08, PDD, { x: 1.08, y: y + 0.22, z: 0.08, rz: -Math.PI / 2 }, 12);
    b.box(0.05, 0.12, 0.05, PDD, { x: 0.52, y: y + 0.33, z: 0.08 }, 0.015);
  });
  return b.build();
}

/** Bazooka: a cardboard roll on the shoulder, corks in the quiver. */
function rocketeer(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.2, 0.02);
  const y = 0.62;
  torso(b, y);
  head(b, 'hardhat', y + 0.57);
  b.rig({ mode: RIG.recoil, amp: 0.2, pivot: [0, y + 0.4, 0.2], extra: 0.12 }, () => {
    b.at({ x: 0.04, y: y + 0.56, z: 0.29, rz: -Math.PI / 2 }, () => {
      b.lathe([[0.13, -0.62], [0.165, -0.62], [0.165, 0.7], [0.13, 0.7], [0.13, -0.62]], TOY.cardboard, {}, 18, 30);
      for (let i = 0; i < 5; i++) b.torus(0.167, 0.011, TOY.cardboardDark, { y: -0.48 + i * 0.27, rx: Math.PI / 2 }, 4, 20);
      b.torus(0.17, 0.03, PL, { y: 0.67, rx: Math.PI / 2 }, 7, 20);
      b.torus(0.17, 0.03, PL, { y: -0.6, rx: Math.PI / 2 }, 7, 20);
      b.at({ y: 0.55, s: 1.05 }, () => cork(b));
    });
    b.box(0.05, 0.18, 0.05, PDD, { x: 0.28, y: y + 0.36, z: 0.29 }, 0.015);
    b.box(0.05, 0.16, 0.05, PDD, { x: 0.0, y: y + 0.36, z: 0.29 }, 0.015);
    b.box(0.14, 0.1, 0.03, PD, { x: 0.24, y: y + 0.6, z: 0.09 }, 0.012);
    arm(b, 1, y, [0.06, y + 0.14, 0.36], [0.04, y + 0.32, 0.28]);
    arm(b, -1, y, [0.26, y + 0.2, -0.14], [0.3, y + 0.34, 0.2]);
  });
  // Spare corks on the back.
  b.box(0.16, 0.34, 0.36, PD, { x: -0.23, y: y + 0.18 }, 0.04);
  for (let i = 0; i < 3; i++) b.at({ x: -0.23, y: y + 0.32, z: -0.11 + i * 0.11, rz: 0.12 * (i - 1) }, () => cork(b, 0.9));
  return b.build();
}

/** Mortar soldier: kneels beside a battery-cover tube on a bottle-cap plate. */
function thumper(): Model {
  const b = new ModelBuilder();
  base(b);
  b.at({ x: -0.2 }, () => {
    legs(b, 0.12, 0.12);
    const y = 0.5;
    torso(b, y);
    head(b, 'cap', y + 0.57);
    b.rig({ mode: RIG.workArm, amp: 0.5, pivot: [0, y + 0.38, 0] }, () => {
      arm(b, 1, y, [0.2, y + 0.2, 0.3], [0.44, y + 0.42, 0.12]);
      b.ball(0.085, TOY.blue, { x: 0.47, y: y + 0.5, z: 0.1 }, 12, 9); // the marble
    });
    arm(b, -1, y, [0.22, y + 0.14, -0.28], [0.46, y + 0.12, -0.1]);
    b.box(0.2, 0.26, 0.4, PD, { x: -0.23, y: y + 0.14 }, 0.05);
    for (let i = 0; i < 3; i++) b.ball(0.085, i === 1 ? TOY.orange : TOY.blue, { x: -0.24, y: y + 0.42, z: -0.12 + i * 0.12 }, 10, 8);
  });
  b.rig({ mode: RIG.recoil, amp: 0.1, pivot: [0.45, 0.2, 0], extra: 0 }, () => {
    b.cyl(0.24, 0.21, 0.07, TOY.steel, { x: 0.36, y: 0.05 }, 18, 0.015);
    b.at({ x: 0.34, y: 0.1, rz: -0.34 }, () => {
      b.lathe([[0, 0], [0.12, 0], [0.135, 0.05], [0.115, 0.1], [0.115, 0.72], [0.14, 0.76], [0.14, 0.84], [0.09, 0.84], [0.09, 0.3], [0, 0.3]], PL, {}, 16, 35);
      b.torus(0.118, 0.018, PDD, { y: 0.3, rx: Math.PI / 2 }, 6, 16);
      b.torus(0.118, 0.018, PDD, { y: 0.56, rx: Math.PI / 2 }, 6, 16);
    });
    for (const s of [-1, 1]) b.limb([0.52, 0.62, 0], [0.74, 0.05, s * 0.2], 0.026, PD, 0.026, 6);
  });
  return b.build();
}

/** Mine sweeper: headphones, a bottle-cap detector on a bent paper clip, mines on the back. */
function sweeper(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.14, 0.0);
  const y = 0.62;
  torso(b, y);
  head(b, 'cap', y + 0.57);
  b.torus(0.19, 0.022, TOY.black, { y: y + 0.62 }, 6, 16, Math.PI);
  for (const s of [-1, 1]) b.cyl(0.075, 0.07, 0.07, TOY.orange, { y: y + 0.61, z: s * 0.17 - (s > 0 ? 0 : 0.07), rx: Math.PI / 2 }, 12);
  for (let i = 0; i < 3; i++) b.at({ x: -0.25, y: y + 0.03 + i * 0.13, rz: 0.06 }, () => cap(b, 0.17));
  b.box(0.05, 0.42, 0.3, PD, { x: -0.13, y: y + 0.2 }, 0.02);
  b.rig({ mode: RIG.workArm, amp: 0.35, pivot: [0, y + 0.38, 0] }, () => {
    arm(b, 1, y, [0.12, y + 0.12, 0.3], [0.34, y + 0.14, 0.14]);
    arm(b, -1, y, [0.2, y + 0.14, -0.26], [0.5, y + 0.02, 0.0]);
    b.tube([[0.02, y + 0.28, 0.2], [0.3, y + 0.14, 0.12], [0.86, 0.24, 0.0], [0.98, 0.16, 0.0]], 0.024, TOY.steel, 14, 6);
    b.lathe([[0, 0], [0.24, 0], [0.26, 0.03], [0.24, 0.07], [0.1, 0.08], [0, 0.08]], TOY.orange, { x: 1.02, y: 0.09 }, 20, 40);
    b.torus(0.17, 0.018, TOY.white, { x: 1.02, y: 0.17, rx: Math.PI / 2 }, 5, 18);
    b.box(0.12, 0.1, 0.12, TOY.black, { x: 0.3, y: y + 0.2, z: 0.12 }, 0.02);
    b.ball(0.026, { color: '#ff4030', glow: 0.9 }, { x: 0.3, y: y + 0.27, z: 0.12 }, 8, 6);
  });
  return b.build();
}

function cap(b: ModelBuilder, r: number): void {
  b.lathe([[0, 0], [r, 0], [r * 1.02, r * 0.18], [r * 0.86, r * 0.42], [0, r * 0.46]], PL, {}, 18, 40);
}

/** Heroes stand on a brass-rimmed base, a head taller than the ranks. */
function heroBase(b: ModelBuilder): void {
  base(b);
  b.torus(0.42, 0.035, TOY.brass, { y: 0.05, rx: Math.PI / 2, sx: 1.12, sy: 0.88 }, 7, 26);
}

const HERO = 1.24;

function cape(b: ModelBuilder, y: number, s = 1): void {
  b.rig({ mode: RIG.flag, pivot: [-0.16, y + 0.4, 0], phase: 5, amp: 0.1 }, () => {
    for (let i = 0; i < 4; i++) b.box(0.035, 0.2, (0.36 + i * 0.05) * s, TOY.red, { x: -0.19 - i * 0.045, y: y + 0.32 - i * 0.17, rz: -0.24 }, 0.012);
  });
}

/** Leads from the front: peaked cap, one arm waving everybody on, a red cape. */
function sprue(): Model {
  const b = new ModelBuilder();
  b.at({ s: HERO }, () => {
    heroBase(b);
    legs(b, 0.21, 0.02);
    const y = 0.62;
    cape(b, y);
    b.rig({ mode: RIG.recoil, amp: 0.07, pivot: [0, 0.6, 0], extra: 0.12 }, () => {
      torso(b, y);
      head(b, undefined, y + 0.58);
      // Officer's cap with a brass badge.
      b.lathe([[0.15, 0], [0.155, 0.06], [0.235, 0.12], [0.235, 0.16], [0, 0.19]], PL, { x: -0.01, y: y + 0.66 }, 18, 40);
      b.box(0.16, 0.025, 0.26, PDD, { x: 0.17, y: y + 0.67, rz: -0.18 }, 0.01);
      b.cyl(0.045, 0.045, 0.02, TOY.brass, { x: 0.165, y: y + 0.76, rz: -Math.PI / 2 }, 10);
      for (const s of [-1, 1]) b.box(0.18, 0.035, 0.12, TOY.brass, { y: y + 0.49, z: s * 0.2 }, 0.012);
      // Chevrons.
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(0.02, 0.025, 0.09, TOY.brass, { x: 0.16, y: y + 0.24 + i * 0.05, z: s * 0.04, rx: s * 0.6 }, 0.004);
      arm(b, 1, y, [0.13, y + 0.16, 0.3], [0.25, y + 0.36, 0.13]);
      rifle(b, 0.28, y + 0.42, 0.11);
      b.box(0.1, 0.22, 0.07, PDD, { x: 0.36, y: y + 0.26, z: 0.11, rz: 0.2 }, 0.02);
      arm(b, -1, y, [0.14, y + 0.66, -0.36], [0.24, y + 0.98, -0.3]);
      b.box(0.07, 0.12, 0.05, P, { x: 0.26, y: y + 1.06, z: -0.3 }, 0.02);
    });
  });
  return b.build();
}

/** Runner and sharpshooter: a band around the head, long straw rifle, one foot off the ground. */
function dash(): Model {
  const b = new ModelBuilder();
  b.at({ s: HERO }, () => {
    heroBase(b);
    legs(b, 0.3, 0.05);
    const y = 0.58;
    b.at({ rz: -0.12 }, () => {
      b.rig({ mode: RIG.recoil, amp: 0.1, pivot: [0, 0.6, 0], extra: 0.12 }, () => {
        torso(b, y);
        head(b, undefined, y + 0.58);
        b.lathe([[0.14, 0], [0.15, 0.04], [0.11, 0.1], [0, 0.12]], PD, { x: 0, y: y + 0.66 }, 14, 70); // short hair
        b.lathe([[0.143, 0], [0.155, 0.015], [0.155, 0.05], [0.143, 0.065]], TOY.red, { x: 0.01, y: y + 0.6 }, 16);
        b.rig({ mode: RIG.flag, pivot: [-0.13, y + 0.64, 0], phase: 9, amp: 0.2 }, () => {
          for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.13, 0.025, 0.055, TOY.red, { x: -0.19 - i * 0.12, y: y + 0.63 - i * 0.02 * s, z: s * 0.035, rx: 0.2 }, 0.008);
        });
        // Binoculars on the chest.
        for (const s of [-1, 1]) b.cyl(0.045, 0.055, 0.12, TOY.black, { x: 0.15, y: y + 0.28, z: s * 0.055, rz: -Math.PI / 2 }, 10);
        arm(b, 1, y, [0.13, y + 0.16, 0.3], [0.26, y + 0.34, 0.14]);
        arm(b, -1, y, [0.28, y + 0.2, -0.24], [0.56, y + 0.35, 0.06]);
        b.box(0.36, 0.12, 0.07, TOY.wood, { x: 0.12, y: y + 0.38, z: 0.11, rz: 0.06 }, 0.03);
        for (let i = 0; i < 5; i++) b.cyl(0.038, 0.038, 0.17, i % 2 ? TOY.white : STRAW, { x: 0.3 + i * 0.165, y: y + 0.42, z: 0.11, rz: -Math.PI / 2 }, 10, 0.002);
        b.cyl(0.045, 0.06, 0.24, TOY.black, { x: 0.12, y: y + 0.52, z: 0.11, rz: -Math.PI / 2 }, 12);
      });
      b.box(0.14, 0.26, 0.24, PD, { x: -0.2, y: y + 0.28 }, 0.05);
      b.cyl(0.02, 0.012, 0.44, TOY.black, { x: -0.2, y: y + 0.4, z: 0.1 }, 6);
    });
  });
  return b.build();
}

/** Demolition: thick coat, big tube, a bundle of corks tied together on the back. */
function mold(): Model {
  const b = new ModelBuilder();
  b.at({ s: HERO }, () => {
    heroBase(b);
    legs(b, 0.23, 0.05);
    const y = 0.58;
    b.at({ sx: 1.18, sz: 1.2 }, () => torso(b, y));
    b.box(0.4, 0.14, 0.52, PD, { y: y + 0.42 }, 0.06);
    head(b, 'hardhat', y + 0.6);
    b.box(0.07, 0.06, 0.2, PDD, { x: 0.13, y: y + 0.52 }, 0.02); // a moustache to be proud of
    b.box(0.04, 0.08, 0.24, TOY.orange, { x: 0.15, y: y + 0.7, rz: 0.2 }, 0.02); // goggles pushed up
    b.rig({ mode: RIG.recoil, amp: 0.16, pivot: [0, y + 0.4, 0.2], extra: 0.12 }, () => {
      b.at({ x: 0.16, y: y + 0.24, z: 0.34, rz: -Math.PI / 2 }, () => {
        b.lathe([[0.15, -0.5], [0.19, -0.5], [0.19, 0.62], [0.23, 0.66], [0.23, 0.76], [0.15, 0.76], [0.15, -0.5]], PL, {}, 18, 30);
        for (let i = 0; i < 3; i++) b.torus(0.192, 0.018, TOY.brass, { y: -0.3 + i * 0.36, rx: Math.PI / 2 }, 5, 20);
        b.at({ y: 0.6, s: 1.3 }, () => cork(b));
      });
      arm(b, 1, y, [0.0, y + 0.1, 0.42], [0.1, y + 0.02, 0.36]);
      arm(b, -1, y, [0.3, y + 0.14, -0.2], [0.5, y + 0.14, 0.18]);
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.at({ x: -0.34 + Math.cos(a) * 0.09, y: y + 0.12, z: Math.sin(a) * 0.12, sy: 1.6 }, () => cork(b, 1.05));
    }
    b.lathe([[0.2, 0], [0.21, 0.06]], TOY.red, { x: -0.34, y: y + 0.26, sz: 1.1 }, 16);
    b.tube([[-0.34, y + 0.54, 0], [-0.38, y + 0.68, 0.05], [-0.3, y + 0.78, 0.02]] as V3[], 0.016, TOY.black, 8, 5);
    b.ball(0.035, { color: '#ffb040', glow: 1 }, { x: -0.3, y: y + 0.79, z: 0.02 }, 8, 6);
  });
  return b.build();
}

export const SOLDIER_MODELS = { marksman, gunner, rocketeer, thumper, sweeper, sprue, dash, mold } satisfies Partial<Record<UnitType, () => Model>>;

/** Snap-cap mine: a crimped bottle cap with a paper cap on top. Takes the colour of its army. */
export function mineModel(): Model {
  const b = new ModelBuilder();
  b.lathe([[0, 0], [0.4, 0], [0.42, 0.03], [0.33, 0.14], [0, 0.16]], PL, {}, 24, 40);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    b.box(0.09, 0.07, 0.07, PD, { x: Math.cos(a) * 0.4, y: 0.05, z: Math.sin(a) * 0.4, ry: -a }, 0.015);
  }
  b.cyl(0.17, 0.16, 0.035, TOY.red, { y: 0.15 }, 16, 0.01);
  b.cyl(0.06, 0.06, 0.05, TOY.black, { y: 0.17 }, 10, 0.012);
  return b.build();
}

/** Champagne cork in flight, nose along +x. */
export function corkModel(): Model {
  const b = new ModelBuilder();
  b.at({ x: -0.14, rz: -Math.PI / 2, s: 1.15 }, () => cork(b));
  return b.build();
}
