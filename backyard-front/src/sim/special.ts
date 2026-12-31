import { cos, hypot, sin } from '../shared/dmath';
import { SUPPORTS, SUPPORT_DEFS, buildingWeapon } from '../shared/catalog';
import { TICK_SECONDS, isRival, type Faction, type SideId } from '../shared/types';
import { applyDamage, foes, fireInPassing, hostile, slowDown, spottedBy } from './combat';
import { isPlayerSide, isUp, sameSide, sideOf, type SimUnit } from './entities';
import { settleSpot } from './formation';
import { knowsMine } from './mines';
import { goPoint, halt } from './movement';
import { seconds, type World } from './world';

/** Mission mechanics: zones, stranded soldiers, convoys, sticker pads, the Queen, support calls, rising water. */

const near: SimUnit[] = [];

/** Takes and contests ground. Nothing that only flies by does, and neither do working vehicles. */
export const isFighter = (u: SimUnit): boolean => !u.def.civilian && !u.air;

// --- zones ---------------------------------------------------------------------

export function updateZones(w: World): void {
  if (w.tick % 2) return;
  const dt = TICK_SECONDS * 2;
  for (const z of w.zones.values()) {
    const inside = new Set<SideId | 'ants'>();
    for (const u of w.near(z.x, z.y, z.radius, near)) {
      if (u.stranded || !isFighter(u) || !isUp(u)) continue;
      const who = u.faction === 'ants' ? 'ants' : sideOf(u.faction);
      if (who) inside.add(who);
    }
    z.contested = inside.size > 1;
    if (!z.capturable || z.contested) continue;
    // Where other armies take part, zones are between the armies and the ants only get in the way.
    const taker = [...inside].find((who) => who !== 'ants' || !w.rivals.length);
    const theirs = z.owner !== 'player' && z.owner !== 'neutral';
    const step = dt / Math.max(0.5, w.zoneDefs.get(z.id)?.captureTime ?? 8);
    if (taker === 'player') z.control = Math.min(1, z.control + step);
    // What a third army holds has to be nobody's first.
    else if (taker && theirs && z.owner !== taker) z.control = Math.min(0, z.control + step);
    else if (taker) z.control = Math.max(-1, z.control - step);
    else {
      // Left alone, the meter slides back to whoever holds the place.
      const rest = z.owner === 'player' ? 1 : theirs ? -1 : 0;
      z.control += Math.max(-step * 0.5, Math.min(step * 0.5, rest - z.control));
    }
    let owner = z.owner;
    if (z.control >= 1) owner = 'player';
    else if (z.control <= -1) owner = theirs ? z.owner : (taker ?? z.owner);
    else if ((z.owner === 'player' && z.control <= 0) || (theirs && z.control >= 0)) owner = 'neutral';
    if (owner !== z.owner) {
      z.owner = owner;
      w.emit({ type: 'zoneCaptured', zone: z.id, owner });
    }
  }
  for (const z of w.zones.values()) {
    const supply = w.zoneDefs.get(z.id)?.supply;
    if (!supply || w.tick % seconds(supply.every)) continue;
    const side = w.side(z.owner);
    if (!side) continue;
    side.economy.plastic += supply.plastic;
    w.emit({ type: 'zoneSupply', zone: z.id, faction: side.id, plastic: supply.plastic, x: z.x, y: z.y });
  }
}

// --- stranded soldiers -------------------------------------------------------------

const RESCUE_RANGE = 3.5;

export function updateStranded(w: World): void {
  if (w.tick % 4) return;
  for (const u of w.unitList) {
    if (u.dead || !u.stranded) continue;
    if (w.near(u.x, u.y, RESCUE_RANGE, near).some((v) => v.faction === 'player' && !v.stranded && !v.air)) rescue(w, u);
  }
}

function rescue(w: World, u: SimUnit): void {
  u.stranded = false;
  u.faction = 'player';
  u.activity = 'idle';
  u.anchorX = u.x;
  u.anchorY = u.y;
  w.emit({ type: 'unitRescued', id: u.id, unit: u.type, tag: u.tag, x: u.x, y: u.y });
}

export function convertTag(w: World, tag: string, faction: Faction): void {
  for (const u of w.unitList) {
    if (u.dead || u.tag !== tag || u.faction === faction) continue;
    if (u.stranded && faction === 'player') {
      rescue(w, u);
      continue;
    }
    u.faction = faction;
    u.stranded = false;
    u.convoy = null;
    u.orders = [];
    u.target = null;
    u.profile = w.profileFor(u.type, faction);
    u.ant = faction === 'ants' ? { ...w.newBrain(u.x, u.y), role: 'guard' } : null;
    u.activity = 'idle';
    u.anchorX = u.x;
    u.anchorY = u.y;
    halt(u);
  }
  for (const b of w.buildingList) {
    if (b.dead || b.tag !== tag || b.faction === faction) continue;
    b.faction = faction;
    b.target = null;
    b.queue.length = 0;
  }
}

