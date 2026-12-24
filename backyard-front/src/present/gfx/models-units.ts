import type { UnitType } from '../../shared/types';
import { ModelBuilder, RIG, rawBox, rawLathe, rawSphere, type Model, type Style, type V3 } from './geo';
import { TOY, plastic } from './palette';

/**
 * Infantry are stiff injection-moulded figures: one plastic colour, chunky
 * limbs, an oval base. Each type is told apart by silhouette alone.
 */

const P = plastic(1);
const PD = plastic(0.62);
const PL = plastic(1.0, 0.28);
const PDD = plastic(0.36, 0.5);

interface Figure {
  /** Torso lean in radians. */
  lean?: number;
  stance?: number;
  helmet?: 'helmet' | 'hardhat' | 'hood' | 'cap' | 'medic';
  base?: boolean;
  crouch?: number;
  legs?: boolean;
}

function base(b: ModelBuilder): void {
  b.cyl(0.42, 0.39, 0.075, PD, { sx: 1.12, sz: 0.88 }, 20, 0.025);
}

function legs(b: ModelBuilder, stance: number, crouch: number): void {
  const hip = 0.62 - crouch;
  for (const side of [-1, 1]) {
    const fx = side * stance;
    const z = side * 0.115;
    b.rig({ mode: RIG.leg, pivot: [0, hip, z], phase: side > 0 ? 0 : Math.PI, amp: 0.62 }, () => {
      const knee: V3 = [fx * 0.55 + crouch * 0.55, 0.36 - crouch * 0.2, z * 1.15];
      const foot: V3 = [fx, 0.15, z * 1.3];
      b.limb([0, hip, z], knee, 0.098, P, 0.082);
      b.limb(knee, foot, 0.078, P, 0.07);
      b.box(0.235, 0.115, 0.145, PD, { x: fx + 0.045, y: 0.115, z: z * 1.3 }, 0.035);
      b.box(0.14, 0.05, 0.16, P, { x: fx - 0.005, y: 0.2, z: z * 1.3 }, 0.02);
    });
  }
}

function head(b: ModelBuilder, kind: Figure['helmet'], y: number): void {
  b.ball(0.135, P, { x: 0.015, y: y + 0.02 }, 12, 9);
  b.box(0.07, 0.05, 0.06, P, { x: 0.135, y: y + 0.0 }, 0.02); // nose and jaw read as a face from above
  b.box(0.1, 0.05, 0.14, P, { x: 0.075, y: y - 0.075 }, 0.02);
  if (kind === 'helmet' || kind === 'medic') {
    b.lathe([[0.225, 0], [0.232, 0.02], [0.2, 0.06], [0.185, 0.12], [0.13, 0.19], [0, 0.215]], PL, { x: -0.005, y: y + 0.045, sx: 1.08 }, 16, 60);
    b.lathe([[0, 0], [0.225, 0]], PDD, { x: -0.005, y: y + 0.046, sx: 1.08 }, 16);
    b.box(0.03, 0.03, 0.33, PD, { x: 0.07, y: y + 0.14, rz: -0.2 }, 0.01);
  } else if (kind === 'hardhat') {
    b.lathe([[0.27, 0], [0.275, 0.025], [0.2, 0.05], [0.19, 0.12], [0.13, 0.19], [0, 0.215]], PL, { x: 0.01, y: y + 0.05, sx: 1.12 }, 18, 50);
    b.box(0.4, 0.045, 0.07, PL, { x: 0, y: y + 0.245 }, 0.02);
    b.box(0.14, 0.03, 0.3, PL, { x: 0.23, y: y + 0.07 }, 0.012);
    b.lathe([[0, 0], [0.265, 0]], PDD, { x: 0.01, y: y + 0.052, sx: 1.12 }, 18);
  } else if (kind === 'hood') {
    b.lathe([[0.17, -0.12], [0.2, -0.02], [0.195, 0.1], [0.13, 0.19], [0, 0.22]], PD, { x: -0.02, y: y + 0.0 }, 14, 80);
    b.box(0.05, 0.1, 0.19, PL, { x: 0.165, y: y + 0.045 }, 0.02); // visor
    b.cyl(0.055, 0.05, 0.1, PL, { x: 0.15, y: y - 0.075, rz: -Math.PI / 2 }, 10);
  } else if (kind === 'cap') {
    b.lathe([[0.165, 0], [0.17, 0.05], [0.13, 0.13], [0, 0.155]], PL, { x: -0.01, y: y + 0.05 }, 14, 80);
    b.box(0.15, 0.025, 0.2, PL, { x: -0.2, y: y + 0.06, rz: 0.15 }, 0.01); // brim worn backwards
    b.box(0.04, 0.07, 0.22, PDD, { x: 0.125, y: y + 0.045 }, 0.02); // goggles
  }
  if (kind === 'medic') {
    b.box(0.03, 0.115, 0.04, TOY.white, { x: 0.205, y: y + 0.135, rz: 0.45 }, 0.005);
    b.box(0.03, 0.04, 0.115, TOY.white, { x: 0.205, y: y + 0.135, rz: 0.45 }, 0.005);
  }
}

