import { hypot } from '../shared/dmath';
import type { TerrainGrid } from '../shared/terrain';

/**
 * Navigation on the tile grid.
 *
 * Four profiles: small/large body x friendly/ant. Small bodies use one node
 * per tile (at its centre). Large bodies (radius > 0.5) use one node per 2x2
 * block of tiles (at the shared corner), so a path only exists where the whole
 * body fits. Ant profiles may route "through" player structures at a high
 * cost; the ant then chews through whatever is in the way.
 *
 * Paths are distance fields grown lazily outward from the goal (Dijkstra with
 * a bucket queue). Everybody walking to the same goal shares one field, and a
 * unit that gets pushed around still knows the way. Growth is limited per tick
 * so a burst of orders never causes a long frame.
 */

export const SMALL = 0;
export const LARGE = 1;
export const ANT_SMALL = 2;
export const ANT_LARGE = 3;
export type Profile = 0 | 1 | 2 | 3;

export const FIELD_POINT = 0;
export const FIELD_BUILDING = 1;
export const FIELD_NODE = 2;

const BUCKETS = 1024;
const MASK = BUCKETS - 1;
const INF = 0x7fffffff;
const MAX_FIELDS = 72;
const NODES_PER_TICK = 9000;
/** Extra path cost (tenths of a tile) for ants to chew through a structure. */
const BREACH_BARRICADE = 260;
const BREACH_BUILDING = 560;
const FLOOD_COST = 45;

export class Field {
  dist: Int32Array;
  done: Uint8Array;
  head = new Int32Array(BUCKETS);
  tile = new Int32Array(2048);
  next = new Int32Array(2048);
  freeEntry = -1;
  entries = 0;
  pending = 0;
  cur = 0;
  blockVersion = -1;
  openVersion = -1;
  builtTick = 0;
  used = 0;
  key = 0;
  profile: Profile = SMALL;
  seeds: number[] = [];

  constructor(size: number) {
    this.dist = new Int32Array(size);
    this.done = new Uint8Array(size);
  }

  push(node: number, d: number): void {
    let e = this.freeEntry;
    if (e >= 0) this.freeEntry = this.next[e];
    else {
      e = this.entries++;
      if (e >= this.tile.length) {
        const t = new Int32Array(this.tile.length * 2);
        t.set(this.tile);
        this.tile = t;
        const n = new Int32Array(this.next.length * 2);
        n.set(this.next);
        this.next = n;
      }
    }
    const b = d & MASK;
    this.tile[e] = node;
    this.next[e] = this.head[b];
    this.head[b] = e;
    this.pending++;
  }

  reset(tick: number, blockVersion: number, openVersion: number): void {
    this.dist.fill(INF);
    this.done.fill(0);
    this.head.fill(-1);
    this.freeEntry = -1;
    this.entries = 0;
    this.pending = 0;
    this.cur = 0;
    this.blockVersion = blockVersion;
    this.openVersion = openVersion;
    this.builtTick = tick;
    for (const s of this.seeds) {
      this.dist[s] = 0;
      this.push(s, 0);
    }
  }
}

export interface FollowResult {
  status: 'ok' | 'pending' | 'unreachable' | 'arrived';
  x: number;
  y: number;
  /** Remaining path length in tiles. */
  dist: number;
  /** Structure an ant has to chew through right here, or 0. */
  breach: number;
}

export class Nav {
  readonly w: number;
  readonly h: number;
  /** 1 where nothing may stand: terrain, structures, resource piles. */
  readonly solid: Uint8Array;
  /** Structure id covering a tile, 0 if none. */
  readonly owner: Int32Array;
  private readonly breachCost: Uint16Array;
  readonly flooded: Uint8Array;
  private readonly base: Uint16Array;
  readonly cost: Uint16Array[];
  /** Per profile: 1 where a body can physically stand (ants also price walls in `cost`). */
  private readonly open: Uint8Array[];
  private readonly comp: Int32Array[] = [];
  private readonly compVersion = [-1, -1, -1, -1];
  private readonly compSize: number[][] = [[], [], [], []];
  private readonly fields = new Map<number, Field>();
  private readonly spare: Field[] = [];
  private readonly neighbours: Int32Array;
  private readonly fillStack: Int32Array;
  private readonly reachStamp: Int32Array;
  private readonly reachSteps: Int32Array;
  private reachQueue: Int32Array;
  private stamp = 0;
  blockVersion = 0;
  openVersion = 0;
  budget = NODES_PER_TICK;
  tick = 0;

