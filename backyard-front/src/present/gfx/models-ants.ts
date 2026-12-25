import type { AntUnitType } from '../../shared/types';
import { ModelBuilder, RIG, rawLathe, rawSphere, type Model, type Style, type V3 } from './geo';
import { toadstool } from './models-fungus';

/** Glossy moulded ants. One body plan, with a silhouette of its own for every role. */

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
  /** Hoops around the abdomen; `at` runs from 0 (front) to 1 (tip). */
  rings?: { at: number[]; style: Style; thick: number };
  /** Folded back under the body, for flyers. */
  tucked?: boolean;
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
      const rings = s.rings ?? { at: [0.29, 0.54], style: s.dark, thick: 0.018 };
      b.at({ x: ax, y: h + 0.03 + ag * 0.18, rz: -0.16 }, () => {
        for (const t of rings.at) {
          const r = Math.sin(Math.pow(t, 0.82) * Math.PI) ** 0.72 * ag;
          b.torus(r * 0.985, rings.thick, rings.style, { x: al - t * al * 2, ry: Math.PI / 2 }, 5, 20);
        }
      });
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
          const t = s.tucked;
          const knee: V3 = t ? [x + dx * 0.24 * L - 0.04, h - 0.02, z + side * 0.22 * L] : [x + dx * 0.42 * L, h + 0.2 * L, z + side * 0.34 * L];
          const ankle: V3 = t ? [knee[0] - 0.2 * L, h - 0.24 * L, z + side * 0.28 * L] : [x + dx * 0.85 * L, 0.05, z + side * 0.62 * L];
          const foot: V3 = t ? [ankle[0] - 0.13 * L, h - 0.27 * L, z + side * 0.27 * L] : [x + dx * 1.0 * L, 0.02, z + side * 0.72 * L];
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

/** The other half of the Spitters: a blue sac and a nozzle that points at the sky. */
export const skySpitter = (): Model => {
  const sac: Style = { color: '#35b3c8', rough: 0.14, glow: 0.1 };
  return ant({
    scale: 1.0, body: { color: '#4d2f3a', rough: 0.26 }, dark: { color: '#241419', rough: 0.32 }, abdomenStyle: sac,
    head: 0.95, jaw: 0.55, thorax: 0.95, abdomen: [0.44, 0.37], legLength: 1.02, legRadius: 0.046, height: 0.42,
    extras: (b) => {
      b.cyl(0.055, 0.035, 0.2, sac, { x: 0.6, y: 0.5, rz: -0.75 }, 8);
      // Three quills on the sac make the silhouette differ, not only the colour.
      for (let i = 0; i < 3; i++) b.limb([-0.5 - i * 0.17, 0.78 - i * 0.03, 0], [-0.62 - i * 0.19, 1.04 - i * 0.05, 0], 0.035, sac, 0.01, 6);
    },
  });
};

/** Mole-like digger: a wedge for a head and two spades for front legs, always dusty. */
const antTunneler = (): Model => {
  const spade: Style = { color: '#4a2f1c', rough: 0.4 };
  const soil: Style = { color: '#6b4a2c', rough: 0.98 };
  return ant({
    scale: 1.2, body: { color: '#a87f4d', rough: 0.55 }, dark: spade,
    head: 1.05, jaw: 0.5, thorax: 1.3, abdomen: [0.3, 0.22], legLength: 0.82, legRadius: 0.056, height: 0.36,
    extras: (b) => {
      b.extrude([[0, -0.2], [0.3, -0.07], [0.3, 0.07], [0, 0.2]], 0.07, spade, { x: 0.55, y: 0.45, rx: -Math.PI / 2, ry: -0.2 }, 0.02);
      for (const side of [-1, 1]) {
        b.rig({ mode: RIG.workArm, pivot: [0.24, 0.36, side * 0.18], amp: 1.1, phase: 0 }, () => {
          b.limb([0.24, 0.36, side * 0.18], [0.42, 0.42, side * 0.42], 0.075, { color: '#a87f4d', rough: 0.55 }, 0.06, 7);
          b.at({ x: 0.58, y: 0.27, z: side * 0.46, rz: -0.6, ry: -side * 0.25 }, () => {
            b.box(0.34, 0.06, 0.26, spade, {}, 0.025);
            for (const z of [-0.09, 0, 0.09]) b.cyl(0.03, 0.006, 0.13, spade, { x: 0.16, z, rz: -Math.PI / 2 }, 6);
          });
        });
      }
      for (const [x, y, z, r] of [[-0.08, 0.53, 0.06, 0.09], [0.1, 0.57, -0.07, 0.075], [-0.55, 0.66, 0.02, 0.1], [-0.68, 0.6, 0.12, 0.07]]) b.add(rawSphere(r, 6, 4), soil, { x, y, z, sy: 0.6 });
    },
  });
};

