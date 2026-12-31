import { cos, hypot, sin } from '../shared/dmath';
import type { SimUnit } from './entities';
import type { World } from './world';

export interface Slot {
  x: number;
  y: number;
}

/** Rows from front to back; support walks behind the guns. */
const RANK: Record<string, number> = {
  tank: 0, halftrack: 1, sprayer: 1, trooper: 2, scout: 2, popbot: 2, stickerLayer: 3, worker: 3, truck: 3, dozer: 3, scrapHauler: 3, medic: 4, buggy: 4, lobber: 5, mortar: 6,
};

/**
 * One standing spot per unit around a goal: loose ranks facing the direction of
 * travel, each spot free of obstacles and on the goal's side of any wall.
 * Units keep their left-to-right order, so paths do not cross.
 */
export function assignSlots(w: World, all: readonly SimUnit[], gx: number, gy: number): Map<SimUnit, Slot> {
  const out = new Map<SimUnit, Slot>();
  const flyers = all.filter((u) => u.air);
  if (flyers.length) airSlots(w, flyers, gx, gy, out);
  const units = flyers.length ? all.filter((u) => !u.air) : all;
  if (!units.length) return out;
  const nav = w.nav;
  if (units.length === 1) {
    const u = units[0];
    out.set(u, settleSpot(w, u, gx, gy));
    return out;
  }
  let cx = 0, cy = 0;
  for (const u of units) {
    cx += u.x;
    cy += u.y;
  }
  cx /= units.length;
  cy /= units.length;
  let dx = gx - cx, dy = gy - cy;
  const len = hypot(dx, dy);
  if (len < 0.5) {
    dx = 0;
    dy = -1;
  } else {
    dx /= len;
    dy /= len;
  }
  const rx = -dy, ry = dx;

  const pitch = (u: SimUnit): number => (u.radius > 0.5 ? u.radius * 2 + 0.35 : 1);
  const order = units
    .map((u, i) => ({ u, i, rank: RANK[u.type] ?? 2 }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i);
  const total = order.reduce((s, o) => s + pitch(o.u), 0);
  const rowWidth = Math.max(3, Math.sqrt(total * 1.9));

  // Reachability around the goal, measured with the slimmest body present.
  const profile = (units.find((u) => !(u.profile & 1)) ?? units[0]).profile;
  const goalNode = nav.startNode(profile, gx, gy, 8);
  if (goalNode >= 0) nav.markReach(profile, goalNode, Math.ceil(rowWidth * 1.6 + 6));

  const taken: { x: number; y: number; r: number }[] = [];
  const usable = (u: SimUnit, x: number, y: number): boolean => {
    if (!nav.circleFree(x, y, u.radius + 0.04)) return false;
    const n = nav.nodeAt(profile, x, y);
    if (goalNode >= 0 && nav.reachedIn(n) > hypot(x - gx, y - gy) * 1.7 + 4) return false;
    if (nav.flooded[nav.tileAt(x, y)]) return false;
    for (const t of taken) if (hypot(t.x - x, t.y - y) < t.r + u.radius + 0.12) return false;
    return true;
  };

  const rows: SimUnit[][] = [];
  let row: SimUnit[] = [], width = 0;
  for (const o of order) {
    if (row.length && width + pitch(o.u) > rowWidth) {
      rows.push(row);
      row = [];
      width = 0;
    }
    row.push(o.u);
    width += pitch(o.u);
  }
  rows.push(row);
  const depths = rows.map((r) => Math.max(...r.map(pitch)));
  let back = -depths.reduce((a, b) => a + b, 0) / 2;
  rows.forEach((r, k) => {
    const lateral = new Map(r.map((u) => [u, (u.x - cx) * rx + (u.y - cy) * ry]));
    r.sort((a, b) => lateral.get(a)! - lateral.get(b)! || a.id - b.id);
    let side = -r.reduce((s, u) => s + pitch(u), 0) / 2;
    const depth = back + depths[k] / 2;
    for (const u of r) {
      const s = side + pitch(u) / 2;
      side += pitch(u);
      let spot: Slot = { x: gx + rx * s - dx * depth, y: gy + ry * s - dy * depth };
      if (!usable(u, spot.x, spot.y)) spot = search(u, spot, gx, gy, usable) ?? settleSpot(w, u, gx, gy);
      taken.push({ x: spot.x, y: spot.y, r: u.radius });
      out.set(u, spot);
    }
    back += depths[k];
  });
  return out;
}

/** Flyers spread out in rings around the point, whatever lies below. */
function airSlots(w: World, flyers: readonly SimUnit[], gx: number, gy: number, out: Map<SimUnit, Slot>): void {
  let ring = 0, k = 0;
  for (const u of flyers) {
    const pitch = u.radius * 2 + 0.35;
    const a = ring ? (k / (ring * 6)) * Math.PI * 2 + ring * 0.5 : 0;
    out.set(u, {
      x: Math.max(1.2, Math.min(w.nav.w - 1.2, gx + cos(a) * ring * pitch)),
      y: Math.max(1.2, Math.min(w.nav.h - 1.2, gy + sin(a) * ring * pitch)),
    });
    if (++k >= Math.max(1, ring * 6)) {
      ring++;
      k = 0;
    }
  }
}

/** Nearest usable spot, preferring the unit's ideal place but staying around the goal. */
function search(u: SimUnit, ideal: Slot, gx: number, gy: number, usable: (u: SimUnit, x: number, y: number) => boolean): Slot | null {
  const step = Math.max(0.8, u.radius * 1.4);
  let best: Slot | null = null, bestScore = Infinity;
  for (let ring = 0; ring <= 14; ring++) {
    if (best && ring * step > bestScore) break;
    const count = ring === 0 ? 1 : ring * 6;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ring;
      const x = gx + cos(a) * ring * step, y = gy + sin(a) * ring * step;
      const score = ring * step + hypot(x - ideal.x, y - ideal.y) * 0.35;
      if (score >= bestScore || !usable(u, x, y)) continue;
      bestScore = score;
      best = { x, y };
    }
  }
  return best;
}

/** The point itself when the body fits there, otherwise the closest node centre. */
export function settleSpot(w: World, u: SimUnit, x: number, y: number): Slot {
  const nav = w.nav;
  if (u.air || nav.circleFree(x, y, u.radius + 0.02)) return { x, y };
  const n = nav.startNode(u.profile, x, y, 8);
  return n >= 0 ? { x: nav.nodeX(u.profile, n), y: nav.nodeY(u.profile, n) } : { x: u.x, y: u.y };
}