function torso(b: ModelBuilder, y: number): void {
  b.box(0.25, 0.17, 0.32, PD, { y: y + 0.02 }, 0.05);
  b.add(rawBox(0.29, 0.4, 0.4, 0.09), P, { y: y + 0.26 });
  b.box(0.31, 0.055, 0.37, PDD, { y: y + 0.09 }, 0.02); // belt
  b.box(0.09, 0.1, 0.1, P, { x: 0.15, y: y + 0.1, z: 0.1 }, 0.025);
  b.box(0.09, 0.1, 0.1, P, { x: 0.15, y: y + 0.1, z: -0.1 }, 0.025);
  b.cyl(0.075, 0.07, 0.1, P, { y: y + 0.43 }, 10);
}

function arm(b: ModelBuilder, side: number, y: number, elbow: V3, hand: V3): void {
  const sh: V3 = [0, y + 0.39, side * 0.215];
  b.ball(0.095, P, { x: sh[0], y: sh[1], z: sh[2] }, 10, 7);
  b.limb(sh, elbow, 0.08, P, 0.07);
  b.limb(elbow, hand, 0.068, P, 0.062);
  b.ball(0.072, P, { x: hand[0], y: hand[1], z: hand[2] }, 8, 6);
}

function rifle(b: ModelBuilder, x: number, y: number, z: number, long = 1): void {
  b.box(0.5 * long, 0.085, 0.07, PD, { x: x + 0.12, y, z }, 0.02);
  b.box(0.26, 0.13, 0.065, PD, { x: x - 0.2, y: y - 0.035, z, rz: 0.12 }, 0.025);
  b.cyl(0.032, 0.028, 0.42 * long, PD, { x: x + 0.34 * long, y: y + 0.012, z, rz: -Math.PI / 2 }, 8);
  b.box(0.06, 0.16, 0.05, PDD, { x: x + 0.12, y: y - 0.1, z, rz: 0.15 }, 0.015);
  b.box(0.12, 0.04, 0.04, PDD, { x: x + 0.05, y: y + 0.065, z }, 0.012);
  b.cyl(0.042, 0.042, 0.07, PDD, { x: x + 0.72 * long, y: y + 0.012, z, rz: -Math.PI / 2 }, 8);
}

function trooper(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.17, 0.02);
  const y = 0.62;
  b.rig({ mode: RIG.recoil, amp: 0.1, pivot: [0, 0.6, 0], extra: 0.12 }, () => {
    torso(b, y);
    b.box(0.17, 0.3, 0.3, PD, { x: -0.22, y: y + 0.27 }, 0.05); // field pack
    b.cyl(0.07, 0.07, 0.36, PL, { x: -0.22, y: y + 0.46, z: -0.18, rx: Math.PI / 2 }, 10);
    head(b, 'helmet', y + 0.58);
    arm(b, 1, y, [0.13, y + 0.16, 0.3], [0.25, y + 0.36, 0.13]);
    arm(b, -1, y, [0.26, y + 0.2, -0.24], [0.52, y + 0.37, 0.06]);
    rifle(b, 0.28, y + 0.42, 0.11);
  });
  return b.build();
}

