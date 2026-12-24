import { TICK_SECONDS } from '../shared/types';
import { buildingExplored, canSee, engage, fireInPassing, hostile, pickTarget } from './combat';
import { constructTick, deliver, findNode, harvest, NODE_SEARCH, releaseSlot, repairTick } from './economy';
import { edgeDistance, isPlayerSide, type Order, type SimNode, type SimUnit, type Target } from './entities';
import { goPoint, goUnit, halt } from './movement';
import { seconds, type World } from './world';

/** Behaviour of toy units: orders, self-defence, work. */

const LEASH = 6.5;

export function clearJob(w: World, u: SimUnit): void {
  releaseSlot(w, u);
  u.spotFor = 0;
  u.depotId = 0;
  u.workTimer = 0;
  u.target = null;
  u.engaged = false;
  u.healTarget = 0;
  u.scanTick = 0;
}

export function finishOrder(w: World, u: SimUnit): void {
  u.orders.shift();
  clearJob(w, u);
  halt(u);
  u.pathState = 'ok';
  u.anchorX = u.x;
  u.anchorY = u.y;
  u.activity = 'idle';
}

export function updateToyUnit(w: World, u: SimUnit): void {
  const o = u.orders[0];
  if (!o) {
    if (u.def.heal) idleMedic(w, u);
    else if (u.type === 'worker') idleWorker(w, u);
    else idleSoldier(w, u);
    return;
  }
  switch (o.kind) {
    case 'move':
      moveOrder(w, u, o);
      break;
    case 'attackMove':
      attackMoveOrder(w, u, o);
      break;
    case 'patrol':
      patrolOrder(w, u, o);
      break;
    case 'attack':
      attackOrder(w, u, o);
      break;
    case 'follow':
    case 'heal':
      followOrder(w, u, o);
      break;
    case 'hold':
      holdOrder(w, u);
      break;
    case 'gather':
      gatherOrder(w, u, o);
      break;
    case 'return':
      returnOrder(w, u, o);
      break;
    case 'build':
    case 'repair':
      workOrder(w, u, o);
      break;
    case 'convoy':
      break;
  }
  if (u.type === 'worker') defendSelf(w, u);
}

// --- travelling ------------------------------------------------------------

/** 'arrived', 'moving' or 'failed'; settles early when the goal is crowded. */
function travel(w: World, u: SimUnit, x: number, y: number, shared: number): 'arrived' | 'moving' | 'failed' {
  const d = Math.hypot(x - u.x, y - u.y);
  if (d < 0.14 || (d < 0.6 && u.moving && u.stuck >= 1) || (d < 3 && u.stuck >= 2) || (d < 7 && u.stuck >= 7)) return 'arrived';
  if (u.moving && u.pathState === 'arrived') return 'arrived'; // the exact spot was built over
  if (u.moving && u.pathState === 'unreachable') return 'failed';
  if (u.stuck >= 14) return 'failed';
  if (d < 9 && (w.tick + u.id) % 4 === 0 && tradePlaces(w, u, d)) return 'moving';
  goPoint(w, u, x, y, shared);
  u.activity = 'moving';
  return 'moving';
}

const crowd: SimUnit[] = [];

/**
 * A comrade who already arrived stands in the way: take over that spot and
 * send them on to ours. Groups fill up from the back without any shoving.
 */
function tradePlaces(w: World, u: SimUnit, left: number): boolean {
  const o = u.orders[0];
  if (!o.batch || o.kind === 'patrol' || !u.moving) return false;
  const reach = u.radius * 2 + 0.45;
  for (const v of w.near(u.x, u.y, reach, crowd)) {
    if (v === u || v.batch !== o.batch || v.orders.length || v.engaged || v.radius !== u.radius || v.faction !== u.faction) continue;
    if (v.type !== u.type && u.stuck === 0) continue;
    const dx = v.x - u.x, dy = v.y - u.y;
    const ahead = (dx * (u.wpX - u.x) + dy * (u.wpY - u.y)) / (Math.hypot(dx, dy) * Math.hypot(u.wpX - u.x, u.wpY - u.y) + 1e-6);
    if (ahead < 0.6 || Math.hypot(o.x! - v.x, o.y! - v.y) > left - 0.3) continue;
    const spot = { x: v.anchorX, y: v.anchorY };
    v.orders = [{ kind: o.kind, x: o.x, y: o.y, shared: -1, batch: o.batch }];
    v.batch = 0;
    o.x = spot.x;
    o.y = spot.y;
    o.shared = -1;
    return true;
  }
  return false;
}

