import { ModelBuilder, RIG, type Model, type Style } from './geo';
import { TOY } from './palette';

/** Footprint the model is built for. It is round. */
export const VACUUM = { length: 8, width: 8, height: 2.6 };

const SHELL: Style = { color: '#e9e5da', rough: 0.22 };
const LID: Style = { color: '#3b4045', rough: 0.18 };
const SKIRT: Style = { color: '#24272a', rough: 0.55 };
const EYE: Style = { color: '#ff5a3a', rough: 0.2, glow: 1 };

/** A robot vacuum as a soldier sees it. Faces +x; `spin` turns the brushes, `lamp` lights the eye. */
export function vacuum(): Model {
  const b = new ModelBuilder();
  const R = VACUUM.width / 2;
  b.cyl(R - 0.35, R - 0.15, 0.7, SKIRT, { y: 0.35 }, 48, 0.12);
  b.cyl(R, R, 1.05, SHELL, { y: 0.95 }, 56, 0.22);
  b.cyl(R - 0.45, R - 0.2, 0.34, LID, { y: 1.95 }, 56, 0.14);
  b.cyl(R - 1.0, R - 1.0, 0.05, { color: '#51585e', rough: 0.3 }, { y: 2.28 }, 48);
  // Bumper: a second skin around the front half, on springs.
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.165;
    b.box(0.26, 0.82, R * 0.18, LID, { x: Math.cos(a) * (R + 0.06), y: 1.42, z: Math.sin(a) * (R + 0.06), ry: -a }, 0.08);
  }
  // Scratches from every chair leg in the house.
  for (const [a, y, l] of [[0.4, 1.7, 0.7], [-0.7, 1.3, 0.5], [1.1, 1.5, 0.6]] as const)
    b.box(0.04, 0.05, l, { color: '#b9b2a2', rough: 0.8 }, { x: Math.cos(a) * (R + 0.2), y, z: Math.sin(a) * (R + 0.2), ry: -a }, 0.01);
  // The turret that looks for walls, with the eye in it.
  b.cyl(1.0, 1.08, 0.52, SHELL, { x: -0.9, y: 2.26 }, 32, 0.12);
  b.cyl(0.86, 0.86, 0.12, LID, { x: -0.9, y: 2.76 }, 32, 0.04);
  for (let i = -3; i <= 3; i++) b.box(0.08, 0.2, 0.22, EYE, { x: -0.9 + Math.cos(i * 0.24) * 1.06, y: 2.52, z: Math.sin(i * 0.24) * 1.06, ry: -i * 0.24 }, 0.03);
  // One big button: this is what a whole squad has to jump on.
  b.cyl(0.74, 0.74, 0.12, SHELL, { x: 1.8, y: 2.28 }, 30, 0.05);
  b.cyl(0.5, 0.52, 0.16, TOY.orange, { x: 1.8, y: 2.36 }, 26, 0.05);
  for (let i = 0; i < 10; i++) b.box(0.08, 0.04, 0.16, EYE, { x: 1.8 + Math.cos(i * 0.628) * 0.63, y: 2.42, z: Math.sin(i * 0.628) * 0.63, ry: -i * 0.628 }, 0.01);
  // Dust lid with a grip at the back.
  b.box(1.0, 0.1, 2.6, { color: '#2c3034', rough: 0.4 }, { x: -2.6, y: 2.3 }, 0.04);
  b.box(0.3, 0.12, 0.9, SHELL, { x: -2.6, y: 2.38 }, 0.05);
  // Side brushes in front of the bumper.
  for (const s of [-1, 1]) {
    const x = R * 0.72, z = s * R * 0.68;
    b.cyl(0.34, 0.38, 0.3, TOY.black, { x, y: 0.22, z }, 16, 0.05);
    b.rig({ mode: RIG.spin, pivot: [x, 0.2, z], amp: s * 5, extra: 1 }, () => {
      for (let k = 0; k < 3; k++)
        for (let j = -2; j <= 2; j++) {
          const a = k * 2.094 + j * 0.09;
          b.limb([x + Math.cos(a) * 0.3, 0.26, z + Math.sin(a) * 0.3], [x + Math.cos(a + 0.2) * 1.7, 0.07, z + Math.sin(a + 0.2) * 1.7], 0.035, { color: j % 2 ? '#d9d2bf' : '#8f9698', rough: 0.7 }, 0.02, 5);
        }
    });
  }
  return b.build();
}
