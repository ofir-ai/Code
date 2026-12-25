import { atan2, cos, hypot, root, sin } from '../shared/dmath';
import { MAX_QUEUE, UNIT_DEFS, UPGRADE_DEFS, buildingWeapon } from '../shared/catalog';
import { FOG_HIDDEN, TICK_SECONDS, type UnitType } from '../shared/types';
import { edgeDistance, isArmed, rectDistance, sameSide, sideOf, type NodeSlot, type SimBuilding, type SimNode, type SimUnit } from './entities';
import { buildingField, goBuilding, goNode, goPoint, goUnit, halt } from './movement';
import type { Side, World } from './world';

export const NODE_SEARCH = 18;
const REPAIR_COST = 0.3;

// --- gathering --------------------------------------------------------------

function layoutSlots(w: World, n: SimNode): void {
  const version = w.nav.blockVersion * 65536 + w.nav.openVersion;
  if (n.slotsVersion === version && n.slots.length) return;
  n.slotsVersion = version;
  const count = n.radius >= 1.5 ? 8 : 6;
  if (!n.slots.length) for (let k = 0; k < count; k++) n.slots.push({ x: n.x, y: n.y, usable: false, holder: 0 });
  n.slots.forEach((s, k) => {
    const a = (k / count) * Math.PI * 2 + 0.4;
    s.usable = false;
    for (const extra of n.type === 'crumbs' ? [-0.3, 0.3] : [0.45, 0.75, 1.05]) {
      const x = n.x + cos(a) * (n.radius + extra), y = n.y + sin(a) * (n.radius + extra);
      if (!w.nav.circleFree(x, y, 0.36)) continue;
      s.x = x;
      s.y = y;
      s.usable = true;
      break;
    }
  });
}

/** Room for wide gatherers: fewer places, farther out. */
function layoutBays(w: World, n: SimNode): void {
  const version = w.nav.blockVersion * 65536 + w.nav.openVersion;
  if (n.baysVersion === version && n.bays.length) return;
  n.baysVersion = version;
  const count = n.radius >= 1.5 ? 5 : 4;
  if (!n.bays.length) for (let k = 0; k < count; k++) n.bays.push({ x: n.x, y: n.y, usable: false, holder: 0 });
  n.bays.forEach((s, k) => {
    s.usable = false;
    for (const turn of [0, 0.35, -0.35]) {
      const a = (k / count) * Math.PI * 2 + 0.7 + turn;
      for (const extra of [0.95, 1.3, 1.7]) {
        const x = n.x + cos(a) * (n.radius + extra), y = n.y + sin(a) * (n.radius + extra);
        if (!w.nav.circleFree(x, y, 0.84)) continue;
        s.x = x;
        s.y = y;
        s.usable = true;
        return;
      }
    }
  });
}

/** The places at a pile that fit this body. */
function seats(w: World, u: SimUnit, n: SimNode): NodeSlot[] {
  if (u.radius <= 0.5) {
    layoutSlots(w, n);
    return n.slots;
  }
  layoutBays(w, n);
  return n.bays;
}

export function releaseSlot(w: World, u: SimUnit): void {
  if (u.slotNode) {
    const n = w.nodes.get(u.slotNode);
    const list = n && (u.radius > 0.5 ? n.bays : n.slots);
    if (list && u.slot >= 0 && list[u.slot]?.holder === u.id) list[u.slot].holder = 0;
  }
  u.slotNode = 0;
  u.slot = -1;
}

function reserveSlot(w: World, u: SimUnit, n: SimNode): boolean {
  const list = seats(w, u, n);
  if (u.slotNode === n.id && u.slot >= 0 && list[u.slot].usable) return true;
  releaseSlot(w, u);
  const comp = w.nav.component(u.profile, startOf(w, u));
  let best = -1, bestD = Infinity;
  list.forEach((s, k) => {
    if (!s.usable) return;
    if (s.holder) {
      const h = w.units.get(s.holder);
      if (h && !h.dead && h.slotNode === n.id && h.slot === k) return;
      s.holder = 0;
    }
    if (w.nav.component(u.profile, w.nav.nodeAt(u.profile, s.x, s.y)) !== comp) return;
    const d = hypot(s.x - u.x, s.y - u.y);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  });
  if (best < 0) return false;
  list[best].holder = u.id;
  u.slotNode = n.id;
  u.slot = best;
  return true;
}