// --- convoys -------------------------------------------------------------------------

export function convoyTick(w: World, u: SimUnit): void {
  const c = u.convoy!;
  if (u.def.weapon) fireInPassing(w, u, true);
  if (c.arrived) {
    if (u.moving) halt(u);
    u.activity = 'idle';
    return;
  }
  const { path } = c.def;
  if ((w.tick + u.id) % 5 === 0) checkEscort(w, u);
  const last = c.leg >= path.length - 1;
  const p = path[Math.min(c.leg, path.length - 1)];
  const d = hypot(p.x - u.x, p.y - u.y);
  if (last && (d < 0.7 || (d < 7 && behindArrived(w, u)) || (d < 2.5 && u.stuck >= 2))) {
    c.arrived = true;
    u.orders = [];
    halt(u);
    u.activity = 'idle';
    w.emit({ type: 'convoyArrived', id: u.id, tag: u.tag });
    // Theirs drive on, out of our reach.
    if (isRival(u.faction)) w.leave(u);
    return;
  }
  if (!last && d < 1.2) {
    c.leg++;
    return;
  }
  if (c.halted || roadBlocked(w, u)) {
    halt(u);
    u.activity = 'idle';
    return;
  }
  const spot = settleSpot(w, u, p.x, p.y);
  goPoint(w, u, spot.x, spot.y);
  u.activity = 'moving';
  // A waypoint inside an obstacle must not hold up the whole column.
  if (!last && (hypot(spot.x - u.x, spot.y - u.y) < 0.8 || (u.stuck >= 3 && d < 4))) c.leg++;
}

function checkEscort(w: World, u: SimUnit): void {
  const c = u.convoy!;
  const escort = c.def.escortRadius ?? 7, danger = c.def.haltRadius ?? 5;
  let reason: 'noEscort' | 'enemies' | 'mines' | null = null;
  if (danger > 0 && (w.near(u.x, u.y, danger, near).some((v) => hostile(u, v) && spottedBy(u.faction, v) && isUp(v)) || underGuns(w, u, danger))) reason = 'enemies';
  else if (escort > 0 && !led(w, u) && !w.near(u.x, u.y, escort, near).some((v) => v.faction === 'player' && isFighter(v) && !v.stranded && (!c.def.column || (v.def.weapon && !behind(u, v))))) reason = 'noEscort';
  if (!reason && minesAhead(w, u)) reason = 'mines';
  if (reason) {
    c.clearSince = w.tick;
    if (!c.halted) {
      c.halted = true;
      if (!isRival(u.faction) && w.tick - c.lastEvent > seconds(6)) {
        c.lastEvent = w.tick;
        c.announced = true;
        w.emit({ type: 'convoyHalted', id: u.id, reason });
      }
    }
  } else if (c.halted && w.tick - c.clearSince > seconds(0.8)) {
    c.halted = false;
    if (c.announced) {
      c.announced = false;
      w.emit({ type: 'convoyResumed', id: u.id });
    }
  }
}

/** A column lets its escort go first. */
const behind = (u: SimUnit, v: SimUnit): boolean => (v.x - u.x) * cos(u.facing) + (v.y - u.y) * sin(u.facing) < 0.5;

/** A finished gun position of another army covers this stretch of road. */
function underGuns(w: World, u: SimUnit, reach: number): boolean {
  for (const b of w.buildings.values()) if (isRival(b.faction) && b.complete && !b.dead && buildingWeapon(b) && hypot(b.x - u.x, b.y - u.y) < reach + b.size / 2) return true;
  return false;
}

/** Somebody of the same column drives a little way ahead. */
const led = (w: World, u: SimUnit): boolean =>
  !!u.convoy!.def.column && w.near(u.x, u.y, 10, near).some((v) => v !== u && v.convoy && v.tag === u.tag && !v.convoy.arrived && aheadOf(v, u));

/** Drivers do not roll over a mine that somebody has already found. */
function minesAhead(w: World, u: SimUnit): boolean {
  for (const m of w.mines.values()) {
    if (sideOf(u.faction) === m.faction || !knowsMine(u.faction, m)) continue;
    const dx = m.x - u.x, dy = m.y - u.y;
    const ahead = dx * cos(u.facing) + dy * sin(u.facing);
    if (ahead > -0.5 && ahead < 6 && Math.abs(-dx * sin(u.facing) + dy * cos(u.facing)) < u.radius + 1.6) return true;
  }
  return false;
}

