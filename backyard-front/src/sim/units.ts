import { atan2, hypot } from '../shared/dmath';
import { TICK_SECONDS } from '../shared/types';
import { buildingExplored, canSee, engage, fireInPassing, hostile, pickTarget, popFoam, reaches, spottedBy, worthShooting } from './combat';
import { clearTick, constructTick, deliver, findNode, freeSlots, harvest, NODE_SEARCH, releaseSlot, repairTick } from './economy';
import { edgeDistance, isArmed, rectDistance, sameSide, sideOf, type Order, type SimBuilding, type SimNode, type SimUnit, type Target } from './entities';
import { goBuilding, goPoint, goUnit, halt } from './movement';
import { MINE } from '../shared/catalog';
import { clearMine, enemyMine, knowsMine, layMine, mineCloseTo, MINE_GAP } from './mines';
import { layPad } from './special';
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
  if (u.asleep) {
    if (u.moving) halt(u);
    u.activity = 'idle';
    return;
  }
  if (u.def.retreatAt) watchDamage(w, u);
  if (u.def.mend) glueAura(w, u);
  if (u.charges) printStickers(u);
  if (u.def.hero) catchBreath(w, u);
  if (u.beat.length || u.leaveTick) guideAlly(w, u);
  const o = u.orders[0];
  if (!o) {
    if (u.def.detects && u.def.mines && !u.def.weapon) idleSweeper(w, u);
    else if (u.def.heal) idleMedic(w, u);
    else if (u.def.civilian) idleWorker(w, u);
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
    case 'clear':
      clearOrder(w, u, o);
      break;
    case 'pad':
      padOrder(w, u, o);
      break;
    case 'mine':
      mineOrder(w, u, o);
      break;
    case 'sweep':
      sweepOrder(w, u, o);
      break;
    case 'burst':
      popFoam(w, u);
      return;
    case 'retreat':
      retreatOrder(w, u, o);
      break;
    case 'leave':
      leaveOrder(w, u, o);
      break;
    case 'convoy':
      break;
  }
  if (u.type === 'worker') defendSelf(w, u);
}

// --- travelling ------------------------------------------------------------

/** 'arrived', 'moving' or 'failed'; settles early when the goal is crowded. */
function travel(w: World, u: SimUnit, x: number, y: number, shared: number): 'arrived' | 'moving' | 'failed' {
  const d = hypot(x - u.x, y - u.y);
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
    const ahead = (dx * (u.wpX - u.x) + dy * (u.wpY - u.y)) / (hypot(dx, dy) * hypot(u.wpX - u.x, u.wpY - u.y) + 1e-6);
    if (ahead < 0.6 || hypot(o.x! - v.x, o.y! - v.y) > left - 0.3) continue;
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
  const far = hypot(x - u.x, y - u.y) > 3;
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
  else if (u.def.turret) fireInPassing(w, u, false);
}

function attackMoveOrder(w: World, u: SimUnit, o: Order): void {
  if (u.def.mines && sweepNearby(w, u, u.x, u.y, 7)) return;
  if (helpNearby(w, u, 7, u.x, u.y)) return;
  if (isArmed(u) && fightNearby(w, u, u.x, u.y, 99, true)) return;
  const r = travel(w, u, o.x!, o.y!, o.shared);
  if (r === 'arrived') arrive(w, u, o);
  else if (r === 'failed') failTravel(w, u, o.x!, o.y!);
}

