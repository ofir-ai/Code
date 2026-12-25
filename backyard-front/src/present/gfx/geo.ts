import * as THREE from 'three';

/**
 * Small modelling kit. Every model in the game is assembled from these
 * primitives into ONE geometry with per-vertex colour, material and rig data,
 * so a whole unit type draws in a single instanced call.
 *
 * Model space: +x forward, +y up, +z to the right.
 */

export type V3 = readonly [number, number, number];

export interface Raw {
  pos: number[];
  nor: number[];
  idx: number[];
}

/** Surface look of a part. `tint` 1 = takes the faction colour. */
export interface Style {
  color: THREE.ColorRepresentation;
  rough?: number;
  metal?: number;
  glow?: number;
  tint?: number;
}

/** Vertex-shader animation modes, see material.ts. */
export const RIG = {
  none: 0,
  leg: 1,
  recoil: 2,
  workArm: 3,
  turret: 4,
  barrel: 5,
  spin: 6,
  antLeg: 7,
  mandible: 8,
  antenna: 9,
  cargo: 10,
  pulse: 11,
  flag: 12,
  twist: 13,
  wing: 14,
  /** Folds away from the model's axis, like a petal. */
  bloom: 15,
} as const;

export interface Rig {
  mode: number;
  pivot?: V3;
  phase?: number;
  amp?: number;
  extra?: number;
}

export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

export interface Model {
  geometry: THREE.BufferGeometry;
  height: number;
  radius: number;
  /** Shows a rig that only the full shader can animate. */
  rigged: boolean;
}

const tmpN = new THREE.Matrix3();
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();

function placeMatrix(p: Place, out = new THREE.Matrix4()): THREE.Matrix4 {
  tmpE.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ');
  tmpQ.setFromEuler(tmpE);
  const s = p.s ?? 1;
  tmpS.set((p.sx ?? 1) * s, (p.sy ?? 1) * s, (p.sz ?? 1) * s);
  return out.compose(tmpV.set(p.x ?? 0, p.y ?? 0, p.z ?? 0), tmpQ, tmpS);
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Box centred on the origin with chamfered edges that shade as if rounded. */
export function rawBox(w: number, h: number, d: number, bevel = Math.min(w, h, d) * 0.12): Raw {
  const r: Raw = { pos: [], nor: [], idx: [] };
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const b = Math.min(bevel, hw * 0.98, hh * 0.98, hd * 0.98);
  const id = (sx: number, sy: number, sz: number, axis: number) =>
    ((sx > 0 ? 1 : 0) | (sy > 0 ? 2 : 0) | (sz > 0 ? 4 : 0)) * 3 + axis;
  for (let c = 0; c < 8; c++) {
    const sx = c & 1 ? 1 : -1;
    const sy = c & 2 ? 1 : -1;
    const sz = c & 4 ? 1 : -1;
    for (let axis = 0; axis < 3; axis++) {
      r.pos.push(sx * (axis === 0 ? hw : hw - b), sy * (axis === 1 ? hh : hh - b), sz * (axis === 2 ? hd : hd - b));
      r.nor.push(axis === 0 ? sx : 0, axis === 1 ? sy : 0, axis === 2 ? sz : 0);
    }
  }
  const tri = (a: number, b2: number, c: number) => {
    // Orient by comparing with the summed vertex normals.
    const p = r.pos;
    const ux = p[b2 * 3] - p[a * 3];
    const uy = p[b2 * 3 + 1] - p[a * 3 + 1];
    const uz = p[b2 * 3 + 2] - p[a * 3 + 2];
    const vx = p[c * 3] - p[a * 3];
    const vy = p[c * 3 + 1] - p[a * 3 + 1];
    const vz = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const n = r.nor;
    const dot =
      nx * (n[a * 3] + n[b2 * 3] + n[c * 3]) +
      ny * (n[a * 3 + 1] + n[b2 * 3 + 1] + n[c * 3 + 1]) +
      nz * (n[a * 3 + 2] + n[b2 * 3 + 2] + n[c * 3 + 2]);
    if (dot >= 0) r.idx.push(a, b2, c);
    else r.idx.push(a, c, b2);
  };
  const quad = (a: number, b2: number, c: number, d2: number) => {
    tri(a, b2, c);
    tri(a, c, d2);
  };
  const S = [-1, 1];
  for (const s of S) {
    quad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0));
    quad(id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1));
    quad(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2));
  }
  for (const a of S)
    for (const c of S) {
      quad(id(-1, a, c, 1), id(1, a, c, 1), id(1, a, c, 2), id(-1, a, c, 2)); // along x
      quad(id(a, -1, c, 0), id(a, 1, c, 0), id(a, 1, c, 2), id(a, -1, c, 2)); // along y
      quad(id(a, c, -1, 0), id(a, c, 1, 0), id(a, c, 1, 1), id(a, c, -1, 1)); // along z
      for (const e of S) tri(id(a, c, e, 0), id(a, c, e, 1), id(a, c, e, 2));
    }
  return r;
}