function chunks(b: ModelBuilder, x: number, y: number, s: number): void {
  b.rig({ mode: RIG.cargo, extra: 1, pivot: [x, y, 0] }, () => {
    b.box(0.24 * s, 0.2 * s, 0.22 * s, TOY.red, { x: x + 0.02, y: y + 0.1, z: 0.09, rx: 0.4, ry: 0.5 }, 0.03);
    b.box(0.3 * s, 0.13 * s, 0.17 * s, TOY.yellow, { x: x - 0.03, y: y + 0.15, z: -0.1, rz: 0.5, ry: -0.4 }, 0.025);
    b.box(0.17 * s, 0.22 * s, 0.16 * s, TOY.blue, { x: x + 0.05, y: y + 0.25, z: 0.0, rx: -0.5, rz: 0.4 }, 0.03);
    b.cyl(0.09 * s, 0.09 * s, 0.09 * s, TOY.black, { x: x - 0.08, y: y + 0.24, z: 0.12, rx: 1.1 }, 10);
  });
  b.rig({ mode: RIG.cargo, extra: 2, pivot: [x, y, 0] }, () => {
    b.cyl(0.11 * s, 0.11 * s, 0.42 * s, TOY.copper, { x: x, y: y + 0.17, z: -0.21, rx: Math.PI / 2 }, 12);
    b.cyl(0.114 * s, 0.114 * s, 0.26 * s, TOY.black, { x: x, y: y + 0.17, z: -0.05 - 0.17, rx: Math.PI / 2 }, 12);
    b.cyl(0.045 * s, 0.045 * s, 0.05 * s, TOY.steel, { x: x, y: y + 0.17, z: 0.2, rx: Math.PI / 2 }, 8);
  });
}

function worker(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.12, 0.0);
  const y = 0.62;
  torso(b, y);
  head(b, 'hardhat', y + 0.58);
  // Open hopper carried on the back; loads appear inside it.
  b.at({ x: -0.29, y: y + 0.3 }, () => {
    b.box(0.32, 0.05, 0.5, PD, { y: -0.16 }, 0.02);
    b.box(0.05, 0.34, 0.5, PD, { x: 0.14 }, 0.02);
    b.box(0.045, 0.3, 0.5, P, { x: -0.16, rz: 0.16 }, 0.02);
    b.box(0.32, 0.3, 0.045, P, { z: 0.235 }, 0.02);
    b.box(0.32, 0.3, 0.045, P, { z: -0.235 }, 0.02);
  });
  chunks(b, -0.3, y + 0.2, 1.15);
  b.rig({ mode: RIG.workArm, amp: 1.0, pivot: [0, y + 0.38, 0] }, () => {
    arm(b, 1, y, [0.16, y + 0.17, 0.27], [0.38, y + 0.22, 0.18]);
    arm(b, -1, y, [0.2, y + 0.16, -0.26], [0.46, y + 0.1, 0.0]);
    // Big coal-scoop shovel held across the body.
    b.limb([0.3, y + 0.5, 0.36], [0.58, y - 0.18, -0.14], 0.032, PD);
    b.box(0.06, 0.05, 0.2, PD, { x: 0.29, y: y + 0.54, z: 0.38, ry: 0.4 }, 0.02);
    b.at({ x: 0.66, y: y - 0.36, z: -0.22, rz: 0.35, ry: 0.35 }, () => {
      b.box(0.05, 0.4, 0.36, PL, {}, 0.02);
      b.box(0.14, 0.36, 0.04, PL, { x: 0.06, z: 0.175 }, 0.012);
      b.box(0.14, 0.36, 0.04, PL, { x: 0.06, z: -0.175 }, 0.012);
    });
  });
  return b.build();
}