function patrolOrder(w: World, u: SimUnit, o: Order): void {
  if (helpNearby(w, u, 7, u.x, u.y)) return;
  if (isArmed(u) && fightNearby(w, u, u.x, u.y, 99, true)) return;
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
  const t = weapon.selfDestruct ? pickSwarm(w, u, radius) : pickTarget(w, u, radius, buildings);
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

const swarm: SimUnit[] = [];

/** A Pop-Up Bot does not waste itself on a single Forager: only on a crowd, or on something big. */
function pickSwarm(w: World, u: SimUnit, radius: number): Target | null {
  const cur = w.target(u.target);
  if (w.tick < u.scanTick && cur) return cur;
  u.scanTick = w.tick + 6;
  const splash = u.def.weapon!.splash ?? 2;
  let best: SimUnit | null = null, bestS = 0;
  for (const v of [...w.near(u.x, u.y, radius, swarm)]) {
    if (!hostile(u, v) || v.air || !spottedBy(u.faction, v) || !worthShooting(u.def.weapon!, v)) continue;
    let worth = 0;
    for (const n of w.near(v.x, v.y, splash * 0.8, swarm)) if (hostile(u, n) && !n.air) worth += n.def.civilian ? 0.3 : n.def.armor >= 2 ? 2 : 1;
    if (worth < 2.6) continue;
    const s = worth - hypot(v.x - u.x, v.y - u.y) * 0.25;
    if (!best || s > bestS) {
      best = v;
      bestS = s;
    }
  }
  return best;
}

function idleSoldier(w: World, u: SimUnit): void {
  if (!u.def.weapon) {
    halt(u);
    u.activity = 'idle';
    u.anchorX = u.x;
    u.anchorY = u.y;
    return;
  }
  if (u.def.retreatAt && u.hp < u.maxHp && !u.engaged && landingPad(w, u, 3.5)) mendSelf(u);
  if (fightNearby(w, u, u.anchorX, u.anchorY, LEASH, true)) return;
  returnToAnchor(w, u);
}

function returnToAnchor(w: World, u: SimUnit): void {
  if (u.engaged) {
    if (hypot(u.anchorX - u.x, u.anchorY - u.y) > 0.8 && u.stuck < 2 && u.pathState !== 'unreachable') {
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
    helpNearby(w, u, u.def.mend?.range ?? u.def.heal.range, u.x, u.y, false);
    return;
  }
  const weapon = u.def.weapon;
  if (!weapon || !isArmed(u)) return;
  const t = weapon.selfDestruct ? pickSwarm(w, u, weapon.range + 0.8) : pickTarget(w, u, weapon.range, true);
  if (t) engage(w, u, t, false);
  else u.target = null;
  u.anchored = true;
}

function attackOrder(w: World, u: SimUnit, o: Order): void {
  const t = w.target(o.target);
  if (!t || !hostile(u, t)) return finishOrder(w, u);
  // Beaten for now. Bullets do no more to a Hollow Ant on the ground.
  if (t.kind === 'unit' && t.fallen > 0 && u.def.weapon && !u.def.weapon.cleans) return finishOrder(w, u);
  o.x = t.x;
  o.y = t.y;
  if (!u.def.weapon || !reaches(u, t)) {
    // Support units, and guns that cannot point there, tag along with the attack.
    if (helpNearby(w, u, 7, u.x, u.y)) return;
    if (edgeDistance(u.x, u.y, t) > 7) {
      goPoint(w, u, t.x, t.y);
      u.activity = 'moving';
    } else {
      halt(u);
      u.activity = 'idle';
    }
    return;
  }
  const visible = t.kind === 'unit' ? spottedBy(u.faction, t) : buildingExplored(w.side(u.faction)!, t);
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
  if (!t || t.dead || hostile(u, t)) return finishOrder(w, u);
  o.x = t.x;
  o.y = t.y;
  const d = hypot(t.x - u.x, t.y - u.y);
  if (u.def.heal) {
    if (t.hp < t.maxHp && (u.def.mend ? t.def.vehicle && mendTarget(w, u, t) : healUnit(w, u, t))) return;
    if (helpNearby(w, u, 6, t.x, t.y)) return;
  } else if (isArmed(u) && d < 9 && fightNearby(w, u, t.x, t.y, 3, false)) return;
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
  if (!t || t.dead || t.hp >= t.maxHp || hypot(t.x - cx, t.y - cy) > radius + 3) {
    t = undefined;
    if (w.tick >= u.scanTick) {
      u.scanTick = w.tick + 6;
      let best = Infinity;
      for (const v of w.near(cx, cy, radius, patients)) {
        if (v === u || !sameSide(u, v) || v.hp >= v.maxHp - 0.5) continue;
        const s = (v.hp / v.maxHp) * 6 + hypot(v.x - u.x, v.y - u.y) * 0.5 + (v.def.vehicle ? 3 : 0);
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
  const d = hypot(t.x - u.x, t.y - u.y);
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
  u.lookAt = atan2(t.y - u.y, t.x - u.x);
  t.hp = Math.min(t.maxHp, t.hp + heal.perSecond * (t.def.vehicle ? 0.4 : 1) * TICK_SECONDS);
  return true;
}

/** Patchers look after soldiers first; buggies mend what is made of metal and sticks. */
function helpNearby(w: World, u: SimUnit, radius: number, cx: number, cy: number, chase = true): boolean {
  if (u.def.mend) return mendNearby(w, u, radius, cx, cy, chase);
  return !!u.def.heal && healNearby(w, u, radius, cx, cy, chase);
}

const wounded: SimUnit[] = [];

/** A Patch-Up Buggy heals every soldier around it, whatever else it is doing. */
function glueAura(w: World, u: SimUnit): void {
  if ((w.tick + u.id) % 5) return;
  const { perSecond, range } = u.def.heal!;
  for (const v of w.near(u.x, u.y, range, wounded)) if (sameSide(u, v) && !v.def.vehicle && v.hp < v.maxHp) v.hp = Math.min(v.maxHp, v.hp + perSecond * TICK_SECONDS * 5);
}

const damaged = (t: Target): boolean => !t.dead && t.hp < t.maxHp && (t.kind === 'unit' ? t.def.vehicle && !t.air : t.complete);

function mendNearby(w: World, u: SimUnit, radius: number, cx: number, cy: number, chase: boolean): boolean {
  let t = w.target(u.healTarget);
  if (!t || !damaged(t) || !sameSide(u, t) || edgeDistance(cx, cy, t) > radius + 3) {
    t = null;
    if (w.tick >= u.scanTick) {
      u.scanTick = w.tick + 8;
      let best = Infinity;
      for (const v of [...w.near(cx, cy, radius + 1, patients), ...w.buildingList] as Target[]) {
        if (v === u || !sameSide(u, v) || !damaged(v)) continue;
        if (edgeDistance(cx, cy, v) > radius) continue;
        // Vehicles in the fight come before walls at home.
        const s = (v.hp / v.maxHp) * 6 + edgeDistance(u.x, u.y, v) * 0.5 + (v.kind === 'building' ? 2 : 0);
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
  return mendTarget(w, u, t, chase);
}

/** Drives up to something damaged and glues it back together. Free of charge. */
export function mendTarget(w: World, u: SimUnit, t: Target, chase = true): boolean {
  const mend = u.def.mend!;
  if (edgeDistance(u.x, u.y, t) > mend.range) {
    if (!chase || u.pathState === 'unreachable') return false;
    if (t.kind === 'unit') goUnit(w, u, t);
    else goBuilding(w, u, t);
    u.activity = 'moving';
    return true;
  }
  halt(u);
  u.anchored = true;
  u.activity = 'repairing';
  u.target = t.id;
  u.lookAt = atan2(t.y - u.y, t.x - u.x);
  t.hp = Math.min(t.maxHp, t.hp + mend.perSecond * TICK_SECONDS);
  return true;
}

function idleMedic(w: World, u: SimUnit): void {
  if (helpNearby(w, u, 9, u.anchorX, u.anchorY)) {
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
    const full = freeSlots(w, u, node) === 0;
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
      w.orderFailed([u], 'unreachable', `${u.def.plural} cannot reach that pile.`, x, y);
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
  w.orderFailed([u], 'noDepot', `${u.def.plural} have nowhere to unload. Build a Depot.`, u.x, u.y);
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
  if (!u.lastResource || !u.def.gatherPerSecond) return;
  const old = w.nodes.get(u.lastNode);
  const n = old && old.amount > 0 && !old.flooded ? old : findNode(w, u, u.lastResource, x, y, radius, false);
  if (n) u.orders = [{ kind: 'gather', x: n.x, y: n.y, target: n.id, shared: -1 }];
}

function workOrder(w: World, u: SimUnit, o: Order): void {
  const t: Target | null = w.target(o.target);
  if (!t || !sameSide(u, t)) return afterWork(w, u, null);
  o.x = t.x;
  o.y = t.y;
  if (u.def.mend) {
    if (!damaged(t) || !mendTarget(w, u, t)) finishOrder(w, u);
    return;
  }
  const building = t.kind === 'building' && !t.complete;
  if (building) o.started = true;
  o.kind = building ? 'build' : 'repair';
  const r = building ? constructTick(w, u, t) : repairTick(w, u, t);
  if (r === 'working') return;
  if (r === 'unreachable') {
    finishOrder(w, u);
    w.orderFailed([u], 'unreachable', `${u.def.plural} cannot reach that spot.`, t.x, t.y);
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
  if (u.orders.length || !u.def.gatherPerSecond) return;
  if (t && wasBuild && t.kind === 'building') {
    const near = findNode(w, u, u.lastResource ?? 'plastic', t.x, t.y, 10, false) ?? findNode(w, u, 'plastic', t.x, t.y, 10, false);
    if (near) {
      u.orders = [{ kind: 'gather', x: near.x, y: near.y, target: near.id, shared: -1 }];
      return;
    }
  }
  resumeGathering(w, u, u.x, u.y, NODE_SEARCH);
}

// --- dozers ------------------------------------------------------------------------

function clearOrder(w: World, u: SimUnit, o: Order): void {
  const t = w.buildings.get(o.target ?? 0);
  if (!t || t.dead || !isDirt(t)) {
    const { x, y } = o;
    finishOrder(w, u);
    // Keep going while there is more dirt right next to it.
    if (!u.orders.length && x !== undefined && y !== undefined) {
      const next = w.buildingList.find((b) => !b.dead && b.type === 'mound' && isDirt(b) && buildingExplored(w.side(u.faction)!, b) && hypot(b.x - x, b.y - y) < 4.5);
      if (next) u.orders = [{ kind: 'clear', target: next.id, x: next.x, y: next.y, shared: -1 }];
    }
    return;
  }
  if (clearTick(w, u, t) === 'unreachable') {
    finishOrder(w, u);
    w.orderFailed([u], 'unreachable', `${u.def.plural} cannot reach that spot.`, t.x, t.y);
  }
}

export const isDirt = (b: SimBuilding): boolean => b.faction === 'ants' && (b.type === 'mound' || b.type === 'tunnel');

// --- sticker layers -------------------------------------------------------------------

const LAY_SECONDS = 1.1;

function printStickers(u: SimUnit): void {
  const c = u.charges!, pads = u.def.pads ?? u.def.mines!;
  if (c.left >= c.max) {
    u.refill = pads.refill;
    return;
  }
  u.refill -= TICK_SECONDS;
  if (u.refill > 0) return;
  c.left++;
  u.refill = pads.refill;
}

function padOrder(w: World, u: SimUnit, o: Order): void {
  if (!u.charges?.left) {
    const { x, y } = o;
    finishOrder(w, u);
    w.orderFailed([u], 'noCharges', 'Out of sticker pads. New ones are printed over time.', x!, y!);
    return;
  }
  const d = hypot(o.x! - u.x, o.y! - u.y);
  if (d > 0.9 && u.activity !== 'laying') {
    const r = travel(w, u, o.x!, o.y!, o.shared);
    if (r === 'failed') return failTravel(w, u, o.x!, o.y!);
    if (r === 'moving' || d > 2.5) return r === 'moving' ? undefined : failTravel(w, u, o.x!, o.y!);
  }
  halt(u);
  u.anchored = true;
  u.activity = 'laying';
  u.workTimer += TICK_SECONDS;
  if (u.workTimer < LAY_SECONDS) return;
  u.charges.left--;
  layPad(w, u, o.x!, o.y!);
  finishOrder(w, u);
}

// --- mines ----------------------------------------------------------------------------

function mineOrder(w: World, u: SimUnit, o: Order): void {
  if (!u.charges?.left) {
    const { x, y } = o;
    finishOrder(w, u);
    w.orderFailed([u], 'noCharges', 'Out of mines. New ones are assembled over time.', x!, y!);
    return;
  }
  const d = hypot(o.x! - u.x, o.y! - u.y);
  if (d > 0.7 && u.activity !== 'laying') {
    const r = travel(w, u, o.x!, o.y!, o.shared);
    if (r === 'failed') return failTravel(w, u, o.x!, o.y!);
    if (r === 'moving') return;
    if (d > 2) return failTravel(w, u, o.x!, o.y!);
  }
  halt(u);
  u.anchored = true;
  u.activity = 'laying';
  u.workTimer += TICK_SECONDS;
  if (u.workTimer < MINE.lay) return;
  const at = d <= 0.7 ? { x: o.x!, y: o.y! } : { x: u.x, y: u.y };
  if (!mineCloseTo(w, at.x, at.y, MINE_GAP)) {
    u.charges.left--;
    layMine(w, sideOf(u.faction)!, at.x, at.y);
  }
  finishOrder(w, u);
}

/** Walks to a known enemy mine and takes it apart. True while busy with one. */
function sweepNearby(w: World, u: SimUnit, x: number, y: number, r: number): boolean {
  let m = w.mines.get(u.spotFor);
  if (m && (sideOf(u.faction) === m.faction || !knowsMine(u.faction, m))) m = undefined;
  if (!m) {
    if ((w.tick + u.id) % 6) return false;
    m = enemyMine(w, u, x, y, r) ?? undefined;
    u.spotFor = m ? m.id : 0;
    u.workTimer = 0;
    if (!m) return false;
  }
  if (hypot(m.x - u.x, m.y - u.y) > u.radius + 0.75) {
    if (u.pathState === 'unreachable') {
      u.spotFor = 0;
      u.pathState = 'ok';
      return false;
    }
    goPoint(w, u, m.x, m.y);
    u.activity = 'moving';
    return true;
  }
  halt(u);
  u.anchored = true;
  u.activity = 'sweeping';
  u.lookAt = atan2(m.y - u.y, m.x - u.x);
  u.workTimer += TICK_SECONDS;
  if (u.workTimer >= MINE.sweep) {
    clearMine(w, m);
    u.spotFor = 0;
    u.workTimer = 0;
  }
  return true;
}

function sweepOrder(w: World, u: SimUnit, o: Order): void {
  if (sweepNearby(w, u, u.x, u.y, 7)) return;
  const r = travel(w, u, o.x!, o.y!, o.shared);
  if (r === 'arrived') {
    if (!sweepNearby(w, u, o.x!, o.y!, 8) && (w.tick + u.id) % 6 === 0) arrive(w, u, o);
  } else if (r === 'failed') failTravel(w, u, o.x!, o.y!);
}

/** A Sweeper without orders keeps the ground around its post clean. */
function idleSweeper(w: World, u: SimUnit): void {
  if (sweepNearby(w, u, u.anchorX, u.anchorY, 8)) {
    u.engaged = true;
    return;
  }
  returnToAnchor(w, u);
}

// --- heroes ---------------------------------------------------------------------------

function catchBreath(w: World, u: SimUnit): void {
  if (u.hp < u.maxHp && u.lastHitTick < w.tick - seconds(6)) u.hp = Math.min(u.maxHp, u.hp + u.def.hero!.regen * TICK_SECONDS);
}

// --- helicopters ------------------------------------------------------------------------

const PAD_REPAIR = 13;

function landingPad(w: World, u: SimUnit, within = Infinity): SimBuilding | null {
  let best: SimBuilding | null = null, bestD = within;
  for (const b of w.buildingList) {
    if (b.dead || !b.complete || b.faction !== sideOf(u.faction) || (b.type !== 'workshop' && b.type !== 'hq')) continue;
    const d = rectDistance(u.x, u.y, b.tx, b.ty, b.size) + (b.type === 'hq' && within === Infinity ? 6 : 0);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

function mendSelf(u: SimUnit): void {
  u.hp = Math.min(u.maxHp, u.hp + PAD_REPAIR * TICK_SECONDS);
}

/** Too many holes in the canopy: break off, whatever the orders were. */
function watchDamage(w: World, u: SimUnit): void {
  const share = u.hp / u.maxHp;
  if (u.fallingBack) {
    if (share > 0.7) u.fallingBack = false;
    return;
  }
  if (share >= u.def.retreatAt! || w.tick - u.lastHitTick > 4) return;
  u.fallingBack = true;
  const pad = landingPad(w, u);
  clearJob(w, u);
  u.orders = [{ kind: 'retreat', target: pad?.id, x: pad ? pad.x : u.homeX, y: pad ? pad.y : u.homeY, shared: -1 }];
  w.emit({ type: 'unitRetreating', id: u.id, unit: u.type, faction: u.faction, x: u.x, y: u.y });
}

function retreatOrder(w: World, u: SimUnit, o: Order): void {
  const pad = o.target ? w.buildings.get(o.target) : landingPad(w, u);
  if (o.target && (!pad || pad.dead)) {
    const other = landingPad(w, u);
    o.target = other?.id;
    if (other) (o.x = other.x), (o.y = other.y);
    return;
  }
  const close = pad ? rectDistance(u.x, u.y, pad.tx, pad.ty, pad.size) < 0.6 : hypot(o.x! - u.x, o.y! - u.y) < 1.5;
  u.target = null;
  if (!close) {
    goPoint(w, u, o.x!, o.y!);
    u.activity = 'retreating';
    return;
  }
  halt(u);
  if (!pad) return finishOrder(w, u);
  u.activity = 'repairing';
  mendSelf(u);
  if (u.hp >= u.maxHp) finishOrder(w, u);
}

// --- helpers on loan ------------------------------------------------------------------------

/** Allied units walk their beat and go home when their time is up. */
function guideAlly(w: World, u: SimUnit): void {
  if (u.leaveTick && w.tick >= u.leaveTick) {
    u.leaveTick = 0;
    u.beat = [];
    clearJob(w, u);
    u.orders = [{ kind: 'leave', x: u.homeX, y: u.homeY, shared: -1 }];
  }
  if (u.beat.length && !u.orders.length && !u.engaged) {
    // Loose files instead of everybody on the same tile.
    const side = (u.id % 5) - 2, back = (u.id % 3) - 1;
    u.orders = u.beat.map((p) => ({ kind: 'attackMove', x: p.x + side * 0.9, y: p.y + back * 0.9, shared: -1 }));
  }
}

function leaveOrder(w: World, u: SimUnit, o: Order): void {
  if (hypot(o.x! - u.x, o.y! - u.y) < 2.5 || u.stuck >= 6 || u.pathState === 'unreachable') return w.leave(u);
  goPoint(w, u, o.x!, o.y!);
  u.activity = 'moving';
}