  constructor(terrain: TerrainGrid) {
    this.w = terrain.width;
    this.h = terrain.height;
    const n = this.w * this.h;
    this.solid = Uint8Array.from(terrain.blocked);
    this.owner = new Int32Array(n);
    this.breachCost = new Uint16Array(n);
    this.flooded = new Uint8Array(n);
    this.base = new Uint16Array(n);
    for (let k = 0; k < n; k++) this.base[k] = terrain.speed[k] > 0 ? Math.round(10 / terrain.speed[k]) : 10;
    this.cost = [0, 1, 2, 3].map(() => new Uint16Array(n));
    this.open = [0, 1, 2, 3].map(() => new Uint8Array(n));
    for (let p = 0; p < 4; p++) this.comp.push(new Int32Array(n));
    this.neighbours = Int32Array.of(-1, 1, -this.w, this.w);
    this.fillStack = new Int32Array(n);
    this.reachStamp = new Int32Array(n);
    this.reachSteps = new Int32Array(n);
    this.reachQueue = new Int32Array(n);
    this.refreshCosts(0, 0, this.w - 1, this.h - 1);
  }

  beginTick(tick: number): void {
    this.tick = tick;
    this.budget = NODES_PER_TICK;
  }

  // --- occupancy -----------------------------------------------------------

  /** Mark tiles as covered by a structure (id > 0) or a resource pile (id < 0). */
  occupy(tiles: readonly number[], id: number, breach: 'none' | 'barricade' | 'building'): void {
    for (const t of tiles) {
      this.solid[t] = 1;
      this.owner[t] = id;
      this.breachCost[t] = breach === 'none' ? 0 : breach === 'barricade' ? BREACH_BARRICADE : BREACH_BUILDING;
    }
    this.blockVersion++;
    this.refreshAround(tiles);
  }

  release(tiles: readonly number[], terrain: TerrainGrid): void {
    for (const t of tiles) {
      this.solid[t] = terrain.blocked[t];
      this.owner[t] = 0;
      this.breachCost[t] = 0;
    }
    this.openVersion++;
    this.refreshAround(tiles);
  }

  setFlooded(next: Uint8Array): void {
    this.flooded.set(next);
    this.blockVersion++;
    this.refreshCosts(0, 0, this.w - 1, this.h - 1);
  }

  private refreshAround(tiles: readonly number[]): void {
    let x0 = this.w, y0 = this.h, x1 = 0, y1 = 0;
    for (const t of tiles) {
      const x = t % this.w, y = (t / this.w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    this.refreshCosts(x0 - 2, y0 - 2, x1 + 2, y1 + 2);
  }

  private refreshCosts(x0: number, y0: number, x1: number, y1: number): void {
    const { w, h, solid, base, breachCost, flooded } = this;
    const [small, large, antSmall, antLarge] = this.cost;
    const [openS, openL, openAS, openAL] = this.open;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(w - 1, x1);
    y1 = Math.min(h - 1, y1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = y * w + x;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          small[k] = antSmall[k] = 0;
          openS[k] = openAS[k] = 0;
          continue;
        }
        let c = base[k] + (flooded[k] ? FLOOD_COST : 0);
        if (solid[k - 1] || solid[k + 1] || solid[k - w] || solid[k + w]) c += 3;
        small[k] = solid[k] ? 0 : c;
        antSmall[k] = solid[k] ? breachCost[k] : c;
        openS[k] = openAS[k] = solid[k] ? 0 : 1;
      }
    }
    for (let y = Math.max(0, y0 - 1); y <= y1; y++) {
      for (let x = Math.max(0, x0 - 1); x <= x1; x++) {
        const k = y * w + x;
        if (x >= w - 1 || y >= h - 1) {
          large[k] = antLarge[k] = 0;
          openL[k] = openAL[k] = 0;
          continue;
        }
        const a = small[k], b = small[k + 1], c = small[k + w], d = small[k + w + 1];
        large[k] = a && b && c && d ? Math.max(a, b, c, d) : 0;
        openL[k] = openAL[k] = large[k] ? 1 : 0;
        const e = antSmall[k], f = antSmall[k + 1], g = antSmall[k + w], i = antSmall[k + w + 1];
        antLarge[k] = e && f && g && i ? Math.max(e, f, g, i) : 0;
      }
    }
  }

  // --- geometry ------------------------------------------------------------