/** Door-head ant: the round plate fills a nest entrance like a cork. */
const antGuard = (): Model => {
  const plate: Style = { color: '#c98a3a', rough: 0.3 };
  const rim: Style = { color: '#6d3a18', rough: 0.4 };
  return ant({
    scale: 1.42, body: { color: '#47201a', rough: 0.24 }, dark: { color: '#1f0f0d', rough: 0.3 },
    head: 1.3, jaw: 0.8, thorax: 1.25, abdomen: [0.32, 0.22], legLength: 0.84, legRadius: 0.06, height: 0.42,
    extras: (b) => {
      b.at({ x: 0.8, y: 0.62, rz: -Math.PI / 2 + 0.24 }, () => {
        b.lathe([[0, 0.1], [0.2, 0.085], [0.36, 0.03], [0.4, -0.04], [0.36, -0.07], [0, -0.03]], plate, {}, 20, 40);
        b.torus(0.385, 0.035, rim, { y: -0.02, rx: Math.PI / 2 }, 6, 22);
        b.torus(0.2, 0.022, rim, { y: 0.082, rx: Math.PI / 2 }, 5, 18);
        for (let i = 0; i < 6; i++) b.ball(0.035, rim, { x: Math.cos((i / 6) * 6.283) * 0.295, y: 0.062, z: Math.sin((i / 6) * 6.283) * 0.295 }, 6, 4);
      });
      for (const side of [-1, 1]) b.limb([-0.02, 0.58, side * 0.14], [-0.2, 0.76, side * 0.26], 0.05, rim, 0.012, 6);
    },
  });
};

function wingOutline(len: number, wide: number): [number, number][] {
  const o: [number, number][] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) o.push([len * (i / n), -wide * 0.62 * Math.sin(Math.PI * Math.pow(i / n, 1.35)) ** 0.8 - 0.03 * (1 - i / n)]);
  for (let i = n - 1; i >= 0; i--) o.push([len * (i / n), wide * 0.3 * Math.sin((Math.PI * i) / n) ** 0.8 + 0.03 * (1 - i / n)]);
  return o;
}

/** Slim flyer with four amber wings; the only ant that never touches the ground. */
const antWinged = (): Model => {
  const film: Style = { color: '#e2a94e', rough: 0.14, glow: 0.05 };
  const vein: Style = { color: '#8a5a24', rough: 0.4 };
  return ant({
    scale: 1.02, body: { color: '#33262b', rough: 0.2 }, dark: { color: '#161014', rough: 0.3 }, abdomenStyle: { color: '#8f2f1a', rough: 0.22 },
    head: 1.0, jaw: 0.95, thorax: 1.1, abdomen: [0.34, 0.16], legLength: 0.95, legRadius: 0.038, height: 0.42, tucked: true,
    extras: (b) => {
      for (const side of [-1, 1]) {
        for (const [x, sweep, len, wide, phase] of [[0.14, 0.24, 1.0, 0.32, 0], [-0.08, 0.6, 0.74, 0.26, 0.7]] as const) {
          b.rig({ mode: RIG.wing, pivot: [x, 0.58, side * 0.09], phase, amp: 0.85 }, () => {
            b.at({ x, y: 0.58, z: side * 0.09, ry: -side * (Math.PI / 2 + sweep) }, () => {
              const o = wingOutline(len, wide);
              const outline = side > 0 ? o : o.map(([u, v]): [number, number] => [u, -v]).reverse();
              b.extrude(outline, 0.018, film, { rx: -Math.PI / 2 }, 0.004);
              b.limb([0, 0.012, 0], [len * 0.95, 0.012, 0], 0.018, vein, 0.008, 5);
              b.limb([len * 0.2, 0.012, 0], [len * 0.75, 0.012, side * wide * 0.36], 0.012, vein, 0.006, 5);
            });
          });
        }
      }
    },
  });
};