/** Surface of revolution around y. Points run bottom to top as [radius, y]. */
export function rawLathe(points: readonly (readonly [number, number])[], seg = 16, creaseDeg = 38, arc = Math.PI * 2): Raw {
  const r: Raw = { pos: [], nor: [], idx: [] };
  const n = points.length - 1;
  const segN: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const dr = points[i + 1][0] - points[i][0];
    const dy = points[i + 1][1] - points[i][1];
    const l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]);
  }
  const cos = Math.cos((creaseDeg * Math.PI) / 180);
  const ringNormals: [number, number][][] = []; // per point: [normal before, normal after]
  for (let i = 0; i <= n; i++) {
    const a = segN[Math.max(0, i - 1)];
    const b = segN[Math.min(n - 1, i)];
    if (a[0] * b[0] + a[1] * b[1] > cos) {
      const x = a[0] + b[0];
      const y = a[1] + b[1];
      const l = Math.hypot(x, y) || 1;
      const m: [number, number] = [x / l, y / l];
      ringNormals.push([m, m]);
    } else ringNormals.push([a, b]);
  }
  for (let i = 0; i < n; i++) {
    const base = r.pos.length / 3;
    const p0 = points[i];
    const p1 = points[i + 1];
    const n0 = ringNormals[i][1];
    const n1 = ringNormals[i + 1][0];
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * arc;
      const c = Math.cos(t);
      const s = Math.sin(t);
      r.pos.push(p0[0] * c, p0[1], p0[0] * s, p1[0] * c, p1[1], p1[0] * s);
      r.nor.push(n0[0] * c, n0[1], n0[0] * s, n1[0] * c, n1[1], n1[0] * s);
    }
    for (let k = 0; k < seg; k++) {
      const a = base + k * 2;
      if (p1[0] > 1e-6) r.idx.push(a, a + 1, a + 3);
      if (p0[0] > 1e-6) r.idx.push(a, a + 3, a + 2);
    }
  }
  return r;
}

/** Cylinder or cone frustum standing on y = 0. */
export function rawCyl(rBottom: number, rTop: number, h: number, seg = 14, bevel = Math.min(rBottom, h) * 0.1): Raw {
  const b = Math.max(0.0001, Math.min(bevel, h * 0.45, Math.max(rTop, 0.002) * 0.9, rBottom * 0.9));
  const pts: [number, number][] = [
    [0, 0],
    [rBottom - b, 0],
    [rBottom, b],
    [rTop, h - b],
    [Math.max(0, rTop - b), h],
    [0, h],
  ];
  return rawLathe(pts, seg, 50);
}

export function rawSphere(r = 1, segW = 14, segH = 10, from = 0, to = 1): Raw {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segH; i++) {
    const t = Math.PI * (1 - (from + ((to - from) * i) / segH));
    pts.push([Math.max(0, Math.sin(t) * r), Math.cos(t) * r]);
  }
  return rawLathe(pts, segW, 89);
}

/** Capsule from a to b, radius ra at a and rb at b. */
export function rawLimb(a: V3, b: V3, ra: number, rb = ra, seg = 9): Raw {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 0.0001;
  const pts: [number, number][] = [
    [0, -ra],
    [ra * 0.62, -ra * 0.78],
    [ra, 0],
    [rb, len],
    [rb * 0.62, len + rb * 0.78],
    [0, len + rb],
  ];
  const r = rawLathe(pts, seg, 89);
  tmpQ.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  return transformRaw(r, new THREE.Matrix4().compose(new THREE.Vector3(...a), tmpQ, new THREE.Vector3(1, 1, 1)));
}

export function rawTube(points: readonly V3[], radius: number, tubular = points.length * 4, radial = 8, closed = false): Raw {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
  return fromGeometry(new THREE.TubeGeometry(curve, tubular, radius, radial, closed));
}

export function rawTorus(radius: number, tube: number, radial = 8, tubular = 20, arc = Math.PI * 2): Raw {
  return fromGeometry(new THREE.TorusGeometry(radius, tube, radial, tubular, arc));
}