function startOf(w: World, u: SimUnit): number {
  return Math.max(0, w.nav.startNode(u.profile, u.x, u.y));
}

/** Can this body walk up to the pile at all? */
export function nodeReachable(w: World, u: SimUnit, n: SimNode): boolean {
  const list = seats(w, u, n);
  const comp = w.nav.component(u.profile, startOf(w, u));
  return list.some((s) => s.usable && w.nav.component(u.profile, w.nav.nodeAt(u.profile, s.x, s.y)) === comp);
}

export function freeSlots(w: World, u: SimUnit, n: SimNode): number {
  return seats(w, u, n).filter((s) => {
    if (!s.usable) return false;
    const h = s.holder ? w.units.get(s.holder) : null;
    return !h || h.dead || h.slotNode !== n.id;
  }).length;
}

export function findNode(w: World, u: SimUnit, resource: string, x: number, y: number, radius: number, needFree: boolean, except = 0): SimNode | null {
  let best: SimNode | null = null, bestD = radius;
  const side = u.faction === 'ally' ? null : w.side(u.faction);
  for (const n of w.nodes.values()) {
    if (n.id === except || n.resource !== resource || n.amount <= 0 || n.flooded) continue;
    const d = hypot(n.x - x, n.y - y);
    if (d >= bestD) continue;
    if (side && w.fogAt(side, n.x, n.y) === FOG_HIDDEN) continue;
    if (needFree && freeSlots(w, u, n) === 0) continue;
    if (!nodeReachable(w, u, n)) continue;
    best = n;
    bestD = d;
  }
  return best;
}

/** Wide bodies cannot tuck themselves into a corner, so they reach a little farther. */
const arm = (u: SimUnit, base: number): number => u.radius + (u.profile & 1 ? Math.max(base, 0.68) : base);

export type WorkResult = 'working' | 'done' | 'noNode' | 'noDepot';

function usableDepot(u: SimUnit, b: SimBuilding): boolean {
  if (b.dead || !b.complete || b.flooded || !b.def.dropOff) return false;
  return sideOf(u.faction) ? sameSide(u, b) : b.faction === u.faction;
}

