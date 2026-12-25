import { valueNoise } from '../../shared/rng';
import { ModelBuilder, RIG, displace, rawLathe, rawSphere, smoothNormals, type Model, type Place, type Raw, type Style, type V3 } from './geo';
import { rnd, scatter } from './kit';
import { TOY, plastic } from './palette';

/**
 * Everything that grows in the dark: the Spore Caps, the Heartcap and the
 * small stuff around them. Sickly green light means spores, never safety.
 */

const SKIN: Style = { color: '#6d4c63', rough: 0.62 };
const SKIN_DARK: Style = { color: '#432c42', rough: 0.7 };
const FLESH: Style = { color: '#dcb9ab', rough: 0.6 };
const STEM: Style = { color: '#b9ab91', rough: 0.72 };
const GLOW: Style = { color: '#52c95c', rough: 0.35, glow: 0.24 };
const HEART: Style = { color: '#e8301e', rough: 0.35, glow: 0.4 };

/** Curved shell standing on z = 0 and leaning over the axis, seen from both sides. */
function petal(height: number, radius: number, spread: number, thick: number): { outer: Raw; inner: Raw } {
  const U = 9;
  const V = 7;
  const make = (inset: number, flip: boolean): Raw => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= U; i++) {
      const u = i / U;
      const r = radius * Math.pow(Math.sin(Math.PI * (0.2 + 0.785 * u)), 0.85) - inset;
      const w = spread * (1 - Math.pow(u, 9)) * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.2)));
      for (let j = 0; j <= V; j++) {
        const v = (j / V) * 2 - 1;
        const a = v * w;
        const edge = 1 - 0.05 * v * v;
        pos.push(Math.cos(a) * Math.max(0.015, r) * edge, u * height - (inset ? 0.02 : 0), Math.sin(a) * Math.max(0.015, r) * edge);
      }
    }
    for (let i = 0; i < U; i++)
      for (let j = 0; j < V; j++) {
        const a = i * (V + 1) + j;
        const quad = [a, a + V + 1, a + 1, a + 1, a + V + 1, a + V + 2];
        idx.push(...(flip ? quad.reverse() : quad));
      }
    return smoothNormals({ pos, nor: new Array(pos.length).fill(0), idx });
  };
  return { outer: make(0, false), inner: make(thick, true) };
}

/** A small toadstool with a lit rim. */
export function toadstool(b: ModelBuilder, h: number, r: number, p: Place, cap: Style = GLOW, stem: Style = STEM): void {
  b.at(p, () => {
    b.lathe([[r * 0.34, 0], [r * 0.24, h * 0.3], [r * 0.2, h * 0.8], [0, h * 0.82]], stem, {}, 8, 50);
    b.lathe([[r * 0.18, h * 0.74], [r * 0.94, h * 0.7], [r, h * 0.76], [r * 0.84, h * 0.94], [r * 0.46, h * 1.08], [0, h * 1.13]], cap, {}, 14, 50);
    if (r > 0.15) for (let i = 0; i < 4; i++) b.ball(r * 0.15, { color: '#eaf5cf', rough: 0.6 }, { x: Math.cos(i * 1.7) * r * 0.58, y: h * 1.03, z: Math.sin(i * 1.7) * r * 0.58, sy: 0.5 }, 6, 4);
  });
}