function failTravel(w: World, u: SimUnit, x: number, y: number): void {
  const far = Math.hypot(x - u.x, y - u.y) > 3;
  finishOrder(w, u);
  if (far) w.orderFailed([u], 'unreachable', 'No way through to that spot.', x, y);
}

function arrive(w: World, u: SimUnit, o: Order): void {
  finishOrder(w, u);
  u.batch = o.batch ?? 0;
}

function moveOrder(w: World, u: SimUnit, o: Order): void {
  const r = travel(w, u, o.x!, o.y!, o.shared);
  if (r === 'arrived') arrive(w, u, o);
  else if (r === 'failed') failTravel(w, u, o.x!, o.y!);
  else if (u.def.vehicle && u.def.weapon) fireInPassing(w, u, false);
}

function attackMoveOrder(w: World, u: SimUnit, o: Order): void {
  if (u.def.heal && healNearby(w, u, 7, u.x, u.y)) return;
  if (u.def.weapon && u.type !== 'worker' && fightNearby(w, u, u.x, u.y, 99, true)) return;
  const r = travel(w, u, o.x!, o.y!, o.shared);
  if (r === 'arrived') arrive(w, u, o);
  else if (r === 'failed') failTravel(w, u, o.x!, o.y!);
}

function patrolOrder(w: World, u: SimUnit, o: Order): void {
  if (u.def.heal && healNearby(w, u, 7, u.x, u.y)) return;
  if (u.def.weapon && u.type !== 'worker' && fightNearby(w, u, u.x, u.y, 99, true)) return;
  const r = travel(w, u, o.x!, o.y!, o.shared);
  if (r === 'moving') return;
  if (r === 'failed') return failTravel(w, u, o.x!, o.y!);
  // Turn around; with further orders queued a patrol runs one lap.
  const { x, y } = o;
  o.x = o.bx!;
  o.y = o.by!;
  o.bx = x;
  o.by = y;
  o.shared = -1;
  halt(u);
}

// --- fighting ----------------------------------------------------------------

/**
 * Engage whatever is close. Returns true while busy fighting. Targets farther
 * than `leash` from (cx, cy) are left alone so nobody gets lured away.
 */
function fightNearby(w: World, u: SimUnit, cx: number, cy: number, leash: number, buildings: boolean): boolean {
  const weapon = u.def.weapon!;
  const radius = Math.max(weapon.range, Math.min(u.def.vision, Math.max(weapon.range + 2, 7.5)));
  const t = pickTarget(w, u, radius, buildings);
  if (!t) {
    u.target = null;
    return false;
  }
  if (leash < 99 && edgeDistance(cx, cy, t) > leash + weapon.range && edgeDistance(u.x, u.y, t) > weapon.range) {
    u.target = null;
    return false;
  }
  if (u.stuck >= 5) {
    // Cannot get there; look for something else.
    u.target = null;
    u.scanTick = w.tick + 20;
    halt(u);
    return false;
  }
  engage(w, u, t, true);
  u.engaged = true;
  return true;
}

function idleSoldier(w: World, u: SimUnit): void {
  if (!u.def.weapon) {
    halt(u);
    u.activity = 'idle';
    return;
  }
  if (fightNearby(w, u, u.anchorX, u.anchorY, LEASH, true)) return;
  returnToAnchor(w, u);
}

