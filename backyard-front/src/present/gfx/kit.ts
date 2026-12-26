import { hash2, valueNoise } from '../../shared/rng';
import { displace, facet, rawSphere, type ModelBuilder, type Place, type Raw, type Style } from './geo';
import { TOY } from './palette';

/** Household objects shared by buildings, nodes and props. */

export function stadium(length: number, width: number, seg = 5): [number, number][] {
  const r = width / 2;
  const h = length / 2 - r;
  const out: [number, number][] = [];
  for (let i = 0; i <= seg; i++) {
    const a = -Math.PI / 2 + (i / seg) * Math.PI;
    out.push([h + Math.cos(a) * r, Math.sin(a) * r]);
  }
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI / 2 + (i / seg) * Math.PI;
    out.push([-h + Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

/** Popsicle stick lying along local x, facing local z. */
export function popsicle(b: ModelBuilder, length: number, width: number, p: Place, style: Style = TOY.popsicle, thick = 0.07): void {
  b.extrude(stadium(length, width), thick, style, p, 0.012);
}

/** AA cell standing on its base, positive end up. */
export function battery(b: ModelBuilder, r: number, len: number, p: Place, sleeve: Style = TOY.black): void {
  b.at(p, () => {
    b.lathe([[0, 0], [r * 0.6, 0], [r * 0.92, 0], [r * 0.98, r * 0.08], [r * 0.98, len * 0.04]], TOY.steel, {}, 16);
    b.lathe([[r * 0.98, len * 0.03], [r, len * 0.04], [r, len * 0.68]], sleeve, {}, 16);
    b.lathe([[r, len * 0.68], [r, len * 0.965], [r * 0.9, len], [r * 0.45, len]], TOY.copper, {}, 16);
    b.cyl(r * 0.36, r * 0.34, len * 0.055, TOY.steel, { y: len * 0.995 }, 10);
    // A bolt mark so it reads as a battery from any side.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.box(0.02, len * 0.16, r * 0.24, TOY.yellow, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: len * 0.36, ry: -a, rx: 0.5 }, 0.004);
    }
  });
}

/** Crimped bottle cap lying open side down. */
export function bottleCap(b: ModelBuilder, r: number, style: Style, p: Place, liner: Style = TOY.steel): void {
  b.at(p, () => {
    b.lathe([[r * 0.98, 0], [r * 0.9, r * 0.32], [r * 0.78, r * 0.42], [0, r * 0.45]], style, {}, 20, 50);
    b.lathe([[0, r * 0.1], [r * 0.95, 0]], liner, {}, 16);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.box(r * 0.1, r * 0.34, r * 0.2, style, { x: Math.cos(a) * r * 0.965, y: r * 0.16, z: Math.sin(a) * r * 0.965, ry: -a, rz: 0.2 }, r * 0.03);
    }
  });
}

/** Wax crayon lying along x, tip towards +x. */
export function crayon(b: ModelBuilder, len: number, r: number, color: string, p: Place): void {
  const wax: Style = { color, rough: 0.5 };
  b.at(p, () => {
    b.at({ x: -len / 2, rz: -Math.PI / 2 }, () => {
      b.cyl(r * 0.94, r * 0.94, len * 0.06, wax, {}, 14);
      b.cyl(r, r, len * 0.72, { color, rough: 0.75 }, { y: len * 0.05 }, 14, 0.01);
      b.lathe([[r * 1.012, 0], [r * 1.012, len * 0.05]], TOY.black, { y: len * 0.12 }, 14);
      b.lathe([[r * 1.012, 0], [r * 1.012, len * 0.05]], TOY.black, { y: len * 0.66 }, 14);
      b.lathe([[r * 0.93, 0], [r * 0.93, len * 0.05], [r * 0.7, len * 0.06], [r * 0.32, len * 0.23], [0, len * 0.24]], wax, { y: len * 0.76 }, 14, 30);
    });
  });
}

export function gearOutline(r: number, teeth: number, depth: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < teeth; i++) {
    const s = (Math.PI * 2) / teeth;
    const a = i * s;
    for (const [f, rr] of [[0.0, r - depth], [0.24, r - depth], [0.34, r], [0.66, r], [0.76, r - depth]] as const)
      out.push([Math.cos(a + f * s) * rr, Math.sin(a + f * s) * rr]);
  }
  return out;
}

/** Lumpy rounded mass (dirt, rocks, crumbs). Flat-bottomed when `floor` is set. */
export function lump(r: number, seed: number, rough = 0.22, segW = 14, segH = 9, floor = false, facets = false): Raw {
  const raw = displace(rawSphere(1, segW, segH), (v) => {
    const n =
      valueNoise(v.x * 1.9 + 7 + seed, v.y * 1.9 + v.z * 1.9 + 31, seed) * 0.65 + valueNoise(v.x * 4.1 + v.y * 3.3 + 5, v.z * 4.1 + 17, seed + 3) * 0.35;
    v.multiplyScalar(r * (1 - rough + n * rough * 2));
    if (floor && v.y < 0) v.y *= 0.15;
  });
  return facets ? facet(raw) : raw;
}

export const rnd = (i: number, seed: number): number => hash2(i * 7 + 13, seed * 11 + 5, 991);

/** Sprinkle small clods of a material around a ring. */
export function scatter(b: ModelBuilder, n: number, rMin: number, rMax: number, size: number, style: Style, seed: number, y = 0): void {
  for (let i = 0; i < n; i++) {
    const a = rnd(i, seed) * Math.PI * 2;
    const r = rMin + (rMax - rMin) * rnd(i, seed + 1);
    const s = size * (0.5 + rnd(i, seed + 2));
    b.add(lump(s, seed + i, 0.25, 6, 4, false, true), style, { x: Math.cos(a) * r, y: y + s * 0.35, z: Math.sin(a) * r, ry: a * 3 });
  }
}