/** Closed bud in the dark, open flower under a lamp. `action` 0..1 folds the petals back. */
export function sporecap(): Model {
  const b = new ModelBuilder();
  b.shade = (x, y, z) => 0.74 + 0.42 * valueNoise(x * 2.6 + 8, z * 2.6 + y * 1.8, 31);
  b.add(
    displace(rawLathe([[1.52, -0.25], [1.42, 0.02], [1.02, 0.18], [0.72, 0.42], [0.62, 0.66], [0, 0.7]], 30, 60), (v) => {
      const a = Math.atan2(v.z, v.x);
      const k = 1 + 0.16 * Math.sin(a * 5 + 1) * Math.min(1, Math.hypot(v.x, v.z)) + (valueNoise(v.x * 3 + 5, v.z * 3 + 5, 2) - 0.5) * 0.2;
      v.x *= k;
      v.z *= k;
    }),
    STEM,
  );
  b.shade = null;
  // What the petals hide.
  b.rig({ mode: RIG.pulse, pivot: [0, 0.7, 0], amp: 0.12 }, () => {
    b.ball(0.66, { color: '#b9d86a', rough: 0.3, glow: 0.2 }, { y: 1.22, sy: 1.15 }, 18, 12);
    for (let i = 0; i < 26; i++) {
      const t = 0.12 + 0.62 * ((i + 0.5) / 26);
      const a = i * 2.4;
      const s = Math.sin(t * Math.PI);
      b.ball(0.1 + 0.05 * rnd(i, 3), GLOW, { x: Math.cos(a) * s * 0.64, y: 1.22 + Math.cos(t * Math.PI) * 0.74, z: Math.sin(a) * s * 0.64 }, 8, 6);
    }
  });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2;
    const inner = i % 2;
    const r = 0.98 - inner * 0.07;
    const d: V3 = [Math.cos(a) * 0.62, 0.52, Math.sin(a) * 0.62];
    b.rig({ mode: RIG.bloom, pivot: d, amp: 1.32 - inner * 0.22, phase: i * 1.7 }, () => {
      b.at({ y: 0.5, ry: -a }, () => {
        const shell = petal(2.28 - inner * 0.08, r, 0.6, 0.06);
        b.shade = (_x, y) => 0.7 + 0.5 * Math.min(1, y / 2.6);
        b.add(shell.outer, i % 3 ? SKIN : { color: '#7a5670', rough: 0.62 });
        b.shade = null;
        b.add(shell.inner, FLESH);
        // Ridge and warts down the back.
        b.tube([[r * 0.66, 0.05, 0], [r * 1.03, 0.62, 0], [r * 1.01, 1.1, 0], [r * 0.71, 1.68, 0], [r * 0.24, 2.14, 0]], 0.05, SKIN_DARK, 14, 6);
        for (let k = 0; k < 5; k++) {
          const u = 0.22 + k * 0.13;
          const rr = r * Math.pow(Math.sin(Math.PI * (0.2 + 0.785 * u)), 0.85);
          const w = (k % 2 ? 1 : -1) * (0.2 + 0.12 * rnd(k + i * 5, 7));
          b.ball(0.055 + 0.03 * rnd(k, i), GLOW, { x: Math.cos(w) * rr, y: u * 2.25, z: Math.sin(w) * rr, sy: 0.8 }, 7, 5);
        }
      });
    });
  }
  toadstool(b, 0.62, 0.26, { x: 1.12, y: 0.06, z: 0.62, rz: -0.2 });
  toadstool(b, 0.42, 0.18, { x: 0.86, y: 0.1, z: 0.98, rx: 0.25 });
  toadstool(b, 0.5, 0.22, { x: -1.14, y: 0.06, z: 0.56, rz: 0.24 });
  toadstool(b, 0.36, 0.16, { x: -0.3, y: 0.08, z: 1.26, rx: 0.2 });
  return b.build();
}

