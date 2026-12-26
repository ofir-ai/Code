import { ModelBuilder, RIG, rawBox, type V3 } from './geo';
import { TOY, plastic } from './palette';

/**
 * Infantry are stiff injection-moulded figures: one plastic colour, chunky
 * limbs, an oval base. Each type is told apart by silhouette alone.
 */

export const P = plastic(1);
export const PD = plastic(0.62);
export const PL = plastic(1.0, 0.28);
export const PDD = plastic(0.36, 0.5);

export interface Figure {
  /** Torso lean in radians. */
  lean?: number;
  stance?: number;
  helmet?: 'helmet' | 'hardhat' | 'hood' | 'cap' | 'medic';
  base?: boolean;
  crouch?: number;
  legs?: boolean;
}

export function base(b: ModelBuilder): void {
  b.cyl(0.42, 0.39, 0.075, PD, { sx: 1.12, sz: 0.88 }, 20, 0.025);
}

export function legs(b: ModelBuilder, stance: number, crouch: number): void {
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

export function head(b: ModelBuilder, kind: Figure['helmet'], y: number): void {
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

export function torso(b: ModelBuilder, y: number): void {
  b.box(0.25, 0.17, 0.32, PD, { y: y + 0.02 }, 0.05);
  b.add(rawBox(0.29, 0.4, 0.4, 0.09), P, { y: y + 0.26 });
  b.box(0.31, 0.055, 0.37, PDD, { y: y + 0.09 }, 0.02); // belt
  b.box(0.09, 0.1, 0.1, P, { x: 0.15, y: y + 0.1, z: 0.1 }, 0.025);
  b.box(0.09, 0.1, 0.1, P, { x: 0.15, y: y + 0.1, z: -0.1 }, 0.025);
  b.cyl(0.075, 0.07, 0.1, P, { y: y + 0.43 }, 10);
}

export function arm(b: ModelBuilder, side: number, y: number, elbow: V3, hand: V3): void {
  const sh: V3 = [0, y + 0.39, side * 0.215];
  b.ball(0.095, P, { x: sh[0], y: sh[1], z: sh[2] }, 10, 7);
  b.limb(sh, elbow, 0.08, P, 0.07);
  b.limb(elbow, hand, 0.068, P, 0.062);
  b.ball(0.072, P, { x: hand[0], y: hand[1], z: hand[2] }, 8, 6);
}

export function rifle(b: ModelBuilder, x: number, y: number, z: number, long = 1): void {
  b.box(0.5 * long, 0.085, 0.07, PD, { x: x + 0.12, y, z }, 0.02);
  b.box(0.26, 0.13, 0.065, PD, { x: x - 0.2, y: y - 0.035, z, rz: 0.12 }, 0.025);
  b.cyl(0.032, 0.028, 0.42 * long, PD, { x: x + 0.34 * long, y: y + 0.012, z, rz: -Math.PI / 2 }, 8);
  b.box(0.06, 0.16, 0.05, PDD, { x: x + 0.12, y: y - 0.1, z, rz: 0.15 }, 0.015);
  b.box(0.12, 0.04, 0.04, PDD, { x: x + 0.05, y: y + 0.065, z }, 0.012);
  b.cyl(0.042, 0.042, 0.07, PDD, { x: x + 0.72 * long, y: y + 0.012, z, rz: -Math.PI / 2 }, 8);
}
