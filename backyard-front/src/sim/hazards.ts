import { atan2, cos, hypot, sin } from '../shared/dmath';
import type { HazardDef } from '../shared/mission';
import { TICK_SECONDS, type HazardState, type Vec2 } from '../shared/types';
import { SURFACES } from '../shared/terrain';
import { isToySide, type SimBuilding, type SimUnit } from './entities';
import { turnToward } from './movement';
import { isFighter } from './special';
import { seconds, type World } from './world';

/** Machines from the world of people: the mower and the robot vacuum follow their lane and flatten everything that stands on it. */

export interface SimHazard extends HazardState {
  def: HazardDef;
  /** Tick it sets off, once announced. */
  launch: number;
  /** Tiles travelled. */
  dist: number;
  /** Path length up to each point. */
  legs: number[];
  halted: 'noEscort' | 'jammed' | null;
  clearSince: number;
  lastEvent: number;
}

const DEFAULT_WARNING = 25;
const DEFAULT_WIDTH = 11;
const DEFAULT_LENGTH = 9;
/** Ants this close to the hull are in the works. */
const CLING = 2.2;
const PUSH = 3.4;
const TALL = SURFACES.indexOf('tallgrass');

const near: SimUnit[] = [];

function measure(path: readonly Vec2[]): number[] {
  const legs = [0];
  for (let i = 1; i < path.length; i++) legs.push(legs[i - 1] + hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  return legs;
}

export function createHazard(def: HazardDef): SimHazard {
  const legs = measure(def.path);
  const { x, y } = def.path[0];
  const facing = atan2(def.path[1].y - y, def.path[1].x - x);
  return {
    id: def.id, kind: def.kind ?? 'mower', label: def.label, x, y, prevX: x, prevY: y, facing, prevFacing: facing, width: def.width ?? DEFAULT_WIDTH, length: def.length ?? DEFAULT_LENGTH,
    phase: 'idle', eta: 0, progress: 0, path: def.path, escorted: !!def.escort, def, launch: def.at === undefined ? -1 : seconds(def.at), dist: 0, legs, halted: null, clearSince: 0, lastEvent: -9999,
  };
}

export function startHazard(w: World, id: string): void {
  const h = w.hazards.find((x) => x.id === id);
  if (h?.phase === 'done' && h.def.again && h.path !== h.def.again) {
    h.path = h.def.again;
    h.legs = measure(h.path);
    h.dist = h.progress = 0;
    h.phase = 'idle';
  }
  if (h && h.phase === 'idle') h.launch = w.tick + seconds(h.def.warning ?? DEFAULT_WARNING);
}

/** Signed distances from the middle: forward along the machine, and to its right. */
function local(h: HazardState, x: number, y: number): { along: number; across: number } {
  const c = cos(h.facing), s = sin(h.facing);
  const dx = x - h.x, dy = y - h.y;
  return { along: dx * c + dy * s, across: dy * c - dx * s };
}

/** Distance from a point to the outline of the machine, 0 underneath it. */
export function hazardDistance(h: HazardState, x: number, y: number): number {
  if (h.kind === 'vacuum') return Math.max(0, hypot(x - h.x, y - h.y) - h.width / 2);
  const p = local(h, x, y);
  return hypot(Math.max(0, Math.abs(p.along) - h.length / 2), Math.max(0, Math.abs(p.across) - h.width / 2));
}

/** A place right beside the hull, on whichever side the point already is. */
export function hazardFlank(h: HazardState, x: number, y: number): Vec2 {
  const p = local(h, x, y);
  const along = Math.max(-h.length * 0.38, Math.min(h.length * 0.3, p.along));
  const across = (p.across < 0 ? -1 : 1) * (h.width / 2 + 0.9);
  const c = cos(h.facing), s = sin(h.facing);
  return { x: h.x + along * c - across * s, y: h.y + along * s + across * c };
}

/** Is this on the way of a machine that spares our structures? It still needs the room. */
export function onRoute(w: World, x: number, y: number): boolean {
  for (const h of w.hazards) {
    if (!h.escorted || h.phase === 'done') continue;
    for (let i = 1; i < h.path.length; i++) {
      const a = h.path[i - 1], b = h.path[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      if (hypot(x - a.x - dx * t, y - a.y - dy * t) < h.width / 2 + 0.6) return true;
    }
  }
  return false;
}

export function updateHazards(w: World): void {
  for (const h of w.hazards) {
    h.prevX = h.x;
    h.prevY = h.y;
    h.prevFacing = h.facing;
    // Nobody stands inside a vacuum in its dock, before or after its round.
    if (h.kind === 'vacuum' && h.phase !== 'running') standClear(w, h);
    if (h.phase === 'done') continue;
    if (h.phase === 'idle') {
      if (h.launch < 0 || w.tick < h.launch - seconds(h.def.warning ?? DEFAULT_WARNING)) continue;
      h.phase = 'warning';
      h.eta = Math.max(0, (h.launch - w.tick) * TICK_SECONDS);
      if (h.eta > 0) w.emit({ type: 'hazardWarning', hazard: h.id, label: h.label, eta: h.eta, x: h.x, y: h.y });
    }
    if (h.phase === 'warning') {
      h.eta = Math.max(0, (h.launch - w.tick) * TICK_SECONDS);
      if (w.tick < h.launch) continue;
      h.phase = 'running';
      h.clearSince = w.tick;
      w.emit({ type: 'hazardStarted', hazard: h.id, label: h.label, x: h.x, y: h.y });
    }
    if (h.def.escort) checkEscort(w, h);
    if (h.phase === 'running') advance(w, h);
    if (h.escorted) standClear(w, h);
  }
}

function checkEscort(w: World, h: SimHazard): void {
  const { radius, jam } = h.def.escort!;
  let clinging = 0, escort = false;
  for (const u of w.near(h.x, h.y, Math.max(radius, h.length) + 3, near)) {
    if (u.air || u.stranded || u.asleep || u.fallen > 0) continue;
    const d = hazardDistance(h, u.x, u.y);
    if (u.faction === 'ants') clinging += d < CLING ? 1 : 0;
    else if (u.faction === 'player' && isFighter(u) && hypot(u.x - h.x, u.y - h.y) <= radius) escort = true;
  }
  const reason = clinging >= jam ? 'jammed' : escort ? null : 'noEscort';
  if (reason) {
    h.clearSince = w.tick;
    if (h.phase === 'running') h.phase = 'halted';
    if (reason !== h.halted && w.tick - h.lastEvent > seconds(6)) {
      h.lastEvent = w.tick;
      h.halted = reason;
      w.emit({ type: 'hazardHalted', hazard: h.id, reason, x: h.x, y: h.y });
    }
  } else if (h.phase === 'halted' && w.tick - h.clearSince > seconds(0.8)) {
    h.phase = 'running';
    if (h.halted) w.emit({ type: 'hazardResumed', hazard: h.id });
    h.halted = null;
  }
}

function advance(w: World, h: SimHazard): void {
  const { legs, def, path } = h;
  const total = legs[legs.length - 1];
  h.dist = Math.min(total, h.dist + def.speed * TICK_SECONDS);
  h.progress = total ? h.dist / total : 1;
  let i = 1;
  while (i < legs.length - 1 && legs[i] < h.dist) i++;
  const a = path[i - 1], b = path[i];
  const t = legs[i] > legs[i - 1] ? (h.dist - legs[i - 1]) / (legs[i] - legs[i - 1]) : 1;
  h.x = a.x + (b.x - a.x) * t;
  h.y = a.y + (b.y - a.y) * t;
  h.facing = turnToward(h.facing, atan2(b.y - a.y, b.x - a.x), (h.escorted ? 0.5 : 3) * TICK_SECONDS);
  flatten(w, h);
  if (h.dist >= total) {
    h.phase = 'done';
    w.emit({ type: 'hazardDone', hazard: h.id, x: h.x, y: h.y });
  }
}

function flatten(w: World, h: SimHazard): void {
  const spared = (f: SimUnit['faction']) => h.escorted && f !== 'ants';
  const reach = hypot(h.width, h.length) / 2;
  for (const u of [...w.near(h.x, h.y, reach + 1, near)]) {
    if (u.air || spared(u.faction) || hazardDistance(h, u.x, u.y) > u.radius * 0.4) continue;
    w.emit({ type: 'crushed', unit: u.type, faction: u.faction, x: u.x, y: u.y });
    w.killUnit(u);
  }
  for (const b of w.buildingList) {
    if (b.dead || spared(b.faction) || !covers(w, h, b)) continue;
    w.emit({ type: 'crushed', unit: null, faction: b.faction, x: b.x, y: b.y });
    w.killBuilding(b);
  }
  if (!h.escorted) for (const n of [...w.nodes.values()]) if (hazardDistance(h, n.x, n.y) === 0) w.removeNode(n);
  for (const p of [...w.pads.values()]) if (hazardDistance(h, p.x, p.y) === 0) p.left = 0;
  for (const m of [...w.mines.values()]) if (hazardDistance(h, m.x, m.y) === 0) w.mines.delete(m.id);
  mow(w, h, reach);
}

const covers = (w: World, h: SimHazard, b: SimBuilding): boolean => {
  if (hypot(b.x - h.x, b.y - h.y) > h.length + h.width) return false;
  const { width } = w.terrain;
  return b.tiles.some((k) => hazardDistance(h, (k % width) + 0.5, Math.floor(k / width) + 0.5) < 0.3);
};

/** Nothing hides in a mown lane. */
function mow(w: World, h: SimHazard, reach: number): void {
  const { width, height, conceal, speed, surface } = w.terrain;
  const { mown } = w.state;
  let changed = false;
  for (let j = Math.max(0, Math.floor(h.y - reach)); j <= Math.min(height - 1, Math.floor(h.y + reach)); j++) {
    for (let i = Math.max(0, Math.floor(h.x - reach)); i <= Math.min(width - 1, Math.floor(h.x + reach)); i++) {
      const k = j * width + i;
      if (mown[k] || hazardDistance(h, i + 0.5, j + 0.5) > 0) continue;
      mown[k] = 1;
      conceal[k] = 0;
      if (surface[k] === TALL) speed[k] = 1;
      changed = true;
    }
  }
  if (changed) w.state.mownVersion++;
}

/** Out of a round machine, and along its rim for whoever wants to get past. */
function goAround(w: World, h: SimHazard, u: SimUnit, step: number): void {
  const d = hypot(u.x - h.x, u.y - h.y), gap = h.width / 2 + u.radius - d;
  if (gap <= 0) return;
  const nx = d > 0.01 ? (u.x - h.x) / d : 0, ny = d > 0.01 ? (u.y - h.y) / d : 1;
  const m = Math.min(step, gap);
  let dx = nx * m, dy = ny * m;
  const fx = cos(u.facing), fy = sin(u.facing);
  if (u.moving && fx * nx + fy * ny < 0) {
    const along = fy * nx - fx * ny;
    const k = Math.abs(along) < 0.05 ? (u.id % 2 ? 1 : -1) : along < 0 ? -1 : 1;
    dx -= ny * k * step;
    dy += nx * k * step;
  }
  if (!w.nav.circleFree(u.x + dx, u.y + dy, u.radius * 0.98)) return;
  u.x += dx;
  u.y += dy;
}

/** Friends step aside for a machine that is on their side, and nobody stands inside it. */
function standClear(w: World, h: SimHazard): void {
  if (h.phase === 'done' && h.kind !== 'vacuum') return;
  const step = PUSH * TICK_SECONDS;
  for (const u of w.near(h.x, h.y, hypot(h.width, h.length) / 2 + 1, near)) {
    if (u.air || u.dead || (u.faction === 'ants' && h.phase === 'running')) continue;
    if (h.kind === 'vacuum') {
      goAround(w, h, u, step);
      continue;
    }
    const p = local(h, u.x, u.y);
    const gapAcross = h.width / 2 + u.radius - Math.abs(p.across), gapAlong = h.length / 2 + u.radius - Math.abs(p.along);
    if (gapAcross <= 0 || gapAlong <= 0) continue;
    // Out by the shorter way, but never straight ahead of a moving machine.
    const side = gapAcross <= gapAlong || (p.along > 0 && h.phase === 'running');
    const c = cos(h.facing), s = sin(h.facing);
    const k = side ? (p.across < 0 ? -1 : 1) : p.along < 0 ? -1 : 1;
    const dx = side ? -s * k : c * k, dy = side ? c * k : s * k;
    const m = Math.min(step, side ? gapAcross : gapAlong);
    if (!w.nav.circleFree(u.x + dx * m, u.y + dy * m, u.radius * 0.98)) continue;
    u.x += dx * m;
    u.y += dy * m;
    if (isToySide(u.faction) && !u.moving) {
      u.anchorX = u.x;
      u.anchorY = u.y;
    }
  }
}