/** Drop-off with the shortest walk; straight-line distance only while paths are being computed. */
export function bestDepot(w: World, u: SimUnit): SimBuilding | null {
  let best: SimBuilding | null = null, bestD = Infinity;
  for (const b of w.buildingList) {
    if (!usableDepot(u, b)) continue;
    const straight = rectDistance(u.x, u.y, b.tx, b.ty, b.size);
    if (straight >= bestD) continue;
    const walk = w.nav.distance(buildingField(w, u.profile, b), u.x, u.y);
    if (walk === Infinity) continue;
    const d = walk ?? straight * 1.4;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** Carry cargo to a drop-off. 'done' once unloaded. */
export function deliver(w: World, u: SimUnit, only = 0): WorkResult {
  const cargo = u.carrying;
  if (!cargo || cargo.amount <= 0) {
    u.carrying = null;
    return 'done';
  }
  let depot = w.buildings.get(only || u.depotId) ?? null;
  if (!depot || !usableDepot(u, depot) || (!only && w.tick % 40 === u.id % 40)) depot = only && depot && usableDepot(u, depot) ? depot : bestDepot(w, u);
  if (!depot) {
    halt(u);
    u.activity = 'idle';
    return 'noDepot';
  }
  u.depotId = depot.id;
  if (rectDistance(u.x, u.y, depot.tx, depot.ty, depot.size) > arm(u, 0.45)) {
    u.activity = 'returning';
    u.workTimer = 0;
    goBuilding(w, u, depot);
    if (u.pathState === 'unreachable') {
      u.depotId = 0;
      return 'noDepot';
    }
    return 'working';
  }
  halt(u);
  u.lookAt = atan2(depot.y - u.y, depot.x - u.x);
  u.workTimer += TICK_SECONDS;
  if (u.workTimer < (u.def.vehicle ? 0.9 : 0.35)) return 'working';
  u.workTimer = 0;
  u.carrying = null;
  const e = w.side(u.faction)?.economy;
  if (e) {
    if (cargo.resource === 'plastic') {
      e.plastic += cargo.amount;
      e.plasticDelivered += cargo.amount;
    } else if (cargo.resource === 'power') {
      e.power += cargo.amount;
      e.powerDelivered += cargo.amount;
    }
  }
  w.emit({ type: 'resourceDelivered', worker: u.id, faction: u.faction, depot: depot.id, resource: cargo.resource, amount: cargo.amount, x: u.x, y: u.y });
  return 'done';
}

/** One tick of the gather loop at a node. 'done' = cargo is full or the pile ran out with cargo in hand. */
export function harvest(w: World, u: SimUnit, n: SimNode): WorkResult {
  const capacity = u.def.carry ?? 0;
  if (u.carrying && u.carrying.amount >= capacity) {
    releaseSlot(w, u);
    return 'done';
  }
  if (!reserveSlot(w, u, n)) {
    // Queue up nearby until a place opens.
    const d = hypot(n.x - u.x, n.y - u.y);
    if (d > n.radius + 3 + (u.radius > 0.5 ? 1.5 : 0)) {
      goNode(w, u, n);
      u.activity = 'moving';
      if (u.pathState === 'unreachable') return 'noNode';
    } else {
      halt(u);
      u.activity = 'idle';
      u.lookAt = atan2(n.y - u.y, n.x - u.x);
    }
    return 'working';
  }
  const slot = seats(w, u, n)[u.slot];
  const d = hypot(slot.x - u.x, slot.y - u.y);
  const atPile = hypot(n.x - u.x, n.y - u.y) < n.radius + (u.radius > 0.5 ? 2 : 1.25);
  if (d > 0.3 && !(atPile && (u.activity === 'gathering' || u.stuck > 0))) {
    if (hypot(n.x - u.x, n.y - u.y) > n.radius + 5) goNode(w, u, n);
    else goPoint(w, u, slot.x, slot.y);
    u.activity = 'moving';
    if (u.pathState === 'unreachable') return 'noNode';
    return 'working';
  }
  halt(u);
  u.anchored = true;
  u.activity = 'gathering';
  u.lookAt = atan2(n.y - u.y, n.x - u.x);
  u.cargoAcc += (u.def.gatherPerSecond ?? 0) * TICK_SECONDS;
  while (u.cargoAcc >= 1 && n.amount > 0) {
    u.cargoAcc -= 1;
    n.amount -= 1;
    if (!u.carrying || u.carrying.resource !== n.resource) u.carrying = { resource: n.resource, amount: 0 };
    u.carrying.amount += 1;
    if (u.carrying.amount >= capacity) break;
  }
  if (n.amount <= 0) {
    w.removeNode(n);
    releaseSlot(w, u);
    return 'done';
  }
  if (u.carrying && u.carrying.amount >= capacity) {
    u.cargoAcc = 0;
    releaseSlot(w, u);
    return 'done';
  }
  return 'working';
}

// --- construction and repair --------------------------------------------------

/** A free place along a building's outline, not used by another worker. */
function workSpot(w: World, u: SimUnit, b: SimBuilding): boolean {
  if (u.spotFor === b.id && w.nav.circleFree(u.spotX, u.spotY, u.radius)) return true;
  const comp = w.nav.component(u.profile, startOf(w, u));
  let best = Infinity;
  u.spotFor = 0;
  const pad = u.radius + 0.12;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k <= b.size; k++) {
      const t = Math.max(0.2, Math.min(b.size - 0.2, k));
      const x = side === 0 ? b.tx + t : side === 1 ? b.tx + b.size + pad : side === 2 ? b.tx + t : b.tx - pad;
      const y = side === 0 ? b.ty - pad : side === 1 ? b.ty + t : side === 2 ? b.ty + b.size + pad : b.ty + t;
      if (!w.nav.circleFree(x, y, u.radius)) continue;
      if (w.nav.component(u.profile, w.nav.nodeAt(u.profile, x, y)) !== comp) continue;
      let d = hypot(x - u.x, y - u.y);
      for (const v of w.unitList) if (v !== u && !v.dead && v.spotFor === b.id && hypot(v.spotX - x, v.spotY - y) < 0.8) d += 50;
      if (d < best) {
        best = d;
        u.spotX = x;
        u.spotY = y;
        u.spotFor = b.id;
      }
    }
  }
  return u.spotFor === b.id;
}