/** One of a kind: long banded abdomen, wing stumps and a natural crown. */
const antQueen = (): Model => {
  const gold: Style = { color: '#e3aa3c', rough: 0.28, glow: 0.06 };
  return ant({
    scale: 1.95, rings: { at: [0.16, 0.34, 0.52, 0.7], style: gold, thick: 0.03 }, body: { color: '#6a1a24', rough: 0.2 }, dark: { color: '#2a0b12', rough: 0.28 }, abdomenStyle: { color: '#8c2130', rough: 0.18 },
    head: 1.15, jaw: 1.0, thorax: 1.45, abdomen: [0.62, 0.36], legLength: 1.0, legRadius: 0.05, height: 0.46,
    extras: (b) => {
      for (let i = 0; i < 5; i++) {
        const a = ((i - 2) / 2) * 1.05;
        b.limb([0.46, 0.66 - Math.abs(a) * 0.03, Math.sin(a) * 0.13], [0.36, 0.92 - Math.abs(a) * 0.1, Math.sin(a) * 0.3], 0.036, gold, 0.012, 6);
      }
      for (const side of [-1, 1]) {
        b.at({ x: 0.0, y: 0.68, z: side * 0.15, ry: -side * 2.5, rz: 0.35 }, () => {
          b.extrude(wingOutline(0.4, 0.2), 0.02, { color: '#e2a94e', rough: 0.2 }, { rx: -Math.PI / 2 }, 0.004);
        });
      }
    },
  });
};

/** Bleached and hollowed out. Whatever steers it sits on its back. */
const antHollow = (): Model => {
  const lit: Style = { color: '#4fbf52', rough: 0.3, glow: 0.2 };
  const fuzz: Style = { color: '#e9e4d2', rough: 1 };
  return ant({
    scale: 1.0, body: { color: '#c3baa0', rough: 0.62 }, dark: { color: '#5b5344', rough: 0.7 }, abdomenStyle: { color: '#a89f88', rough: 0.7 },
    rings: { at: [0.24, 0.46, 0.68], style: { color: '#4c4537', rough: 0.8 }, thick: 0.03 },
    head: 1.12, jaw: 1.2, thorax: 0.86, abdomen: [0.32, 0.17], legLength: 1.12, legRadius: 0.038, height: 0.42,
    extras: (b) => {
      // Dead eyes with something lit behind them.
      for (const side of [-1, 1]) b.ball(0.058, { color: '#a8f07a', rough: 0.2, glow: 0.4 }, { x: 0.6, y: 0.54, z: side * 0.165 }, 8, 6);
      toadstool(b, 0.74, 0.24, { x: -0.02, y: 0.5, rz: 0.2, rx: 0.1 }, lit);
      toadstool(b, 0.5, 0.17, { x: -0.14, y: 0.5, z: 0.1, rz: 0.75, rx: 0.4 }, lit);
      toadstool(b, 0.4, 0.14, { x: 0.12, y: 0.5, z: -0.09, rz: -0.3, rx: -0.65 }, lit);
      toadstool(b, 0.34, 0.12, { x: 0.42, y: 0.6, z: 0.04, rz: -0.25, rx: 0.2 }, lit);
      for (const [x, y, z, r] of [[-0.02, 0.52, 0.02, 0.13], [-0.28, 0.44, 0.05, 0.09], [0.32, 0.5, -0.08, 0.08], [0.1, 0.42, 0.14, 0.07], [-0.56, 0.56, -0.05, 0.1]] as const) b.add(rawSphere(1, 8, 5), fuzz, { x, y, z, sx: r * 1.3, sy: r * 0.75, sz: r });
    },
  });
};

export const ANT_MODELS: Record<AntUnitType, () => Model> = {
  antWorker: antForager,
  antScout: antProwler,
  antSoldier: antBiter,
  antSpitter,
  antMajor: antCrusher,
  antTunneler,
  antGuard,
  antWinged,
  antQueen,
  antHollow,
};