/** Extrude an XY outline along +z, centred in z. */
export function rawExtrude(outline: readonly (readonly [number, number])[], depth: number, bevel = 0, curveSegments = 6): Raw {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  return fromGeometry(g);
}

export function fromGeometry(g: THREE.BufferGeometry): Raw {
  const pos = Array.from(g.getAttribute('position').array as Float32Array);
  const nor = Array.from(g.getAttribute('normal').array as Float32Array);
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: pos.length / 3 }, (_, i) => i);
  g.dispose();
  return { pos, nor, idx };
}

export function transformRaw(r: Raw, m: THREE.Matrix4): Raw {
  tmpN.getNormalMatrix(m);
  const flip = m.determinant() < 0;
  for (let i = 0; i < r.pos.length; i += 3) {
    tmpV.set(r.pos[i], r.pos[i + 1], r.pos[i + 2]).applyMatrix4(m);
    r.pos[i] = tmpV.x;
    r.pos[i + 1] = tmpV.y;
    r.pos[i + 2] = tmpV.z;
    tmpV.set(r.nor[i], r.nor[i + 1], r.nor[i + 2]).applyMatrix3(tmpN).normalize();
    r.nor[i] = tmpV.x;
    r.nor[i + 1] = tmpV.y;
    r.nor[i + 2] = tmpV.z;
  }
  if (flip)
    for (let i = 0; i < r.idx.length; i += 3) {
      const t = r.idx[i + 1];
      r.idx[i + 1] = r.idx[i + 2];
      r.idx[i + 2] = t;
    }
  return r;
}

export const placeRaw = (r: Raw, p: Place): Raw => transformRaw(r, placeMatrix(p));

/** Move vertices, then rebuild smooth normals (coincident vertices are welded). */
export function displace(r: Raw, fn: (v: THREE.Vector3) => void): Raw {
  const v = new THREE.Vector3();
  for (let i = 0; i < r.pos.length; i += 3) {
    v.set(r.pos[i], r.pos[i + 1], r.pos[i + 2]);
    fn(v);
    r.pos[i] = v.x;
    r.pos[i + 1] = v.y;
    r.pos[i + 2] = v.z;
  }
  return smoothNormals(r);
}

export function smoothNormals(r: Raw): Raw {
  const acc = new Map<string, [number, number, number]>();
  const key = (i: number) =>
    `${Math.round(r.pos[i * 3] * 2000)},${Math.round(r.pos[i * 3 + 1] * 2000)},${Math.round(r.pos[i * 3 + 2] * 2000)}`;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < r.idx.length; i += 3) {
    const tri = [r.idx[i], r.idx[i + 1], r.idx[i + 2]];
    a.fromArray(r.pos, tri[0] * 3);
    b.fromArray(r.pos, tri[1] * 3).sub(a);
    c.fromArray(r.pos, tri[2] * 3).sub(a);
    b.cross(c);
    for (const k of tri) {
      const kk = key(k);
      const e = acc.get(kk);
      if (e) {
        e[0] += b.x;
        e[1] += b.y;
        e[2] += b.z;
      } else acc.set(kk, [b.x, b.y, b.z]);
    }
  }
  for (let i = 0; i < r.pos.length / 3; i++) {
    const e = acc.get(key(i));
    if (!e) continue;
    const l = Math.hypot(...e) || 1;
    r.nor[i * 3] = e[0] / l;
    r.nor[i * 3 + 1] = e[1] / l;
    r.nor[i * 3 + 2] = e[2] / l;
  }
  return r;
}