function returnToAnchor(w: World, u: SimUnit): void {
  if (u.engaged) {
    if (Math.hypot(u.anchorX - u.x, u.anchorY - u.y) > 0.8 && u.stuck < 2 && u.pathState !== 'unreachable') {
      goPoint(w, u, u.anchorX, u.anchorY);
      u.activity = 'moving';
      return;
    }
    u.engaged = false;
  }
  if (u.moving) halt(u);
  u.activity = 'idle';
  // Being nudged aside by friends moves the post along.
  u.anchorX = u.x;
  u.anchorY = u.y;
}

function holdOrder(w: World, u: SimUnit): void {
  halt(u);
  u.anchored = true;
  u.activity = 'idle';
  if (u.def.heal) {
    healNearby(w, u, u.def.heal.range, u.x, u.y, false);
    return;
  }
  const weapon = u.def.weapon;
  if (!weapon || u.type === 'worker') return;
  const t = pickTarget(w, u, weapon.range, true);
  if (t) engage(w, u, t, false);
  else u.target = null;
  u.anchored = true;
}

function attackOrder(w: World, u: SimUnit, o: Order): void {
  const t = w.target(o.target);
  if (!t || !hostile(u, t)) return finishOrder(w, u);
  o.x = t.x;
  o.y = t.y;
  if (!u.def.weapon) {
    // Support units tag along with the attack.
    if (u.def.heal && healNearby(w, u, 7, u.x, u.y)) return;
    if (edgeDistance(u.x, u.y, t) > 7) {
      goPoint(w, u, t.x, t.y);
      u.activity = 'moving';
    } else {
      halt(u);
      u.activity = 'idle';
    }
    return;
  }
  const visible = t.kind === 'unit' ? t.spotted : buildingExplored(w, t);
  if (!visible) {
    // Lost sight: walk to where it was last seen, then give up.
    if (!u.engaged) {
      u.engaged = true;
      u.spotX = t.x;
      u.spotY = t.y;
    }
    if (travel(w, u, u.spotX, u.spotY, -1) !== 'moving') finishOrder(w, u);
    return;
  }
  u.engaged = false;
  const inRange = edgeDistance(u.x, u.y, t) <= u.def.weapon.range;
  if (t.kind === 'building' && inRange && !canSee(w, u, t)) {
    goPoint(w, u, t.x, t.y);
    return;
  }
  engage(w, u, t, true);
  if (u.moving && (u.pathState === 'unreachable' || u.stuck >= 12)) {
    const { x, y } = t;
    finishOrder(w, u);
    w.orderFailed([u], 'unreachable', 'That target cannot be reached.', x, y);
  }
}

function followOrder(w: World, u: SimUnit, o: Order): void {
  const t = w.units.get(o.target ?? 0);
  if (!t || t.dead || (!isPlayerSide(t.faction) && !t.stranded)) return finishOrder(w, u);
  o.x = t.x;
  o.y = t.y;
  const d = Math.hypot(t.x - u.x, t.y - u.y);
  if (u.def.heal) {
    if (t.hp < t.maxHp && healUnit(w, u, t)) return;
    if (healNearby(w, u, 6, t.x, t.y)) return;
  } else if (u.def.weapon && u.type !== 'worker' && d < 9 && fightNearby(w, u, t.x, t.y, 3, false)) return;
  const near = t.radius + u.radius + 1.3;
  if (d > near + (u.moving ? 0 : 1)) {
    goUnit(w, u, t);
    u.activity = 'moving';
  } else {
    halt(u);
    u.activity = 'idle';
  }
}

// --- medics --------------------------------------------------------------------

const patients: SimUnit[] = [];

