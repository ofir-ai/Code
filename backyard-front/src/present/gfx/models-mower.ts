import { ModelBuilder, RIG, type Model, type Style } from './geo';
import { TOY } from './palette';

/** Footprint the model is built for, along and across. */
export const MOWER = { length: 9, width: 11, height: 5.4 };

const RED: Style = { color: '#c23a28', rough: 0.24 };
const RED_DARK: Style = { color: '#8e2419', rough: 0.3 };
const TRIM: Style = { color: '#efe6cf', rough: 0.35 };

/** A lawn mower as an ant sees it. Faces +x; `spin` turns the wheels, `lamp` lights it. */
export function mower(): Model {
  const b = new ModelBuilder();
  const { length: L, width: W } = MOWER;
  const half = W / 2;
  // Deck: stacked lids with a dark skirt that almost touches the grass.
  b.box(L - 0.5, 1.0, W - 2.4, { color: '#26231f', rough: 0.6 }, { y: 0.78 }, 0.3);
  b.box(L - 0.2, 0.95, W - 2.1, RED, { y: 1.62 }, 0.42);
  b.box(L - 1.6, 0.6, W - 3.8, RED, { y: 2.3 }, 0.28);
  b.box(L - 0.7, 0.14, W - 2.7, TRIM, { y: 1.4 }, 0.06);
  // Bumper with teeth of grass still stuck to it.
  b.box(0.5, 0.7, W - 1.9, TOY.rubber, { x: L / 2 - 0.12, y: 1.05 }, 0.2);
  for (let i = 0; i < 15; i++) b.limb([L / 2 + 0.1, 1.25, -W * 0.38 + i * 0.6], [L / 2 + 0.36, 0.9 - (i % 3) * 0.16, -W * 0.38 + i * 0.6 + (i % 2 ? 0.2 : -0.16)], 0.06, { color: i % 2 ? '#7fae3e' : '#5d8f36', rough: 0.7 }, 0.03, 5);
  // Engine block with cooling fins, a pull-cord drum and the tank.
  b.at({ x: -0.3 }, () => {
    b.box(3.4, 1.6, 3.5, { color: '#3a3d3b', rough: 0.5, metal: 0.3 }, { y: 3.2 }, 0.2);
    for (let i = 0; i < 6; i++) b.box(3.7, 0.12, 3.8, { color: '#8d918c', rough: 0.4, metal: 0.6 }, { y: 2.72 + i * 0.24 }, 0.04);
    b.cyl(1.55, 1.5, 0.62, TOY.black, { y: 4.1 }, 26, 0.1);
    b.cyl(1.18, 1.1, 0.24, RED_DARK, { y: 4.72 }, 26, 0.06);
    for (let i = 0; i < 9; i++) b.box(0.78, 0.05, 0.12, TOY.black, { x: Math.cos(i * 0.7) * 0.62, y: 4.97, z: Math.sin(i * 0.7) * 0.62, ry: -i * 0.7 }, 0.01);
    b.cyl(0.3, 0.28, 0.16, TRIM, { y: 4.95 }, 14);
  });
  b.box(1.7, 1.15, 2.3, TRIM, { x: -2.6, y: 3.1, z: 1.5 }, 0.3);
  b.cyl(0.34, 0.34, 0.26, TOY.black, { x: -2.6, y: 3.66, z: 1.5 }, 14);
  // Exhaust.
  b.cyl(0.42, 0.42, 1.1, TOY.steel, { x: 1.55, y: 2.6, z: -2.0 }, 14, 0.06);
  b.limb([1.55, 3.6, -2.0], [2.2, 4.0, -2.2], 0.17, TOY.steel, 0.17, 10);
  // Discharge chute on the right.
  b.box(2.6, 0.9, 1.5, { color: '#2c2a27', rough: 0.5 }, { x: -0.8, y: 1.05, z: half - 0.55, rx: 0.22 }, 0.18);
  // Headlights.
  for (const s of [-1, 1]) {
    b.at({ x: L / 2 - 0.34, y: 2.15, z: s * 2.5 }, () => {
      b.cyl(0.62, 0.56, 0.44, TOY.black, { rz: -Math.PI / 2, x: -0.14 }, 18, 0.05);
      b.cyl(0.5, 0.5, 0.1, { color: '#fff1c4', rough: 0.15, glow: 0.95 }, { rz: -Math.PI / 2, x: 0.26 }, 18);
    });
  }
  // Wheels.
  for (const [x, r] of [[L / 2 - 1.35, 1.25], [-L / 2 + 1.45, 1.5]] as const)
    for (const s of [-1, 1]) {
      const z = s * (half - 0.62);
      b.rig({ mode: RIG.spin, pivot: [x, r, z], amp: 1 / r, extra: 2 }, () => {
        b.at({ x, y: r, z, rx: Math.PI / 2 }, () => {
          b.cyl(r, r, 1.0, TOY.rubber, { y: -0.5 }, 28, 0.14);
          b.cyl(r * 0.66, r * 0.66, 1.08, TRIM, { y: -0.54 }, 22, 0.06);
          b.cyl(r * 0.22, r * 0.22, 1.2, RED, { y: -0.6 }, 12, 0.04);
          for (let i = 0; i < 5; i++) b.box(r * 0.5, 1.12, 0.14, RED_DARK, { x: Math.cos(i * 1.2566) * r * 0.38, z: Math.sin(i * 1.2566) * r * 0.38, ry: -i * 1.2566 }, 0.03);
          for (let i = 0; i < 18; i++) b.box(0.18, 1.02, 0.2, { color: '#1d1c1a', rough: 0.85 }, { x: Math.cos(i * 0.349) * r, z: Math.sin(i * 0.349) * r, ry: -i * 0.349 }, 0.03);
        });
      });
    }
  // Handle bars go up and away; nobody down here ever sees who holds them.
  for (const s of [-1, 1]) {
    b.tube([[-L / 2 + 1.1, 1.9, s * 2.9], [-L / 2 - 0.4, 3.6, s * 2.9], [-L / 2 - 3.4, 8.2, s * 2.75], [-L / 2 - 4.7, 9.7, s * 2.6]], 0.17, TOY.steel, 22, 8);
    b.box(0.5, 0.5, 0.5, TOY.black, { x: -L / 2 - 0.5, y: 3.7, z: s * 2.9 }, 0.1);
  }
  b.limb([-L / 2 - 4.7, 9.7, -2.6], [-L / 2 - 4.7, 9.7, 2.6], 0.24, TOY.rubber, 0.24, 10);
  b.limb([-L / 2 - 1.9, 5.9, -2.8], [-L / 2 - 1.9, 5.9, 2.8], 0.12, TOY.steel, 0.12, 8);
  return b.build();
}