/** Walk to a building and work on it. Returns true while the worker is in place. */
export function reachBuilding(w: World, u: SimUnit, b: SimBuilding): boolean | 'unreachable' {
  const close = rectDistance(u.x, u.y, b.tx, b.ty, b.size) < arm(u, 0.55);
  if (!workSpot(w, u, b)) {
    if (close) return true;
    goBuilding(w, u, b);
    return u.pathState === 'unreachable' ? 'unreachable' : false;
  }
  const d = hypot(u.spotX - u.x, u.spotY - u.y);
  if (d < 0.25 || (close && (u.stuck > 0 || u.activity === 'building' || u.activity === 'repairing' || u.activity === 'clearing'))) return true;
  goPoint(w, u, u.spotX, u.spotY);
  return u.pathState === 'unreachable' ? 'unreachable' : false;
}

export function constructTick(w: World, u: SimUnit, b: SimBuilding): 'working' | 'done' | 'unreachable' {
  if (b.complete) return 'done';
  const there = reachBuilding(w, u, b);
  if (there === 'unreachable') return 'unreachable';
  if (!there) {
    u.activity = 'moving';
    return 'working';
  }
  halt(u);
  u.anchored = true;
  u.activity = 'building';
  u.lookAt = atan2(b.y - u.y, b.x - u.x);
  if (!b.flooded) b.builders += u.def.buildSpeed ?? 0;
  return 'working';
}

/** Shovel dirt away: a mound on the road or the mouth of a tunnel. */
export function clearTick(w: World, u: SimUnit, b: SimBuilding): 'working' | 'done' | 'unreachable' {
  const there = reachBuilding(w, u, b);
  if (there === 'unreachable') return 'unreachable';
  if (!there) {
    u.activity = 'moving';
    return 'working';
  }
  halt(u);
  u.anchored = true;
  u.activity = 'clearing';
  u.target = b.id;
  u.lookAt = atan2(b.y - u.y, b.x - u.x);
  b.hp -= (u.def.digSpeed ?? 0) * TICK_SECONDS;
  b.lastHitTick = w.tick;
  if (b.hp > 0) return 'working';
  w.killBuilding(b);
  return 'done';
}

export function repairTick(w: World, u: SimUnit, t: SimUnit | SimBuilding): 'working' | 'done' | 'unreachable' | 'noPlastic' {
  if (t.hp >= t.maxHp) return 'done';
  let there: boolean | 'unreachable';
  if (t.kind === 'building') there = reachBuilding(w, u, t);
  else {
    there = edgeDistance(u.x, u.y, t) < u.radius + 0.7;
    if (!there) {
      goUnit(w, u, t);
      if (u.pathState === 'unreachable') there = 'unreachable';
    }
  }
  if (there === 'unreachable') return 'unreachable';
  if (!there) {
    u.activity = 'moving';
    return 'working';
  }
  halt(u);
  u.anchored = true;
  u.activity = 'repairing';
  u.lookAt = atan2(t.y - u.y, t.x - u.x);
  const rate = t.kind === 'building' ? Math.max(12, t.maxHp / Math.max(12, t.def.buildTime * 1.6)) : 14;
  const heal = Math.min(rate * TICK_SECONDS, t.maxHp - t.hp);
  const price = (heal / t.maxHp) * t.def.cost.plastic * REPAIR_COST;
  const e = w.side(u.faction)!.economy;
  u.workTimer += price;
  if (u.workTimer >= 1) {
    if (e.plastic < 1) return 'noPlastic';
    const pay = Math.min(e.plastic, Math.floor(u.workTimer));
    e.plastic -= pay;
    u.workTimer -= pay;
  }
  t.hp += heal;
  return t.hp >= t.maxHp ? 'done' : 'working';
}