function scout(): Model {
  const b = new ModelBuilder();
  // Skateboard: popsicle deck on four bottle caps.
  b.rig({ mode: RIG.none }, () => {
    b.box(1.02, 0.055, 0.34, P, { y: 0.215 }, 0.02);
    b.box(0.22, 0.05, 0.34, P, { x: 0.58, y: 0.265, rz: 0.5 }, 0.02);
    b.box(0.22, 0.05, 0.34, P, { x: -0.58, y: 0.265, rz: -0.5 }, 0.02);
  });
  for (const x of [-0.34, 0.34])
    for (const z of [-0.17, 0.17]) {
      b.rig({ mode: RIG.spin, pivot: [x, 0.115, z], amp: 1, extra: 2 }, () => {
        b.cyl(0.125, 0.11, 0.09, PDD, { x, y: 0.115, z: z + (z > 0 ? 0 : -0.09), rx: Math.PI / 2 }, 12, 0.02);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          b.box(0.03, 0.03, 0.1, PL, { x: x + Math.cos(a) * 0.115, y: 0.115 + Math.sin(a) * 0.115, z: z + (z > 0 ? 0.045 : -0.045) }, 0.008);
        }
      });
    }
  // Rider stands sideways, crouched and leaning into the ride.
  b.at({ y: 0.17 }, () => {
    for (const side of [-1, 1]) {
      const fx = side * 0.27;
      b.limb([0, 0.48, side * 0.05], [fx * 0.95, 0.33, 0.14], 0.092, P, 0.078);
      b.limb([fx * 0.95, 0.33, 0.14], [fx, 0.12, 0.0], 0.076, P, 0.068);
      b.box(0.14, 0.1, 0.24, PD, { x: fx, y: 0.1, z: 0.02 }, 0.03);
    }
    b.at({ x: 0.02, y: -0.1, rz: -0.28 }, () => {
      const y = 0.6;
      torso(b, y);
      head(b, 'cap', y + 0.56);
      // Trailing scarf.
      b.rig({ mode: RIG.flag, pivot: [-0.08, y + 0.46, 0], phase: 7, amp: 0.22 }, () => {
        for (let i = 0; i < 4; i++) b.box(0.14, 0.03, 0.12 - i * 0.012, PL, { x: -0.15 - i * 0.125, y: y + 0.47 + i * 0.012, rx: 0.3 }, 0.01);
      });
      b.rig({ mode: RIG.recoil, amp: 0.07, pivot: [0, y, 0], extra: 0.1 }, () => {
        arm(b, 1, y, [0.14, y + 0.15, 0.3], [0.36, y + 0.24, 0.17]);
        b.box(0.32, 0.09, 0.07, PD, { x: 0.47, y: y + 0.29, z: 0.16, rz: 0.24 }, 0.02);
        b.box(0.05, 0.16, 0.05, PDD, { x: 0.45, y: y + 0.18, z: 0.16, rz: 0.3 }, 0.015);
        b.cyl(0.03, 0.03, 0.18, PDD, { x: 0.6, y: y + 0.32, z: 0.16, rz: -Math.PI / 2 + 0.24 }, 8);
      });
      arm(b, -1, y, [-0.12, y + 0.22, -0.4], [-0.3, y + 0.42, -0.55]); // balance arm
    });
  });
  return b.build();
}