/** Stop for ants on the road and for the truck in front. */
function roadBlocked(w: World, u: SimUnit): boolean {
  for (const v of w.near(u.x, u.y, u.radius + 2.2, near)) {
    if (v === u || v.air) continue;
    const dx = v.x - u.x, dy = v.y - u.y;
    const ahead = dx * cos(u.facing) + dy * sin(u.facing);
    const side = Math.abs(-dx * sin(u.facing) + dy * cos(u.facing));
    if (ahead <= 0 || side > u.radius + v.radius) continue;
    const gap = hypot(dx, dy) - u.radius - v.radius;
    if (hostile(u, v) && gap < 0.35) return true;
    if (v.convoy && gap < 0.7 && aheadOf(v, u)) return true;
  }
  return false;
}

function aheadOf(v: SimUnit, u: SimUnit): boolean {
  const a = v.convoy!, b = u.convoy!;
  if (a.arrived !== b.arrived) return a.arrived;
  if (a.leg !== b.leg) return a.leg > b.leg;
  const p = b.def.path[Math.min(b.leg, b.def.path.length - 1)];
  const dv = hypot(p.x - v.x, p.y - v.y), du = hypot(p.x - u.x, p.y - u.y);
  return dv < du || (dv === du && v.id < u.id);
}

/** The end of the road is taken by a truck that got there first: park behind it. */
function behindArrived(w: World, u: SimUnit): boolean {
  return w.near(u.x, u.y, u.radius + 2.2, near).some((v) => v !== u && v.convoy?.arrived && hypot(v.x - u.x, v.y - u.y) < u.radius + v.radius + 0.9);
}

// --- sticker pads ------------------------------------------------------------------------

const PAD_TICKS = 2;

export function layPad(w: World, u: SimUnit, x: number, y: number): void {
  const def = u.def.pads!;
  const id = w.newId();
  w.pads.set(id, { id, faction: u.faction, x, y, radius: def.radius, left: def.catches, max: def.catches, expires: def.life, slow: def.slow, caught: new Set(), until: w.tick + seconds(def.life) });
  w.emit({ type: 'padPlaced', id, x, y });
}

/** Every ant gets stuck once per pad and takes a bit of the glue with it. */
export function updatePads(w: World): void {
  if (!w.pads.size || w.tick % PAD_TICKS) return;
  for (const p of w.pads.values()) {
    p.expires = Math.max(0, (p.until - w.tick) * TICK_SECONDS);
    for (const v of w.near(p.x, p.y, p.radius, near)) {
      if (!foes(p.faction, v) || v.air || p.caught.has(v.id) || p.left <= 0) continue;
      p.caught.add(v.id);
      p.left--;
      slowDown(w, v, p.slow);
    }
    if (p.left > 0 && w.tick < p.until) continue;
    w.pads.delete(p.id);
    w.emit({ type: 'padSpent', id: p.id, x: p.x, y: p.y });
  }
}

// --- the Ant Queen ---------------------------------------------------------------------------

const AURA_TICKS = 5;
const court: SimUnit[] = [];

/** Every defender near her is tougher and meaner, until the player owns the entrance. */
export function updateAuras(w: World): void {
  if (w.tick % AURA_TICKS) return;
  updateRally(w);
  let any = false;
  for (const u of w.unitList) {
    if (u.dead || !u.aura) continue;
    any = true;
    const zone = u.aura.zone ? w.zones.get(u.aura.zone) : undefined;
    if (zone?.owner === 'player') {
      u.aura = null;
      w.emit({ type: 'auraEnded', id: u.id, x: u.x, y: u.y });
    }
  }
  if (!any) return;
  for (const u of w.unitList) u.empowered = false;
  for (const q of w.unitList) {
    if (q.dead || !q.aura) continue;
    const { radius, regen } = q.def.aura!;
    for (const v of w.near(q.x, q.y, radius, court)) {
      if (v.faction !== q.faction || v === q) continue;
      v.empowered = true;
      if (v.hp < v.maxHp) v.hp = Math.min(v.maxHp, v.hp + regen * AURA_TICKS * TICK_SECONDS);
    }
  }
}

/** Soldiers close to their Sergeant hit harder. */
function updateRally(w: World): void {
  const had = w.leaders;
  w.leaders = w.unitList.some((u) => !u.dead && u.def.rally && !u.stranded);
  if (!w.leaders && !had) return;
  for (const u of w.unitList) u.rallied = false;
  for (const q of w.unitList) {
    if (q.dead || !q.def.rally || q.stranded) continue;
    for (const v of w.near(q.x, q.y, q.def.rally.radius, court)) if (v !== q && sameSide(q, v) && !v.def.vehicle) v.rallied = true;
  }
}