function healNearby(w: World, u: SimUnit, radius: number, cx: number, cy: number, chase = true): boolean {
  let t = w.units.get(u.healTarget);
  if (!t || t.dead || t.hp >= t.maxHp || Math.hypot(t.x - cx, t.y - cy) > radius + 3) {
    t = undefined;
    if (w.tick >= u.scanTick) {
      u.scanTick = w.tick + 6;
      let best = Infinity;
      for (const v of w.near(cx, cy, radius, patients)) {
        if (v === u || !isPlayerSide(v.faction) || v.hp >= v.maxHp - 0.5) continue;
        const s = (v.hp / v.maxHp) * 6 + Math.hypot(v.x - u.x, v.y - u.y) * 0.5 + (v.def.vehicle ? 3 : 0);
        if (s < best) {
          best = s;
          t = v;
        }
      }
    }
    u.healTarget = t ? t.id : 0;
  }
  if (!t) {
    u.target = null;
    return false;
  }
  return healUnit(w, u, t, chase);
}

function healUnit(w: World, u: SimUnit, t: SimUnit, chase = true): boolean {
  const heal = u.def.heal!;
  const d = Math.hypot(t.x - u.x, t.y - u.y);
  if (d > heal.range) {
    if (!chase || u.pathState === 'unreachable') return false;
    goUnit(w, u, t);
    u.activity = 'moving';
    return true;
  }
  halt(u);
  u.anchored = true;
  u.activity = 'healing';
  u.target = t.id;
  u.lookAt = Math.atan2(t.y - u.y, t.x - u.x);
  t.hp = Math.min(t.maxHp, t.hp + heal.perSecond * (t.def.vehicle ? 0.4 : 1) * TICK_SECONDS);
  return true;
}

function idleMedic(w: World, u: SimUnit): void {
  if (healNearby(w, u, 9, u.anchorX, u.anchorY)) {
    u.engaged = true;
    return;
  }
  returnToAnchor(w, u);
}

// --- workers ---------------------------------------------------------------------

function idleWorker(w: World, u: SimUnit): void {
  if (u.moving) halt(u);
  u.activity = 'idle';
  u.anchorX = u.x;
  u.anchorY = u.y;
  defendSelf(w, u);
}

/** A cornered worker bites back without leaving its job. */
function defendSelf(w: World, u: SimUnit): void {
  if (u.lastHitTick < w.tick - seconds(2) || !u.def.weapon) return;
  const look = u.lookAt;
  fireInPassing(w, u, false);
  if (u.moving || u.anchored) u.lookAt = look;
}

function rememberNode(u: SimUnit, n: SimNode): void {
  u.lastNode = n.id;
  u.lastResource = n.resource;
  u.lastNodeX = n.x;
  u.lastNodeY = n.y;
}

function gatherOrder(w: World, u: SimUnit, o: Order): void {
  let node = w.nodes.get(o.target ?? 0) ?? null;
  if (node && !node.flooded) rememberNode(u, node);
  const cargo = u.carrying;
  const capacity = u.def.carry ?? 0;
  const mustUnload = cargo && cargo.amount > 0 && (cargo.amount >= capacity || o.started || (node && cargo.resource !== node.resource));
  if (mustUnload) {
    const r = deliver(w, u);
    if (r === 'done') o.started = false;
    else if (r === 'noDepot') waitForDepot(w, u, o);
    return;
  }
  if (!node || node.amount <= 0 || node.flooded) {
    if (node?.flooded) w.orderFailed([u], 'flooded', 'That pile is under water.', node.x, node.y);
    node = nextNode(w, u, o.target ?? 0);
    if (!node) {
      if (cargo && cargo.amount > 0) {
        o.started = true;
        return;
      }
      return finishOrder(w, u);
    }
    retarget(u, o, node);
  }
  // Busy pile: take a free one next door instead of queueing.
  if (!u.slotNode && (w.tick + u.id) % 20 === 0) {
    const full = node.slots.length > 0 && node.slots.every((s) => !s.usable || (s.holder && s.holder !== u.id));
    if (full) {
      const other = findNode(w, u, node.resource, node.x, node.y, 9, true, node.id);
      if (other) {
        retarget(u, o, other);
        node = other;
      }
    }
  }
  const r = harvest(w, u, node);
  if (r === 'done') {
    if (u.carrying && u.carrying.amount > 0) o.started = true;
  } else if (r === 'noNode') {
    const other = findNode(w, u, node.resource, node.x, node.y, NODE_SEARCH, false, node.id);
    if (other) retarget(u, o, other);
    else {
      const { x, y } = node;
      finishOrder(w, u);
      w.orderFailed([u], 'unreachable', 'Haulers cannot reach that pile.', x, y);
    }
  }
}