/** Faceted shading, for stones and chipped wood. */
export function facet(r: Raw): Raw {
  const out: Raw = { pos: [], nor: [], idx: [] };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (let i = 0; i < r.idx.length; i += 3) {
    a.fromArray(r.pos, r.idx[i] * 3);
    b.fromArray(r.pos, r.idx[i + 1] * 3);
    c.fromArray(r.pos, r.idx[i + 2] * 3);
    u.copy(b).sub(a).cross(w.copy(c).sub(a));
    if (u.lengthSq() < 1e-14) continue;
    u.normalize();
    const n = out.pos.length / 3;
    out.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let k = 0; k < 3; k++) out.nor.push(u.x, u.y, u.z);
    out.idx.push(n, n + 1, n + 2);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

export class ModelBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mat: number[] = [];
  private rigs: number[] = [];
  private piv: number[] = [];
  private idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private rigStack: Rig[] = [{ mode: 0 }];
  /** Optional per-vertex colour modulation (ao, dirt, grain). */
  shade: ((x: number, y: number, z: number, n: THREE.Vector3) => number) | null = null;

  /** Everything added inside `fn` is placed relative to `p`. */
  at(p: Place, fn: () => void): this {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(placeMatrix(p)));
    fn();
    this.stack.pop();
    return this;
  }

  /** Everything added inside `fn` moves with this rig. The pivot is given where `rig` is called, whatever is nested inside. */
  rig(r: Rig, fn: () => void): this {
    const at = new THREE.Vector3(...(r.pivot ?? [0, 0, 0])).applyMatrix4(this.stack[this.stack.length - 1]);
    this.rigStack.push({ ...r, pivot: [at.x, at.y, at.z] });
    fn();
    this.rigStack.pop();
    return this;
  }

  add(raw: Raw, style: Style, place?: Place): this {
    const top = this.stack[this.stack.length - 1];
    const m = top.clone();
    if (place) m.multiply(placeMatrix(place));
    const r = transformRaw({ pos: raw.pos.slice(), nor: raw.nor.slice(), idx: raw.idx.slice() }, m);
    const base = this.pos.length / 3;
    const rig = this.rigStack[this.rigStack.length - 1];
    const [px, py, pz] = rig.pivot ?? [0, 0, 0];
    tmpC.set(style.color);
    const n = new THREE.Vector3();
    for (let i = 0; i < r.pos.length; i += 3) {
      const k = this.shade ? this.shade(r.pos[i], r.pos[i + 1], r.pos[i + 2], n.set(r.nor[i], r.nor[i + 1], r.nor[i + 2])) : 1;
      this.col.push(tmpC.r * k, tmpC.g * k, tmpC.b * k);
      this.mat.push(style.rough ?? 0.45, style.metal ?? 0, style.glow ?? 0, style.tint ?? 0);
      this.rigs.push(rig.mode, rig.phase ?? 0, rig.amp ?? 0, rig.extra ?? 0);
      this.piv.push(px, py, pz);
    }
    for (const v of r.pos) this.pos.push(v);
    for (const v of r.nor) this.nor.push(v);
    for (const i of r.idx) this.idx.push(base + i);
    return this;
  }

  box(w: number, h: number, d: number, s: Style, p?: Place, bevel?: number): this {
    return this.add(rawBox(w, h, d, bevel), s, p);
  }
  cyl(rb: number, rt: number, h: number, s: Style, p?: Place, seg?: number, bevel?: number): this {
    return this.add(rawCyl(rb, rt, h, seg, bevel), s, p);
  }
  ball(r: number, s: Style, p?: Place, segW = 12, segH = 8): this {
    return this.add(rawSphere(r, segW, segH), s, p);
  }
  limb(a: V3, b: V3, ra: number, s: Style, rb = ra, seg = 8): this {
    return this.add(rawLimb(a, b, ra, rb, seg), s);
  }
  lathe(points: readonly (readonly [number, number])[], s: Style, p?: Place, seg = 18, crease = 38): this {
    return this.add(rawLathe(points, seg, crease), s, p);
  }
  tube(points: readonly V3[], r: number, s: Style, tubular?: number, radial?: number, closed?: boolean): this {
    return this.add(rawTube(points, r, tubular, radial, closed), s);
  }
  torus(r: number, t: number, s: Style, p?: Place, radial = 8, tubular = 20, arc?: number): this {
    return this.add(rawTorus(r, t, radial, tubular, arc), s, p);
  }
  extrude(outline: readonly (readonly [number, number])[], depth: number, s: Style, p?: Place, bevel = 0): this {
    return this.add(rawExtrude(outline, depth, bevel), s, p);
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  build(): Model {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 3));
    const mat = new Uint8Array(this.mat.length);
    for (let i = 0; i < mat.length; i++) mat[i] = Math.round(Math.max(0, Math.min(1, this.mat[i])) * 255);
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true));
    let rigged = false;
    for (let i = 0; i < this.rigs.length; i += 4) if (this.rigs[i] !== 0) rigged = true;
    if (rigged) {
      g.setAttribute('aRig', new THREE.Float32BufferAttribute(this.rigs, 4));
      g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.piv, 3));
    }
    const n = this.pos.length / 3;
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    let height = 0;
    let radius = 0;
    for (let i = 0; i < this.pos.length; i += 3) {
      height = Math.max(height, this.pos[i + 1]);
      radius = Math.max(radius, Math.hypot(this.pos[i], this.pos[i + 2]));
    }
    return { geometry: g, height, radius, rigged };
  }
}