function medic(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.11, 0.0);
  const y = 0.62;
  torso(b, y);
  head(b, 'medic', y + 0.58);
  // Oversized glue tube worn as a backpack, nozzle up.
  b.at({ x: -0.3, y: y - 0.02 }, () => {
    b.box(0.09, 0.05, 0.46, PDD, { y: -0.02 }, 0.015); // crimped end
    b.lathe([[0.02, 0], [0.19, 0.12], [0.215, 0.3], [0.215, 0.56], [0.17, 0.63], [0.08, 0.66]], TOY.white, { sx: 0.85 }, 14, 60);
    b.lathe([[0.218, 0.26], [0.22, 0.46]], TOY.orange, { sx: 0.86 }, 14);
    b.cyl(0.085, 0.075, 0.06, TOY.orange, { y: 0.65 }, 12);
    b.cyl(0.06, 0.02, 0.24, TOY.orange, { y: 0.7 }, 10, 0.008);
  });
  arm(b, 1, y, [0.1, y + 0.14, 0.3], [0.32, y + 0.16, 0.2]);
  b.rig({ mode: RIG.workArm, amp: 0.7, pivot: [0, y + 0.38, -0.21] }, () => {
    arm(b, -1, y, [0.16, y + 0.14, -0.27], [0.4, y + 0.24, -0.16]);
    // Hand applicator with a brush tip.
    b.limb([0.38, y + 0.18, -0.16], [0.56, y + 0.36, -0.14], 0.04, PD);
    b.cyl(0.06, 0.025, 0.12, TOY.orange, { x: 0.55, y: y + 0.35, z: -0.14, rz: -0.8 }, 8);
  });
  // Satchel with a raised cross.
  b.box(0.12, 0.2, 0.24, P, { x: 0.02, y: y + 0.02, z: 0.28, rx: -0.1 }, 0.03);
  b.box(0.045, 0.12, 0.02, TOY.white, { x: 0.02, y: y + 0.03, z: 0.35 }, 0.004);
  b.box(0.12, 0.045, 0.02, TOY.white, { x: 0.02, y: y + 0.03, z: 0.35 }, 0.004);
  return b.build();
}

function lobber(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.22, 0.05);
  const y = 0.58;
  torso(b, y);
  head(b, 'helmet', y + 0.56);
  // Fat launch tube over the right shoulder.
  b.rig({ mode: RIG.recoil, amp: 0.2, pivot: [0, y + 0.3, 0.2], extra: 0.1 }, () => {
    b.at({ x: 0.08, y: y + 0.56, z: 0.27, rz: 0.62 }, () => {
      b.lathe([[0, -0.52], [0.19, -0.52], [0.205, -0.46], [0.205, -0.34], [0.165, -0.3], [0.165, 0.5], [0.215, 0.56], [0.225, 0.68], [0.16, 0.68], [0.15, 0.4], [0, 0.4]], PL, { rz: -Math.PI / 2 }, 16, 30);
      b.torus(0.17, 0.025, PDD, { x: -0.05, ry: Math.PI / 2 }, 6, 16);
      b.torus(0.17, 0.025, PDD, { x: 0.26, ry: Math.PI / 2 }, 6, 16);
      b.box(0.07, 0.2, 0.05, PDD, { x: 0.1, y: -0.24 }, 0.02);
      b.box(0.1, 0.12, 0.06, PD, { x: 0.18, y: 0.19 }, 0.02);
    });
    arm(b, 1, y, [0.22, y + 0.2, 0.36], [0.26, y + 0.44, 0.3]);
    arm(b, -1, y, [0.24, y + 0.28, -0.2], [0.42, y + 0.56, 0.12]);
  });
  // Spare caps stacked on the back.
  for (let i = 0; i < 3; i++) b.cyl(0.15, 0.13, 0.1, i % 2 ? P : PD, { x: -0.24, y: y + 0.06 + i * 0.115, z: -0.05 }, 12, 0.02);
  return b.build();
}

function sprayer(): Model {
  const b = new ModelBuilder();
  base(b);
  legs(b, 0.15, 0.02);
  const y = 0.61;
  torso(b, y);
  b.box(0.34, 0.16, 0.44, PD, { y: y + 0.4 }, 0.06); // heavy collar
  head(b, 'hood', y + 0.58);
  // Pump tank with hoops, gauge and T-handle.
  b.at({ x: -0.36, y: y - 0.08 }, () => {
    b.lathe([[0, 0], [0.19, 0], [0.24, 0.06], [0.24, 0.58], [0.19, 0.68], [0.07, 0.72], [0, 0.72]], PL, {}, 16, 35);
    b.torus(0.242, 0.022, PDD, { y: 0.16, rx: Math.PI / 2 }, 6, 18);
    b.torus(0.242, 0.022, PDD, { y: 0.48, rx: Math.PI / 2 }, 6, 18);
    b.cyl(0.03, 0.03, 0.2, PDD, { y: 0.7 }, 8);
    b.box(0.07, 0.06, 0.34, PDD, { y: 0.92 }, 0.025);
  });
  b.rig({ mode: RIG.recoil, amp: 0.05, pivot: [0, y, 0] }, () => {
    b.tube([[-0.3, y + 0.02, 0.2], [-0.05, y - 0.02, 0.38], [0.2, y + 0.08, 0.32], [0.36, y + 0.22, 0.14]], 0.035, PDD, 12, 6);
    arm(b, 1, y, [0.12, y + 0.12, 0.31], [0.32, y + 0.2, 0.14]);
    arm(b, -1, y, [0.24, y + 0.18, -0.25], [0.52, y + 0.24, 0.02]);
    b.cyl(0.04, 0.04, 0.56, PD, { x: 0.24, y: y + 0.24, z: 0.08, rz: -Math.PI / 2 }, 10);
    b.cyl(0.055, 0.15, 0.2, PL, { x: 0.78, y: y + 0.24, z: 0.08, rz: -Math.PI / 2 }, 14, 0.01);
    b.cyl(0.13, 0.13, 0.02, PDD, { x: 0.965, y: y + 0.24, z: 0.08, rz: -Math.PI / 2 }, 12);
    b.box(0.09, 0.14, 0.05, PDD, { x: 0.34, y: y + 0.13, z: 0.08 }, 0.02);
  });
  return b.build();
}