// --- buildings ------------------------------------------------------------------

export function queuedUnits(w: World, side: Side): number {
  let n = 0;
  for (const b of w.buildingList) if (!b.dead && b.faction === side.id) n += b.queue.length;
  return n;
}

export function livingUnits(w: World, side: Side): number {
  let n = 0;
  for (const u of w.unitList) if (!u.dead && u.faction === side.id) n++;
  return n;
}

export function updateBuilding(w: World, b: SimBuilding): void {
  const side = b.faction === 'ally' ? null : w.side(b.faction);
  if (!b.complete) {
    const n = b.builders;
    b.buildersLast = n;
    b.builders = 0;
    if (n > 0) {
      // Every extra pair of hands helps a little less.
      const rate = root(n, 0.7) / Math.max(0.5, b.def.buildTime);
      const step = Math.min(1 - b.progress, rate * TICK_SECONDS);
      b.progress += step;
      b.hp = Math.min(b.maxHp, b.hp + step * b.maxHp * 0.9);
      if (b.progress >= 0.99999) {
        b.progress = 1;
        b.complete = true;
        if (side) side.stats.buildingsBuilt++;
        w.emit({ type: 'buildingCompleted', id: b.id, building: b.type, faction: b.faction, x: b.x, y: b.y });
      }
    }
    return;
  }
  b.builders = 0;
  if (side && b.def.powerPerMinute && !b.flooded) {
    b.powerAcc += (b.def.powerPerMinute / 60) * TICK_SECONDS;
    if (b.powerAcc >= 1) {
      const whole = Math.floor(b.powerAcc);
      b.powerAcc -= whole;
      side.economy.power += whole;
    }
  }
  if (b.upgrading) fitUpgrade(w, b);
  if (b.queue.length && side) produce(w, b, side);
}

/** The building keeps working while the improvement is bolted on. */
function fitUpgrade(w: World, b: SimBuilding): void {
  const job = b.upgrading!;
  if (b.flooded) return;
  const def = UPGRADE_DEFS[job.id];
  job.progress = Math.min(1, job.progress + TICK_SECONDS / Math.max(0.5, def.time));
  if (job.progress < 1) return;
  b.upgrades.push(job.id);
  b.upgrading = null;
  b.maxHp += def.hp ?? 0;
  b.hp += def.hp ?? 0;
  b.weapon = buildingWeapon(b);
  b.target = null;
  w.emit({ type: 'upgradeCompleted', id: b.id, faction: b.faction, upgrade: job.id, x: b.x, y: b.y });
}

function produce(w: World, b: SimBuilding, side: Side): void {
  const item = b.queue[0];
  if (b.flooded) {
    item.blocked = true;
    return;
  }
  if (livingUnits(w, side) >= side.economy.unitCap) {
    item.blocked = true;
    return;
  }
  const waiting = item.progress >= 1;
  if (!waiting) {
    item.blocked = false;
    item.progress = Math.min(1, item.progress + TICK_SECONDS / Math.max(0.5, UNIT_DEFS[item.unit].buildTime));
    if (item.progress < 1) return;
  } else if ((w.tick + b.id) % 8) return;
  const exit = findExit(w, b, item.unit);
  if (!exit) {
    item.blocked = true;
    return;
  }
  b.queue.shift();
  const u = w.createUnit(item.unit, b.faction, exit.x, exit.y, 'trained', { facing: atan2(exit.y - b.y, exit.x - b.x) });
  side.stats.unitsTrained++;
  w.emit({ type: 'unitTrained', id: u.id, unit: u.type, faction: u.faction, building: b.id, x: u.x, y: u.y });
  sendToRally(w, b, u);
}

