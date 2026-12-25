import { sq } from '../shared/dmath';
import { FOG_EXPLORED, FOG_HIDDEN, FOG_VISIBLE } from '../shared/types';
import { foes } from './combat';
import { sideOf, type SimUnit } from './entities';
import { seconds, TERRAIN_EARTH, type Side, type World } from './world';

const SPOT_CONCEALED = 4;
const near: SimUnit[] = [];

/** What one army sees. */
export class Fog {
  private readonly next: Uint8Array;
  private readonly seen: Int32Array;
  private readonly queue: Int32Array;
  private stampNo = 0;

  constructor(
    private readonly w: World,
    private readonly side: Side,
  ) {
    const size = side.fog.length;
    this.next = new Uint8Array(size);
    this.seen = new Int32Array(w.walled ? size : 0);
    this.queue = new Int32Array(w.walled ? size : 0);
  }

  update(): void {
    const { w, side } = this;
    const { fog, id } = side;
    const next = this.next;
    next.fill(0);
    const scale = w.state.ambient.vision;
    for (const u of w.unitList) if (!u.dead && sideOf(u.faction) === id) this.look(u.x, u.y, u.def.vision * scale);
    // Whoever attacks out of the dark gives away its position.
    for (const u of w.unitList) if (!u.dead && foes(id, u) && u.lastAttackTick > w.tick - seconds(1.5)) this.stamp(u.x, u.y, 1.6);
    for (const b of w.buildingList) {
      if (b.dead || sideOf(b.faction) !== id) continue;
      const base = b.complete ? b.def.vision : Math.min(3, b.def.vision);
      this.look(b.x, b.y, b.type === 'lightpost' ? base : base * scale + b.size / 2);
    }
    if (w.reveals.length) {
      w.reveals = w.reveals.filter((r) => r.until > w.tick);
      for (const r of w.reveals) if (r.side === id) this.stamp(r.x, r.y, r.radius);
    }
    let changed = false;
    for (let k = 0; k < fog.length; k++) {
      const v = next[k] ? FOG_VISIBLE : fog[k] === FOG_HIDDEN ? FOG_HIDDEN : FOG_EXPLORED;
      if (v !== fog[k]) {
        fog[k] = v;
        changed = true;
      }
    }
    if (changed) side.fogVersion++;
  }

  /** Between solid walls sight follows the tunnels, a step around each corner at most. */
  private look(x: number, y: number, r: number): void {
    const { w, next, seen, queue } = this;
    if (!w.walled) return this.stamp(x, y, r);
    const { width: W, height: H, surface } = w.terrain;
    const mark = ++this.stampNo;
    const ci = Math.floor(x), cj = Math.floor(y);
    let head = 0, tail = 0, ring = 0;
    queue[tail++] = cj * W + ci;
    seen[cj * W + ci] = mark;
    const rr = r * r;
    for (let end = tail; head < tail && ring <= r + 1; ring++, end = tail) {
      while (head < end) {
        const k = queue[head++];
        next[k] = 1;
        if (surface[k] === TERRAIN_EARTH) continue;
        const i = k % W, j = (k - i) / W;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const a = i + di, b = j + dj;
            if (a < 0 || b < 0 || a >= W || b >= H) continue;
            const n = b * W + a;
            if (seen[n] === mark || sq(a + 0.5 - x) + sq(b + 0.5 - y) > rr) continue;
            seen[n] = mark;
            queue[tail++] = n;
          }
        }
      }
    }
  }

  private stamp(x: number, y: number, r: number): void {
    const { width: W, height: H } = this.w.terrain;
    const next = this.next;
    const y0 = Math.max(0, Math.ceil(y - r - 0.5)), y1 = Math.min(H - 1, Math.floor(y + r - 0.5));
    for (let j = y0; j <= y1; j++) {
      const dy = j + 0.5 - y;
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const x0 = Math.max(0, Math.ceil(x - half - 0.5)), x1 = Math.min(W - 1, Math.floor(x + half - 0.5));
      if (x1 >= x0) next.fill(1, j * W + x0, j * W + x1 + 1);
    }
  }
}

/** Tall grass hides units until an enemy comes close or they open fire. */
export function updateSpotted(w: World): void {
  const { player, tan } = w;
  for (const u of w.unitList) {
    if (u.dead) continue;
    const k = w.nav.tileAt(u.x, u.y);
    let hidden = false;
    if (w.terrain.conceal[k] && !u.def.vehicle && !u.air && u.lastAttackTick < w.tick - seconds(2)) {
      hidden = true;
      const mine = sideOf(u.faction);
      for (const v of w.near(u.x, u.y, SPOT_CONCEALED, near)) {
        if (mine ? foes(u.faction, v) : u.faction === 'ants' ? sideOf(v.faction) : v.faction === 'ants') {
          hidden = false;
          break;
        }
      }
    }
    u.concealed = hidden;
    const side = sideOf(u.faction);
    // Nobody loses sight of their own; neutrals count as the player's.
    u.spotted = !hidden && (side === 'player' || u.faction === 'neutral' || player.fog[k] === FOG_VISIBLE);
    if (tan) u.spottedByTan = !hidden && (side === 'tan' || tan.fog[k] === FOG_VISIBLE);
  }
}