/** The root of it all: a cap as wide as a mower deck, with a heartbeat. */
export function heartcap(): Model {
  const b = new ModelBuilder();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd(i, 4) * 0.35;
    const l = 2.4 + rnd(i, 5) * 0.75;
    const bend = (rnd(i, 6) - 0.5) * 0.7;
    const at = (d: number, h: number, da: number): V3 => [Math.cos(a + da) * d, h, Math.sin(a + da) * d];
    b.tube([at(0.6, 0.75, 0), at(1.2, 0.42, bend * 0.3), at(l * 0.76, 0.2, bend * 0.7), at(l, -0.12, bend)], 0.2 + 0.09 * rnd(i, 8), i % 2 ? SKIN_DARK : { color: '#5d3a4c', rough: 0.7 }, 14, 7);
  }
  b.shade = (x, y, z) => 0.76 + 0.4 * valueNoise(x * 2.2 + 4, z * 2.2 + y * 1.1, 13);
  b.add(rawLathe([[1.5, -0.2], [1.16, 0.3], [0.95, 0.95], [0.98, 1.7], [1.3, 2.05], [0, 2.1]], 26, 60), STEM);
  b.add(rawLathe([[1.02, 1.62], [1.5, 1.16], [1.62, 1.12], [1.12, 1.72]], 26, 60), FLESH);
  b.shade = null;
  b.rig({ mode: RIG.pulse, pivot: [0, 1.7, 0], amp: 0.055 }, () => {
    // Lit gills around the rim, then the cap itself.
    b.add(rawLathe([[1.15, 2.0], [2.34, 1.82], [2.42, 1.9], [2.36, 1.98], [1.2, 2.2]], 34, 40), HEART);
    b.shade = (x, y, z) => (0.62 + 0.5 * valueNoise(x * 1.9 + 14, z * 1.9 + y, 23)) * (0.72 + 0.28 * Math.min(1, (y - 1.8) / 1.6));
    const dome = (t: number): [number, number] => [2.5 * Math.sin(t * Math.PI * 0.5) ** 0.86, 1.92 + 2.0 * Math.cos(t * Math.PI * 0.5) ** 0.8];
    const profile: [number, number][] = [];
    for (let i = 0; i <= 12; i++) profile.push(dome(1 - i / 12));
    profile.unshift([2.3, 1.84]);
    b.add(
      displace(rawLathe(profile, 40, 80), (v) => {
        const a = Math.atan2(v.z, v.x);
        const d = Math.hypot(v.x, v.z);
        const k = 1 + (0.035 * Math.sin(a * 8) + 0.05 * Math.sin(a * 3 + 1)) * Math.min(1, d / 1.4);
        v.x *= k;
        v.z *= k;
        v.y += (valueNoise(v.x * 1.4 + 9, v.z * 1.4 + 9, 5) - 0.5) * 0.24;
      }),
      { color: '#6b2436', rough: 0.4 },
    );
    b.shade = null;
    // Veins run from the crown to the rim.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.15;
      const line: V3[] = [];
      for (let k = 0; k <= 7; k++) {
        const t = 0.1 + (k / 7) * 0.82;
        const [r, y] = dome(t);
        const w = a + Math.sin(k * 1.3 + i) * 0.11;
        line.push([Math.cos(w) * r * 1.0, y + 0.03 + (valueNoise(Math.cos(w) * r * 1.4 + 9, Math.sin(w) * r * 1.4 + 9, 5) - 0.5) * 0.24, Math.sin(w) * r * 1.0]);
      }
      b.tube(line, 0.05, HEART, 20, 6);
    }
    for (let i = 0; i < 20; i++) {
      const [r, y] = dome(0.2 + 0.66 * rnd(i, 41));
      const a = i * 2.4;
      const s = 0.12 + rnd(i, 42) * 0.17;
      b.add(rawSphere(1, 9, 6), FLESH, { x: Math.cos(a) * r, y: y + 0.02, z: Math.sin(a) * r, sx: s, sy: s * 0.6, sz: s });
    }
  });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.5;
    toadstool(b, 0.5 + rnd(i, 51) * 0.35, 0.22 + rnd(i, 52) * 0.1, { x: Math.cos(a) * 1.95, y: 0.05, z: Math.sin(a) * 1.95, rz: -Math.cos(a) * 0.2, rx: Math.sin(a) * 0.2 });
  }
  return b.build();
}

// Props ----------------------------------------------------------------------

export function glowcap(v: number): Model {
  const b = new ModelBuilder();
  const cap: Style = { color: ['#1f9c68', '#3f9c38', '#1f8d92'][v % 3], rough: 0.3, glow: 0.2 };
  toadstool(b, 1.25, 0.46, { rz: 0.08 }, cap);
  toadstool(b, 0.78, 0.3, { x: 0.36, z: 0.22, rz: -0.28 }, cap);
  toadstool(b, 0.52, 0.22, { x: -0.3, z: 0.32, rx: 0.3 }, cap);
  if (v % 2) toadstool(b, 0.36, 0.16, { x: 0.08, z: 0.52, rx: 0.36 }, cap);
  return b.build();
}