function retarget(u: SimUnit, o: Order, n: SimNode): void {
  o.target = n.id;
  o.x = n.x;
  o.y = n.y;
  rememberNode(u, n);
  u.pathState = 'ok';
}

function nextNode(w: World, u: SimUnit, except: number): SimNode | null {
  const resource = u.lastResource ?? 'plastic';
  const { lastNodeX: x, lastNodeY: y } = u;
  return findNode(w, u, resource, x, y, NODE_SEARCH, true, except) ?? findNode(w, u, resource, x, y, NODE_SEARCH, false, except);
}

function waitForDepot(w: World, u: SimUnit, o: Order): void {
  halt(u);
  u.activity = 'idle';
  u.pathState = 'ok';
  if (o.warned) return;
  o.warned = true;
  w.orderFailed([u], 'noDepot', 'Haulers have nowhere to unload. Build a Depot.', u.x, u.y);
}

function returnOrder(w: World, u: SimUnit, o: Order): void {
  const r = deliver(w, u, o.depot ?? 0);
  if (r === 'working') return;
  if (r === 'noDepot') return waitForDepot(w, u, o);
  finishOrder(w, u);
  if (!u.orders.length) resumeGathering(w, u, u.lastNodeX, u.lastNodeY, NODE_SEARCH);
}

/** Send an unoccupied worker to a pile near (x, y), or back to its old one. */
function resumeGathering(w: World, u: SimUnit, x: number, y: number, radius: number): void {
  if (!u.lastResource) return;
  const old = w.nodes.get(u.lastNode);
  const n = old && old.amount > 0 && !old.flooded ? old : findNode(w, u, u.lastResource, x, y, radius, false);
  if (n) u.orders = [{ kind: 'gather', x: n.x, y: n.y, target: n.id, shared: -1 }];
}

function workOrder(w: World, u: SimUnit, o: Order): void {
  const t: Target | null = w.target(o.target);
  if (!t || !isPlayerSide(t.faction)) return afterWork(w, u, null);
  o.x = t.x;
  o.y = t.y;
  const building = t.kind === 'building' && !t.complete;
  if (building) o.started = true;
  o.kind = building ? 'build' : 'repair';
  const r = building ? constructTick(w, u, t) : repairTick(w, u, t);
  if (r === 'working') return;
  if (r === 'unreachable') {
    finishOrder(w, u);
    w.orderFailed([u], 'unreachable', 'Haulers cannot reach that spot.', t.x, t.y);
    return;
  }
  if (r === 'noPlastic') {
    finishOrder(w, u);
    w.orderFailed([u], 'noPlastic', 'Not enough plastic for repairs.', t.x, t.y);
    return;
  }
  afterWork(w, u, t);
}

/** Building done: harvest next to it if there is a pile, else back to the old job. */
function afterWork(w: World, u: SimUnit, t: Target | null): void {
  const wasBuild = u.orders[0]?.started;
  finishOrder(w, u);
  if (u.orders.length) return;
  if (t && wasBuild && t.kind === 'building') {
    const near = findNode(w, u, u.lastResource ?? 'plastic', t.x, t.y, 10, false) ?? findNode(w, u, 'plastic', t.x, t.y, 10, false);
    if (near) {
      u.orders = [{ kind: 'gather', x: near.x, y: near.y, target: near.id, shared: -1 }];
      return;
    }
  }
  resumeGathering(w, u, u.x, u.y, NODE_SEARCH);
}