  nodeAt(profile: Profile, x: number, y: number): number {
    const off = profile & 1 ? 0.5 : 0;
    const i = Math.max(0, Math.min(this.w - 1, Math.floor(x - off)));
    const j = Math.max(0, Math.min(this.h - 1, Math.floor(y - off)));
    return j * this.w + i;
  }
  nodeX(profile: Profile, node: number): number {
    return (node % this.w) + (profile & 1 ? 1 : 0.5);
  }
  nodeY(profile: Profile, node: number): number {
    return ((node / this.w) | 0) + (profile & 1 ? 1 : 0.5);
  }
  tileAt(x: number, y: number): number {
    const i = Math.max(0, Math.min(this.w - 1, Math.floor(x)));
    const j = Math.max(0, Math.min(this.h - 1, Math.floor(y)));
    return j * this.w + i;
  }

  /** True if a disc does not touch any solid tile. */
  circleFree(x: number, y: number, r: number): boolean {
    const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    if (x0 < 0 || y0 < 0 || x1 >= this.w || y1 >= this.h) return false;
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        if (!this.solid[j * this.w + i]) continue;
        const dx = x < i ? i - x : x > i + 1 ? x - i - 1 : 0;
        const dy = y < j ? j - y : y > j + 1 ? y - j - 1 : 0;
        if (dx * dx + dy * dy < r * r) return false;
      }
    }
    return true;
  }

  /** Straight walk without touching solids or terrain slower than maxCost. */
  clearLine(profile: Profile, ax: number, ay: number, bx: number, by: number, r: number, maxCost: number): boolean {
    const dx = bx - ax, dy = by - ay;
    const steps = Math.max(1, Math.ceil(hypot(dx, dy) / 0.35));
    const cost = this.cost[profile];
    for (let s = 1; s <= steps; s++) {
      const x = ax + (dx * s) / steps, y = ay + (dy * s) / steps;
      if (!this.circleFree(x, y, r)) return false;
      if (cost[this.nodeAt(profile, x, y)] > maxCost) return false;
    }
    return true;
  }

  /** Passable node nearest to a position, or -1. */
  startNode(profile: Profile, x: number, y: number, maxRing = 4): number {
    const cost = this.cost[profile];
    const own = this.nodeAt(profile, x, y);
    if (cost[own] > 0 && !this.solidNode(profile, own)) return own;
    const ci = own % this.w, cj = (own / this.w) | 0;
    let best = -1, bestD = Infinity;
    for (let ring = 1; ring <= maxRing; ring++) {
      for (let j = cj - ring; j <= cj + ring; j++) {
        for (let i = ci - ring; i <= ci + ring; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== ring) continue;
          if (i < 1 || j < 1 || i >= this.w - 1 || j >= this.h - 1) continue;
          const n = j * this.w + i;
          if (!cost[n] || this.solidNode(profile, n)) continue;
          const d = hypot(this.nodeX(profile, n) - x, this.nodeY(profile, n) - y);
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Physically blocked (ant profiles price structures instead of forbidding them). */
  solidNode(profile: Profile, n: number): boolean {
    return this.open[profile][n] === 0;
  }

  // --- connectivity --------------------------------------------------------

  component(profile: Profile, node: number): number {
    this.updateComponents(profile);
    return this.comp[profile][node];
  }
  componentSize(profile: Profile, id: number): number {
    this.updateComponents(profile);
    return this.compSize[profile][id] ?? 0;
  }

  private updateComponents(profile: Profile): void {
    const version = this.blockVersion * 65536 + this.openVersion;
    if (this.compVersion[profile] === version) return;
    this.compVersion[profile] = version;
    const cost = this.cost[profile], comp = this.comp[profile], stack = this.fillStack, nb = this.neighbours;
    comp.fill(0);
    const sizes = [0];
    let id = 0;
    for (let s = 0; s < comp.length; s++) {
      if (!cost[s] || comp[s]) continue;
      id++;
      let top = 0, size = 0;
      stack[top++] = s;
      comp[s] = id;
      while (top > 0) {
        const n = stack[--top];
        size++;
        for (let k = 0; k < 4; k++) {
          const m = n + nb[k];
          if (cost[m] && !comp[m]) {
            comp[m] = id;
            stack[top++] = m;
          }
        }
      }
      sizes.push(size);
    }
    this.compSize[profile] = sizes;
  }

  /** Nearest node to (x, y) inside connected component `comp`, or -1. */
  nearestInComponent(profile: Profile, comp: number, x: number, y: number, maxRadius: number): number {
    this.updateComponents(profile);
    const labels = this.comp[profile];
    const own = this.nodeAt(profile, x, y);
    if (labels[own] === comp && !this.solidNode(profile, own)) return own;
    const ci = own % this.w, cj = (own / this.w) | 0;
    let best = -1, bestD = Infinity;
    for (let ring = 1; ring <= maxRadius; ring++) {
      if (best >= 0 && ring > bestD + 1) break;
      for (let j = Math.max(1, cj - ring); j <= Math.min(this.h - 2, cj + ring); j++) {
        const edge = j === cj - ring || j === cj + ring;
        for (let i = ci - ring; i <= ci + ring; i += edge ? 1 : ring * 2) {
          if (i < 1 || i >= this.w - 1) continue;
          const n = j * this.w + i;
          if (labels[n] !== comp || this.solidNode(profile, n)) continue;
          const d = hypot(this.nodeX(profile, n) - x, this.nodeY(profile, n) - y);
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
    }
    return best;
  }

  /** Breadth-first steps from a node, for "is this spot really next to the goal". */
  markReach(profile: Profile, node: number, maxSteps: number): void {
    const cost = this.cost[profile], q = this.reachQueue, nb = this.neighbours;
    this.stamp++;
    let head = 0, tail = 0;
    q[tail++] = node;
    this.reachStamp[node] = this.stamp;
    this.reachSteps[node] = 0;
    while (head < tail) {
      const n = q[head++];
      const s = this.reachSteps[n];
      if (s >= maxSteps) break;
      for (let k = 0; k < 4; k++) {
        const m = n + nb[k];
        if (m < 0 || m >= cost.length || !cost[m] || this.reachStamp[m] === this.stamp || this.solidNode(profile, m)) continue;
        this.reachStamp[m] = this.stamp;
        this.reachSteps[m] = s + 1;
        q[tail++] = m;
      }
    }
  }
  reachedIn(node: number): number {
    return this.reachStamp[node] === this.stamp ? this.reachSteps[node] : Infinity;
  }

  // --- fields --------------------------------------------------------------

  static key(kind: number, id: number, profile: Profile): number {
    return (id * 4 + profile) * 3 + kind;
  }
  pointKey(profile: Profile, node: number): number {
    return Nav.key(FIELD_POINT, node, profile);
  }

  /** Get or start the field for a goal. Seeds are only read on creation. */
  field(key: number, profile: Profile, seeds: () => number[]): Field {
    let f = this.fields.get(key);
    if (!f) {
      if (this.fields.size >= MAX_FIELDS) {
        let oldest: Field | null = null;
        for (const c of this.fields.values()) if (!oldest || c.used < oldest.used) oldest = c;
        if (oldest) {
          this.fields.delete(oldest.key);
          this.spare.push(oldest);
        }
      }
      f = this.spare.pop() ?? new Field(this.w * this.h);
      f.key = key;
      f.profile = profile;
      f.seeds = seeds().filter((n) => {
        const i = n % this.w, j = (n / this.w) | 0;
        return i >= 1 && j >= 1 && i < this.w - 1 && j < this.h - 1;
      });
      f.reset(this.tick, this.blockVersion, this.openVersion);
      this.fields.set(key, f);
    } else if (f.blockVersion !== this.blockVersion || (f.openVersion !== this.openVersion && this.tick - f.builtTick > 30)) {
      f.reset(this.tick, this.blockVersion, this.openVersion);
    }
    f.used = this.tick;
    return f;
  }

  pointField(profile: Profile, node: number): Field {
    return this.field(this.pointKey(profile, node), profile, () => [node]);
  }

  /** Grow until `node` is settled. False: still pending or not connected. */
  settle(f: Field, node: number): boolean {
    if (f.done[node]) return true;
    if (f.pending === 0 || this.budget <= 0) return false;
    const { done, head } = f;
    const cost = this.cost[f.profile];
    const open = this.open[f.profile];
    const w = this.w;
    let cur = f.cur;
    while (f.pending > 0 && this.budget > 0) {
      while (head[cur & MASK] < 0) cur++;
      const b = cur & MASK;
      const e = head[b];
      head[b] = f.next[e];
      f.next[e] = f.freeEntry;
      f.freeEntry = e;
      f.pending--;
      const n = f.tile[e];
      if (done[n]) continue;
      done[n] = 1;
      this.budget--;
      const cn = cost[n];
      const l = cost[n - 1], r = cost[n + 1], u = cost[n - w], d = cost[n + w];
      if (l) this.relax(f, n - 1, cur + ((cn || l) + l >> 1));
      if (r) this.relax(f, n + 1, cur + ((cn || r) + r >> 1));
      if (u) this.relax(f, n - w, cur + ((cn || u) + u >> 1));
      if (d) this.relax(f, n + w, cur + ((cn || d) + d >> 1));
      if (open[n - w] && open[n - 1] && cost[n - w - 1]) this.relax(f, n - w - 1, cur + diag(cn, cost[n - w - 1]));
      if (open[n - w] && open[n + 1] && cost[n - w + 1]) this.relax(f, n - w + 1, cur + diag(cn, cost[n - w + 1]));
      if (open[n + w] && open[n - 1] && cost[n + w - 1]) this.relax(f, n + w - 1, cur + diag(cn, cost[n + w - 1]));
      if (open[n + w] && open[n + 1] && cost[n + w + 1]) this.relax(f, n + w + 1, cur + diag(cn, cost[n + w + 1]));
      if (n === node) break;
    }
    f.cur = cur;
    return done[node] === 1;
  }

  private relax(f: Field, n: number, d: number): void {
    if (d < f.dist[n]) {
      f.dist[n] = d;
      f.push(n, d);
    }
  }

  /** Path length in tiles from a position, or null while unknown / Infinity if cut off. */
  distance(f: Field, x: number, y: number): number | null {
    const n = this.startNode(f.profile, x, y);
    if (n < 0) return Infinity;
    if (this.settle(f, n)) return f.dist[n] / 10;
    return f.pending === 0 ? Infinity : null;
  }

  private readonly trail: number[] = [];

  /**
   * Next waypoint for a body at (x, y): walk down the field and return the
   * farthest point that can be reached in a straight line.
   */
  follow(f: Field, x: number, y: number, r: number, out: FollowResult): void {
    const profile = f.profile;
    out.breach = 0;
    out.x = x;
    out.y = y;
    out.dist = Infinity;
    const start = this.startNode(profile, x, y);
    if (start < 0) {
      out.status = 'unreachable';
      return;
    }
    if (!this.settle(f, start)) {
      out.status = f.pending === 0 ? 'unreachable' : 'pending';
      return;
    }
    const { dist } = f;
    const w = this.w;
    const cost = this.cost[profile];
    const open = this.open[profile];
    out.dist = dist[start] / 10;
    const trail = this.trail;
    trail.length = 0;
    trail.push(start);
    let n = start;
    while (trail.length < 15) {
      let best = n, bestD = dist[n];
      if (bestD === 0) break;
      const l = open[n - 1], rr = open[n + 1], u = open[n - w], d = open[n + w];
      if (dist[n - 1] < bestD) { best = n - 1; bestD = dist[best]; }
      if (dist[n + 1] < bestD) { best = n + 1; bestD = dist[best]; }
      if (dist[n - w] < bestD) { best = n - w; bestD = dist[best]; }
      if (dist[n + w] < bestD) { best = n + w; bestD = dist[best]; }
      if (u && l && dist[n - w - 1] < bestD) { best = n - w - 1; bestD = dist[best]; }
      if (u && rr && dist[n - w + 1] < bestD) { best = n - w + 1; bestD = dist[best]; }
      if (d && l && dist[n + w - 1] < bestD) { best = n + w - 1; bestD = dist[best]; }
      if (d && rr && dist[n + w + 1] < bestD) { best = n + w + 1; bestD = dist[best]; }
      if (best === n) break;
      if (this.solidNode(profile, best)) {
        if (trail.length <= 3 && cost[best] && dist[best] > 0) out.breach = this.blockerAt(profile, best);
        break;
      }
      n = best;
      trail.push(n);
    }
    out.status = trail.length === 1 && dist[start] === 0 ? 'arrived' : 'ok';
    let maxCost = 0;
    for (const t of trail) if (cost[t] > maxCost) maxCost = cost[t];
    for (let k = trail.length - 1; k >= 1; k = k > 8 ? k - 3 : k > 3 ? k - 2 : k - 1) {
      const wx = this.nodeX(profile, trail[k]), wy = this.nodeY(profile, trail[k]);
      if (this.clearLine(profile, x, y, wx, wy, r, maxCost)) {
        out.x = wx;
        out.y = wy;
        return;
      }
    }
    // Squeezed against a corner: line up with the own node first.
    const ox = this.nodeX(profile, start), oy = this.nodeY(profile, start);
    if (trail.length === 1 || hypot(ox - x, oy - y) > 0.12) {
      out.x = ox;
      out.y = oy;
    } else {
      out.x = this.nodeX(profile, trail[1]);
      out.y = this.nodeY(profile, trail[1]);
    }
  }

  private blockerAt(profile: Profile, n: number): number {
    if (!(profile & 1)) return Math.max(0, this.owner[n]);
    for (const t of [n, n + 1, n + this.w, n + this.w + 1]) if (this.owner[t] > 0 && this.breachCost[t]) return this.owner[t];
    return 0;
  }
}

function diag(a: number, b: number): number {
  return Math.min(1000, (((a || b) + b) * 7) / 10 | 0);
}