/** Spun silk. Some of them still have a toy inside. */
export function cocoon(v: number): Model {
  const b = new ModelBuilder();
  const silk: Style = { color: '#cfc6b2', rough: 0.85 };
  b.at({ rz: 0.12 + (v % 3) * 0.06, rx: ((v % 4) - 1.5) * 0.08 }, () => {
    b.shade = (x, y, z) => 0.74 + 0.34 * (0.5 + 0.5 * Math.sin(y * 19 + x * 5 + z * 4));
    b.add(displace(rawLathe([[0.34, 0], [0.62, 0.22], [0.76, 0.66], [0.7, 1.12], [0.44, 1.5], [0.16, 1.66], [0, 1.68]], 20, 70), (p) => {
      const k = 0.94 + 0.14 * valueNoise(p.x * 4 + 9, p.y * 3 + p.z * 4 + 9, v + 2);
      p.x *= k;
      p.z *= k;
    }), silk);
    b.shade = null;
    for (let i = 0; i < 5; i++) b.torus(0.5 + 0.26 * Math.sin((i + 1) * 0.55), 0.03, { color: '#ece5d2', rough: 0.8 }, { y: 0.26 + i * 0.26, rx: Math.PI / 2 + (rnd(i, v) - 0.5) * 0.6, rz: (rnd(i, v + 3) - 0.5) * 0.5 }, 5, 20);
  });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + v;
    b.limb([Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5], [Math.cos(a) * 1.02, 0.01, Math.sin(a) * 1.02], 0.025, silk, 0.015, 5);
  }
  if (v % 3 === 0) {
    // An arm that did not fit.
    const g: Style = { ...plastic(1), color: '#7f9c38', tint: 0 };
    b.limb([0.38, 0.95, 0.42], [0.62, 1.12, 0.86], 0.1, g, 0.085, 8);
    b.ball(0.12, g, { x: 0.65, y: 1.16, z: 0.93, sy: 0.8 }, 8, 6);
  }
  return b.build();
}

export function antEgg(v: number): Model {
  const b = new ModelBuilder();
  const n = 3 + (v % 4);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + v;
    const r = i ? 0.22 + 0.13 * i : 0;
    b.ball(0.22, { color: i % 2 ? '#f0e8d4' : '#e2d8c0', rough: 0.22 }, { x: Math.cos(a) * r, y: 0.17, z: Math.sin(a) * r, ry: a, rx: 0.3, sx: 1.35, sy: 0.84 }, 12, 8);
  }
  scatter(b, 6, 0.3, 0.7, 0.08, TOY.dirt, v + 60);
  return b.build();
}

/** Tapering root across the way, w along x. */
export function root(w: number, h: number, v: number): Model {
  const b = new ModelBuilder();
  const bark: Style = { color: ['#7a5a3c', '#6c4d33', '#86684a'][v % 3], rough: 0.95 };
  b.shade = (x, y, z) => 0.7 + 0.5 * valueNoise(x * 1.1 + 6, z * 5 + y * 5 + 4, 17 + v);
  const n = 7;
  const line: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    line.push([-w / 2 + w * t, h * (0.42 + 0.3 * Math.sin(t * Math.PI)) + (rnd(i, v + 9) - 0.5) * 0.12, (rnd(i, v + 4) - 0.5) * h * 0.5]);
  }
  for (let i = 0; i < n; i++) {
    const r = (t: number) => h * (0.52 - 0.2 * t);
    b.limb(line[i], line[i + 1], r(i / n), bark, r((i + 1) / n), 10);
  }
  for (let i = 0; i < 6; i++) {
    const p = line[1 + (i % (n - 1))];
    const s = i % 2 ? 1 : -1;
    b.tube([p, [p[0] + 0.25, p[1] * 0.8, s * h * 0.62], [p[0] + 0.8 + rnd(i, v) * 0.6, -0.05, s * h * (0.7 + rnd(i, v + 1) * 0.14)]], 0.07, bark, 8, 5);
  }
  return b.build();
}