function wheel(b: ModelBuilder, x: number, y: number, z: number, r: number, w: number, tyre: Style, hub: Style): void {
  b.rig({ mode: RIG.spin, pivot: [x, y, z], amp: 1, extra: 2 }, () => {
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
  // The wind-up key on the back plate.
  b.rig({ mode: RIG.spin, pivot: [-1, 0.66, 0], amp: 1, extra: 0 }, () => {
    b.cyl(0.05, 0.05, 0.24, TOY.brass, { x: -0.95, y: 0.66, rz: Math.PI / 2 }, 10);
    for (const s of [-1, 1]) b.torus(0.16, 0.05, TOY.brass, { x: -1.22, y: 0.66, z: s * 0.19, ry: Math.PI / 2 }, 7, 14);
    b.box(0.08, 0.1, 0.16, TOY.brass, { x: -1.21, y: 0.66 }, 0.02);
  });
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

// ---------------------------------------------------------------------------
// Ants
// ---------------------------------------------------------------------------

interface AntSpec {
  /** Overall scale; 1 gives a body about 1.5 tiles long. */
  scale: number;
  body: Style;
  dark: Style;
  abdomenStyle?: Style;
  head: number;
  jaw: number;
  thorax: number;
  /** length, girth */
  abdomen: [number, number];
  legLength: number;
  legRadius: number;
  height: number;
  extras?: (b: ModelBuilder) => void;
}

function ant(s: AntSpec): Model {
  const b = new ModelBuilder();
  b.at({ s: s.scale }, () => {
    const h = s.height;
    // Thorax in two humps.
    b.add(rawSphere(1, 12, 8), s.body, { x: 0.12, y: h + 0.02, sx: 0.2 * s.thorax, sy: 0.155 * s.thorax, sz: 0.155 * s.thorax });
    b.add(rawSphere(1, 12, 8), s.body, { x: -0.1, y: h - 0.01, sx: 0.17 * s.thorax, sy: 0.125 * s.thorax, sz: 0.13 * s.thorax });
    // Petiole.
    b.add(rawSphere(1, 8, 6), s.dark, { x: -0.27, y: h + 0.01, sx: 0.07, sy: 0.09, sz: 0.06 });
    // Segmented abdomen.
    const [al, ag] = s.abdomen;
    const ax = -0.31 - al * 0.86;
    const ab = s.abdomenStyle ?? s.body;
    b.rig({ mode: RIG.pulse, pivot: [ax + al * 0.8, h, 0], amp: 0.14 }, () => {
      const pts: [number, number][] = [];
      const bands = 4;
      for (let i = 0; i <= bands * 3; i++) {
        const t = i / (bands * 3);
        const r = Math.sin(Math.pow(t, 0.82) * Math.PI) ** 0.72 * ag;
        const groove = i % 3 === 0 && i > 0 && i < bands * 3 ? 0.9 : 1;
        pts.push([Math.max(0, r * groove), (1 - t) * al * 2 - al]);
      }
      b.add(rawLathe(pts.reverse(), 14, 60), ab, { x: ax, y: h + 0.03 + ag * 0.18, rz: -Math.PI / 2 - 0.16 });
      for (let i = 1; i < 3; i++) {
        const t = i / 4 + 0.04;
        const r = Math.sin(Math.pow(t, 0.82) * Math.PI) ** 0.72 * ag;
        b.torus(r * 0.985, 0.018, s.dark, { x: ax + al - t * al * 2, y: h + 0.03 + ag * 0.18 - (0.5 - t) * -0.1, ry: Math.PI / 2, rx: 0 }, 5, 16);
      }
    });
    // Head, eyes, antennae, mandibles.
    const hx = 0.36 + 0.14 * s.head;
    const hy = h + 0.045;
    b.add(rawSphere(1, 14, 9), s.body, { x: hx, y: hy, sx: 0.19 * s.head, sy: 0.15 * s.head, sz: 0.19 * s.head });
    b.add(rawSphere(1, 12, 7), s.body, { x: hx - 0.07 * s.head, y: hy + 0.01, sx: 0.15 * s.head, sy: 0.14 * s.head, sz: 0.215 * s.head });
    for (const side of [-1, 1]) {
      b.ball(0.045 * s.head, { color: '#120d0a', rough: 0.12 }, { x: hx + 0.06 * s.head, y: hy + 0.055 * s.head, z: side * 0.155 * s.head }, 8, 6);
      b.rig({ mode: RIG.antenna, pivot: [hx + 0.1 * s.head, hy + 0.08 * s.head, side * 0.07], phase: side * 1.3, amp: 0.2 }, () => {
        const e: V3 = [hx + 0.24, hy + 0.3, side * 0.2];
        b.limb([hx + 0.1 * s.head, hy + 0.08 * s.head, side * 0.07], e, 0.02, s.dark, 0.017, 6);
        b.limb(e, [hx + 0.52, hy + 0.2, side * 0.32], 0.018, s.dark, 0.025, 6);
      });
      b.rig({ mode: RIG.mandible, pivot: [hx + 0.15 * s.head, hy - 0.04, side * 0.09 * s.head], amp: -side * 0.55 }, () => {
        const j = s.jaw;
        const o: [number, number][] = [
          [0, -0.05 * j], [0.1 * j, -0.085 * j], [0.24 * j, -0.07 * j], [0.36 * j, 0.03 * j], [0.27 * j, 0.0], [0.2 * j, 0.03 * j], [0.14 * j, 0.0], [0.05 * j, 0.03 * j],
        ];
        // Curved blade in the horizontal plane, points turned inwards.
        b.extrude(o, 0.05 + 0.03 * j, s.dark, { x: hx + 0.13 * s.head, y: hy - 0.04, z: side * 0.1 * s.head, rx: side > 0 ? -Math.PI / 2 : Math.PI / 2 }, 0.012);
      });
    }
    // Six legs in a tripod gait.
    const spots: [number, number, number][] = [
      [0.2, 0.55, 0],
      [0.06, 0.02, Math.PI],
      [-0.1, -0.6, 0],
    ];
    spots.forEach(([x, dx, ph], i) => {
      for (const side of [-1, 1]) {
        const z = side * 0.1 * s.thorax;
        const L = s.legLength * (i === 1 ? 0.92 : 1);
        b.rig({ mode: RIG.antLeg, pivot: [x, h - 0.02, z], phase: ph + (side > 0 ? 0 : Math.PI), amp: 0.42, extra: 0.4 }, () => {
          const knee: V3 = [x + dx * 0.42 * L, h + 0.2 * L, z + side * 0.34 * L];
          const ankle: V3 = [x + dx * 0.85 * L, 0.05, z + side * 0.62 * L];
          const foot: V3 = [x + dx * 1.0 * L, 0.02, z + side * 0.72 * L];
          // Barely tapered: thinner tips fall below a pixel and seem detached.
          b.limb([x, h - 0.02, z], knee, s.legRadius * 1.25, s.body, s.legRadius * 1.05, 6);
          b.limb(knee, ankle, s.legRadius * 1.05, s.body, s.legRadius * 0.85, 6);
          b.limb(ankle, foot, s.legRadius * 0.85, s.dark, s.legRadius * 0.7, 5);
        });
      }
    });
    s.extras?.(b);
  });
  return b.build();
}

const antForager = (): Model =>
  ant({
    scale: 0.78, body: { color: '#9a5b2a', rough: 0.3 }, dark: { color: '#5e3216', rough: 0.35 },
    head: 0.9, jaw: 0.6, thorax: 0.9, abdomen: [0.27, 0.19], legLength: 0.95, legRadius: 0.044, height: 0.34,
    extras: (b) => {
      b.rig({ mode: RIG.cargo, extra: 3, pivot: [0.72, 0.42, 0] }, () => {
        b.add(rawSphere(0.23, 7, 5), { color: '#e9c98c', rough: 0.95 }, { x: 0.8, y: 0.5, rx: 0.4 });
        b.add(rawSphere(0.13, 6, 4), { color: '#d2a45e', rough: 0.95 }, { x: 0.72, y: 0.66, z: 0.08 });
      });
    },
  });
const antProwler = (): Model =>
  ant({
    scale: 0.92, body: { color: '#b0431c', rough: 0.24 }, dark: { color: '#6b2410', rough: 0.3 },
    head: 0.78, jaw: 0.7, thorax: 0.74, abdomen: [0.31, 0.135], legLength: 1.22, legRadius: 0.041, height: 0.44,
  });
const antBiter = (): Model =>
  ant({
    scale: 1.04, body: { color: '#7c2113', rough: 0.24 }, dark: { color: '#33100b', rough: 0.3 },
    head: 1.42, jaw: 1.35, thorax: 1.05, abdomen: [0.31, 0.21], legLength: 1.02, legRadius: 0.05, height: 0.38,
  });
const antSpitter = (): Model =>
  ant({
    scale: 1.0, body: { color: '#5a2a1c', rough: 0.26 }, dark: { color: '#2a130d', rough: 0.32 },
    abdomenStyle: { color: '#e09a1c', rough: 0.16, glow: 0.05 },
    head: 0.95, jaw: 0.55, thorax: 0.95, abdomen: [0.42, 0.35], legLength: 1.02, legRadius: 0.046, height: 0.42,
    extras: (b) => {
      // Acid nozzle at the front of the head.
      b.cyl(0.05, 0.03, 0.16, { color: '#e09a1c', rough: 0.2 }, { x: 0.62, y: 0.48, rz: -Math.PI / 2 }, 8);
    },
  });
const antCrusher = (): Model =>
  ant({
    scale: 1.72, body: { color: '#2b1613', rough: 0.22 }, dark: { color: '#140b0a', rough: 0.3 },
    head: 1.7, jaw: 1.5, thorax: 1.35, abdomen: [0.34, 0.27], legLength: 1.0, legRadius: 0.058, height: 0.42,
    extras: (b) => {
      const horn: Style = { color: '#8c3b1f', rough: 0.35 };
      for (const side of [-1, 1]) {
        b.limb([0.14, 0.6, side * 0.12], [0.02, 0.8, side * 0.2], 0.05, horn, 0.012, 6);
        b.limb([-0.1, 0.55, side * 0.11], [-0.24, 0.72, side * 0.18], 0.04, horn, 0.01, 6);
      }
      // Three keeled plates running back over the head.
      for (let i = 0; i < 3; i++) b.box(0.13, 0.07, 0.2 - i * 0.03, horn, { x: 0.4 + i * 0.13, y: 0.735 - i * 0.035, rz: -0.12 - i * 0.16 }, 0.03);
    },
  });

export const UNIT_MODELS: Record<UnitType, () => Model> = {
  worker,
  trooper,
  scout,
  medic,
  lobber,
  sprayer,
  tank,
  truck,
  antWorker: antForager,
  antScout: antProwler,
  antSoldier: antBiter,
  antSpitter,
  antMajor: antCrusher,
};