// --- support calls -----------------------------------------------------------------------------

export function updateSupport(w: World): void {
  for (const { support } of w.sides) for (const id of SUPPORTS) if (support[id] > 0) support[id] = Math.max(0, support[id] - TICK_SECONDS);
  if (!w.deliveries.length) return;
  for (const d of w.deliveries) {
    if (d.tick > w.tick) continue;
    const def = SUPPORT_DEFS[d.support];
    const side = w.side(d.side)!;
    side.economy.plastic += def.plastic ?? 0;
    if (def.reveal) w.reveals.push({ x: d.x, y: d.y, radius: def.reveal.radius, until: w.tick + seconds(def.reveal.seconds), light: true, side: d.side });
    w.emit({ type: 'supportArrived', support: d.support, faction: d.side, x: d.x, y: d.y });
  }
  w.deliveries = w.deliveries.filter((d) => d.tick > w.tick);
}

// --- armies that are out ---------------------------------------------------------------------

/** Tiles per second at which an army falls apart around its last Command Post. */
const RUIN_SPEED = 11;

export function updateRuins(w: World): void {
  for (const r of w.ruins) {
    const reach = (w.tick - r.since) * TICK_SECONDS * RUIN_SPEED;
    const caught = (e: { faction: Faction; x: number; y: number }) => e.faction === r.side && hypot(e.x - r.x, e.y - r.y) <= reach;
    for (const b of w.buildingList) if (caught(b)) w.killBuilding(b);
    for (const u of w.unitList) if (caught(u)) w.leave(u);
    for (const m of w.mines.values()) if (caught(m)) w.mines.delete(m.id);
  }
}

// --- water --------------------------------------------------------------------------------

const UNIT_DROWN = 4;
const BUILDING_SOAK = 0.025;

export class Water {
  private from = 0;
  private to = 0;
  private start = 0;
  private end = -1;
  private readonly ground: Float32Array;
  private readonly lowest: number;
  private readonly next: Uint8Array;
  private any = false;

  constructor(private readonly w: World) {
    const { elevation: e, width: W, height: H } = w.terrain;
    this.ground = new Float32Array(W * H);
    let min = Infinity;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * (W + 1) + i;
        const z = (e[k] + e[k + 1] + e[k + W + 1] + e[k + W + 2]) / 4;
        this.ground[j * W + i] = z;
        if (z < min) min = z;
      }
    }
    this.lowest = min;
    this.next = new Uint8Array(W * H);
  }

  set(level: number, secs: number): void {
    const { w } = this;
    const floor = this.lowest - 0.05;
    this.from = Number.isFinite(w.state.waterLevel) ? w.state.waterLevel : floor;
    this.to = Number.isFinite(level) ? Math.max(floor, level) : floor;
    this.start = w.tick;
    this.end = w.tick + Math.max(1, seconds(secs));
  }

  update(): void {
    const { w } = this;
    if (this.end >= 0) {
      const t = Math.min(1, (w.tick - this.start) / (this.end - this.start));
      w.state.waterLevel = this.from + (this.to - this.from) * t;
      const done = t >= 1;
      // Path costs change with every flooded tile, so refresh in steps.
      if (done || w.tick % 20 === 0) this.flood();
      if (done) {
        this.end = -1;
        if (this.to < this.lowest) w.state.waterLevel = -Infinity;
      }
    }
    if (this.any && w.tick % 10 === 0) this.soak(0.5);
  }

  private flood(): void {
    const { w, ground, next } = this;
    const level = w.state.waterLevel;
    let changed = false;
    this.any = false;
    for (let k = 0; k < next.length; k++) {
      next[k] = ground[k] < level ? 1 : 0;
      if (next[k]) this.any = true;
      if (next[k] !== w.nav.flooded[k]) changed = true;
    }
    if (!changed) return;
    w.nav.setFlooded(next);
    this.refreshObjects();
  }

  /** Also called when structures appear while the ground is already wet. */
  refreshObjects(): void {
    const { w } = this;
    const { flooded } = w.nav;
    for (const b of w.buildingList) b.flooded = this.any && b.tiles.reduce((s, k) => s + flooded[k], 0) * 2 >= b.tiles.length;
    for (const n of w.nodes.values()) n.flooded = this.any && flooded[w.nav.tileAt(n.x, n.y)] === 1;
  }

  private soak(dt: number): void {
    const { w } = this;
    for (const u of w.unitList) if (!u.dead && !u.air && w.nav.flooded[w.nav.tileAt(u.x, u.y)]) applyDamage(w, u, UNIT_DROWN * dt);
    for (const b of w.buildingList) if (!b.dead && b.flooded) applyDamage(w, b, b.maxHp * BUILDING_SOAK * dt);
  }
}