/** Free standing room next to the building, on the side of the rally point and never in a sealed pocket. */
function findExit(w: World, b: SimBuilding, type: UnitType): { x: number; y: number } | null {
  if (UNIT_DEFS[type].air) return w.airSpot(b.x, b.y, UNIT_DEFS[type].radius);
  const profile = w.profileFor(type, b.faction);
  const r = UNIT_DEFS[type].radius;
  const nav = w.nav;
  const aim = b.rally ?? { x: b.x, y: b.y + b.size };
  const rallyNode = b.rally ? nav.startNode(profile, aim.x, aim.y, 6) : -1;
  const rallyComp = rallyNode >= 0 ? nav.component(profile, rallyNode) : -1;
  let best: { x: number; y: number } | null = null, bestS = Infinity;
  for (let ring = 0; ring < 7; ring++) {
    const pad = r + 0.15 + ring * 0.9;
    const span = b.size + pad * 2;
    const count = Math.ceil(span / 0.8);
    for (let side = 0; side < 4; side++) {
      for (let k = 0; k < count; k++) {
        const t = -pad + (k / count) * span;
        const x = side === 0 ? b.tx + t : side === 1 ? b.tx + b.size + pad : side === 2 ? b.tx + b.size - t : b.tx - pad;
        const y = side === 0 ? b.ty + b.size + pad : side === 1 ? b.ty + b.size - t : side === 2 ? b.ty - pad : b.ty + t;
        if (!nav.circleFree(x, y, r + 0.02)) continue;
        const comp = nav.component(profile, nav.nodeAt(profile, x, y));
        if (!comp) continue;
        let s = hypot(x - aim.x, y - aim.y) + ring * 2;
        if (rallyComp >= 0 ? comp !== rallyComp : nav.componentSize(profile, comp) < 60) s += 200;
        if (s >= bestS) continue;
        let clear = true;
        for (const v of w.unitList) {
          if (!v.dead && !v.air && hypot(v.x - x, v.y - y) < (v.radius + r) * 0.85) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        bestS = s;
        best = { x, y };
      }
    }
    if (best && bestS < 150) break;
  }
  return best;
}

function sendToRally(w: World, b: SimBuilding, u: SimUnit): void {
  if (b.rally) {
    const node = b.rally.target ? w.nodes.get(b.rally.target) : undefined;
    if (u.def.gatherPerSecond) {
      const pile = node ?? (b.rally.target ? findNode(w, u, u.lastResource ?? 'plastic', b.rally.x, b.rally.y, NODE_SEARCH, false) : null);
      if (pile) {
        u.orders = [{ kind: 'gather', x: pile.x, y: pile.y, target: pile.id, shared: -1 }];
        return;
      }
    }
    const goal = u.air ? -1 : w.nav.startNode(u.profile, b.rally.x, b.rally.y, 6);
    const spot = u.air ? w.airSpot(b.rally.x, b.rally.y, u.radius) : (w.freeSpot(b.rally.x, b.rally.y, u.radius, u.profile) ?? b.rally);
    u.orders = [{ kind: isArmed(u) ? 'attackMove' : 'move', x: spot.x, y: spot.y, shared: goal }];
    return;
  }
  // No rally point: step clear of the door so the next recruit has room.
  if (u.air) {
    const p = w.airSpot(b.x, b.y + b.size / 2 + 2, u.radius);
    u.orders = [{ kind: 'move', x: p.x, y: p.y, shared: -1 }];
    return;
  }
  const a = atan2(u.y - b.y, u.x - b.x);
  const spot = w.freeSpot(u.x + cos(a) * 1.6, u.y + sin(a) * 1.6, u.radius, u.profile, [], 0, 6);
  if (spot) u.orders = [{ kind: 'move', x: spot.x, y: spot.y, shared: -1 }];
}

export function queueFull(b: SimBuilding): boolean {
  return b.queue.length >= MAX_QUEUE;
}

/** Bookkeeping the HUD reads. */
export function updateCounters(w: World): void {
  for (const side of w.sides) {
    const e = side.economy;
    let rate = 0;
    for (const b of w.buildingList) if (!b.dead && b.faction === side.id && b.complete && !b.flooded) rate += b.def.powerPerMinute ?? 0;
    e.powerRate = rate;
    e.unitCount = livingUnits(w, side) + queuedUnits(w, side);
  }
}
