import { isPlayerSide, edgeDistance, rectDistance, type AntBrain, type AntGroup, type SimBuilding, type SimUnit, type Target } from './entities';
import { engage, pickTarget, validTarget } from './combat';
import { deliver, findNode, harvest, releaseSlot } from './economy';
import { goBuilding, goPoint, halt } from './movement';
import type { Colony } from './colony';
import { seconds, type World } from './world';

/** Individual ant behaviour. Group and colony decisions live in colony.ts. */

const NOTICE_GROUP = 7;
const CHASE_LIMIT = seconds(8);
const near: SimUnit[] = [];

export function updateAnt(w: World, colony: Colony, u: SimUnit): void {
  const a = u.ant!;
  switch (a.role) {
    case 'forager':
      forage(w, colony, u, a);
      break;
    case 'scout':
      scout(w, colony, u, a);
      break;
    case 'group':
      if (a.group) marchAndFight(w, colony, u, a, a.group);
      else defendHome(w, u, a);
      break;
    case 'patrol':
      patrol(w, u, a);
      break;
    default:
      defendHome(w, u, a);
  }
}

// --- fighting ------------------------------------------------------------------

/** Tell nearby fighters who is attacking, so that they respond together. */
export function rouse(w: World, u: SimUnit | SimBuilding, enemy: number, radius: number): void {
  for (const v of w.near(u.x, u.y, radius, near)) {
    if (v === u || !v.ant || v.target || v.ant.role === 'forager' || v.ant.role === 'scout') continue;
    if (v.attackerTick > w.tick - 20) continue;
    v.attacker = enemy;
    v.attackerTick = w.tick;
  }
}

/** Go for a target, chewing through walls on the way. Returns false when it gives up. */
function pursue(w: World, u: SimUnit, a: AntBrain, t: Target): boolean {
  const before = u.target;
  if (before !== t.id) {
    a.chaseStart = w.tick;
    rouse(w, u, t.id, 9);
  }
  // Finish off a wall that is already being chewed, but re-check the route now and then.
  if (a.breach) {
    const wall = w.buildings.get(a.breach);
    const loose = t.kind === 'unit' && edgeDistance(u.x, u.y, t) <= u.def.weapon!.range;
    if (!wall || wall.dead || loose || w.tick > a.breachUntil) a.breach = 0;
    else {
      engage(w, u, wall, true);
      return true;
    }
  }
  const r = engage(w, u, t, true);
  if (r === 'attacking') {
    a.chaseStart = w.tick;
    return true;
  }
  if (u.breach && attackBreach(w, u, a)) return true;
  if (u.pathState === 'unreachable' || u.stuck >= 6 || (t.kind === 'unit' && w.tick - a.chaseStart > CHASE_LIMIT)) {
    a.ignoreUntil = w.tick + seconds(4);
    u.target = null;
    u.attackerTick = -9999;
    halt(u);
    u.pathState = 'ok';
    return false;
  }
  return true;
}

function attackBreach(w: World, u: SimUnit, a: AntBrain): boolean {
  const wall = w.buildings.get(u.breach);
  if (!wall || wall.dead || !isPlayerSide(wall.faction) || !u.def.weapon) return false;
  if (edgeDistance(u.x, u.y, wall) > Math.max(1.5, u.def.weapon.range)) return false;
  a.breach = wall.id;
  a.breachUntil = w.tick + seconds(3);
  a.chaseStart = w.tick;
  engage(w, u, wall, true);
  return true;
}

function acquire(w: World, u: SimUnit, a: AntBrain, radius: number, buildings: boolean): Target | null {
  if (!u.def.weapon) return null;
  const r = w.tick < a.ignoreUntil ? u.def.weapon.range + 0.4 : radius;
  return pickTarget(w, u, r, buildings);
}

/** Walking for ants: like goPoint/goBuilding, but walls in the way get attacked. */
function advance(w: World, u: SimUnit, a: AntBrain, go: () => void): void {
  if (a.breach) {
    const wall = w.buildings.get(a.breach);
    if (wall && !wall.dead && w.tick <= a.breachUntil) {
      engage(w, u, wall, true);
      return;
    }
    a.breach = 0;
  }
  u.target = null;
  go();
  u.activity = 'moving';
  if (u.breach) attackBreach(w, u, a);
}

// --- guards and patrols ----------------------------------------------------------

function defendHome(w: World, u: SimUnit, a: AntBrain): void {
  const hit = u.attackerTick > w.tick - seconds(3);
  const reach = a.leash + (hit ? 9 : 5);
  const t = acquire(w, u, a, u.def.vision, true);
  if (t && edgeDistance(a.homeX, a.homeY, t) <= reach) {
    if (pursue(w, u, a, t)) return;
  }
  u.target = null;
  const d = Math.hypot(a.homeX - u.x, a.homeY - u.y);
  if (d > Math.max(3, a.leash * 0.7)) {
    advance(w, u, a, () => goPoint(w, u, a.homeX, a.homeY, -1, 0.9));
    if (u.pathState === 'unreachable' || u.stuck >= 5) {
      a.homeX = u.x;
      a.homeY = u.y;
    }
    return;
  }
  wander(w, u, a, Math.min(3.5, a.leash * 0.5));
}

/** Small aimless walks keep idle ants alive on screen. */
function wander(w: World, u: SimUnit, a: AntBrain, radius: number): void {
  if (u.moving) {
    if (Math.hypot(u.goalX - u.x, u.goalY - u.y) < 0.4 || u.stuck > 0 || u.pathState === 'unreachable') halt(u);
    else {
      u.activity = 'moving';
      return;
    }
  }
  u.activity = 'idle';
  if (w.tick < a.timer) return;
  a.timer = w.tick + seconds(w.rng.range(3, 9));
  const ang = w.rng.range(0, Math.PI * 2), r = w.rng.range(0.6, radius);
  const x = a.homeX + Math.cos(ang) * r, y = a.homeY + Math.sin(ang) * r;
  if (w.nav.circleFree(x, y, u.radius) && w.nav.clearLine(u.profile, u.x, u.y, x, y, u.radius, 20)) goPoint(w, u, x, y, -1, 0.45);
}

function patrol(w: World, u: SimUnit, a: AntBrain): void {
  const t = acquire(w, u, a, u.def.vision, true);
  if (t && pursue(w, u, a, t)) return;
  const p = a.route[a.leg % a.route.length];
  if (Math.hypot(p.x - u.x, p.y - u.y) < 1.4 || u.pathState === 'unreachable' || u.stuck >= 3) {
    a.leg = (a.leg + 1) % a.route.length;
    a.homeX = p.x;
    a.homeY = p.y;
    halt(u);
    u.pathState = 'ok';
    return;
  }
  advance(w, u, a, () => goPoint(w, u, p.x, p.y, -1, 0.7));
}

// --- waves and raids ---------------------------------------------------------------

function marchAndFight(w: World, colony: Colony, u: SimUnit, a: AntBrain, g: AntGroup): void {
  if (u.attackerTick === w.tick - 1 || u.attackerTick === w.tick) engagedGroup(w, u, g, u.attacker);
  let t = acquire(w, u, a, NOTICE_GROUP, false);
  const goal = colony.groupGoal(g);
  if (!t && goal.target && edgeDistance(u.x, u.y, goal.target) < 6 && validTarget(w, u, goal.target)) t = goal.target;
  if (!t && w.tick >= a.ignoreUntil) t = gunNear(w, u);
  if (t) {
    engagedGroup(w, u, g, t.id);
    if (pursue(w, u, a, t)) return;
  }
  u.target = null;
  const scale = Math.min(1, g.speed / u.def.speed);
  if (g.leg < g.via.length) {
    // Slot around the waypoint, assigned by the colony.
    if (Math.hypot(a.homeX - u.x, a.homeY - u.y) < 0.8 || (u.stuck >= 2 && Math.hypot(a.homeX - u.x, a.homeY - u.y) < 5)) {
      halt(u);
      u.activity = 'idle';
      a.waiting = true;
    } else if (!a.waiting) {
      advance(w, u, a, () => goPoint(w, u, a.homeX, a.homeY, g.nodeProfile === u.profile ? g.node : -1, scale));
      if (u.pathState === 'unreachable') a.waiting = true;
    } else u.activity = 'idle';
    return;
  }
  const { target } = goal;
  if (!g.released) {
    // Gather just outside the target so the attack lands as one.
    if (a.waiting) {
      halt(u);
      u.activity = 'idle';
      return;
    }
    if (u.moving && u.pathState === 'ok' && u.pathDist < colony.stagingDistance(g)) {
      a.waiting = true;
      return;
    }
  }
  if (target) {
    if (target.kind === 'building') advance(w, u, a, () => goBuilding(w, u, target, scale));
    else advance(w, u, a, () => goPoint(w, u, target.x, target.y, -1, scale));
    if (u.pathState === 'unreachable') {
      colony.giveUpTarget(g);
      wanderFrom(w, u, a);
    }
    return;
  }
  if (goal.point) {
    const p = goal.point;
    const d = Math.hypot(p.x - u.x, p.y - u.y);
    if (d < 2.5 + Math.sqrt(g.alive) * 0.6 || (d < 9 && u.stuck >= 2)) {
      halt(u);
      u.activity = 'idle';
      a.homeX = u.x;
      a.homeY = u.y;
      a.waiting = true;
    } else {
      advance(w, u, a, () => goPoint(w, u, p.x, p.y, -1, scale));
      if (u.pathState === 'unreachable') a.waiting = true;
    }
    return;
  }
  wanderFrom(w, u, a);
}

function wanderFrom(w: World, u: SimUnit, a: AntBrain): void {
  if (Math.hypot(a.homeX - u.x, a.homeY - u.y) > 6) {
    a.homeX = u.x;
    a.homeY = u.y;
    halt(u);
  }
  wander(w, u, a, 4);
}

function engagedGroup(w: World, u: SimUnit, g: AntGroup, enemy: number): void {
  if (!g.released) g.released = g.leg >= g.via.length;
  if (w.tick - g.engagedTick > 10) {
    g.engagedTick = w.tick;
    rouse(w, u, enemy, 11);
  }
}

/** Emplacements shoot back, so waves deal with them before moving on. */
function gunNear(w: World, u: SimUnit): SimBuilding | null {
  let best: SimBuilding | null = null, bestD = 6.5;
  for (const b of w.buildingList) {
    if (b.dead || !b.def.weapon || !isPlayerSide(b.faction)) continue;
    const d = edgeDistance(u.x, u.y, b);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

// --- foragers ------------------------------------------------------------------------

function homeBuilding(w: World, u: SimUnit, a: AntBrain): SimBuilding | null {
  const own = w.buildings.get(a.homeId);
  if (own && !own.dead && own.faction === 'ants') return own;
  let best: SimBuilding | null = null, bestD = Infinity;
  for (const b of w.buildingList) {
    if (b.dead || b.faction !== 'ants' || !b.def.dropOff) continue;
    const d = Math.hypot(b.x - u.x, b.y - u.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  a.homeId = best ? best.id : 0;
  return best;
}

function forage(w: World, colony: Colony, u: SimUnit, a: AntBrain): void {
  const home = homeBuilding(w, u, a);
  if ((w.tick + u.id) % 6 === 0) {
    let danger: SimUnit | null = null;
    for (const v of w.near(u.x, u.y, 6, near)) if (isPlayerSide(v.faction) && v.def.weapon && v.type !== 'worker' && !v.concealed) danger = danger ?? v;
    const hit = u.attackerTick > w.tick - 8 ? w.target(u.attacker) : null;
    if (danger || hit) {
      if (w.tick >= a.fleeUntil) releaseSlot(w, u);
      a.fleeUntil = w.tick + seconds(4);
      rouse(w, u, (danger ?? hit)!.id, 13);
    }
  }
  if (w.tick < a.fleeUntil) {
    if (home && rectDistance(u.x, u.y, home.tx, home.ty, home.size) > 1.2) {
      goBuilding(w, u, home);
      u.activity = 'moving';
      if (u.pathState !== 'unreachable') return;
    }
    halt(u);
    u.activity = 'idle';
    return;
  }
  if (u.carrying && (u.carrying.amount >= (u.def.carry ?? 0) || a.waiting)) {
    const amount = u.carrying.amount;
    const r = deliver(w, u);
    if (r === 'done') {
      a.waiting = false;
      colony.food += amount;
    } else if (r === 'noDepot') wanderFrom(w, u, a);
    return;
  }
  let node = w.nodes.get(u.lastNode) ?? null;
  if (!node || node.resource !== 'food' || node.amount <= 0 || node.flooded) {
    node = null;
    if (w.tick >= a.timer) {
      a.timer = w.tick + seconds(2);
      const c = home ?? u;
      node = findNode(w, u, 'food', c.x, c.y, 60, true);
    }
    if (!node) {
      if (u.carrying) a.waiting = true;
      else wanderFrom(w, u, a);
      return;
    }
    u.lastNode = node.id;
  }
  const r = harvest(w, u, node);
  if (r === 'done' && u.carrying) a.waiting = true;
  if (r === 'noNode') u.lastNode = 0;
}

// --- scouts ----------------------------------------------------------------------------

function scout(w: World, colony: Colony, u: SimUnit, a: AntBrain): void {
  if (!a.report && (w.tick + u.id) % 5 === 0) {
    const seen = playerAssetNear(w, u);
    if (seen) {
      a.report = seen;
      a.fleeUntil = w.tick + seconds(1.5);
    }
  }
  const homeward = a.report ? w.tick >= a.fleeUntil : a.leg >= a.route.length;
  if (a.report && !homeward) {
    halt(u);
    u.activity = 'idle';
    u.lookAt = Math.atan2(a.report.y - u.y, a.report.x - u.x);
    return;
  }
  if (homeward) {
    const home = w.buildings.get(a.homeId);
    const there = home && !home.dead ? rectDistance(u.x, u.y, home.tx, home.ty, home.size) < 1.1 : Math.hypot(a.homeX - u.x, a.homeY - u.y) < 1.5;
    if (there || u.pathState === 'unreachable') {
      if (a.report) colony.reportSeen(a.report);
      w.removeUnit(u);
      return;
    }
    if (home && !home.dead) goBuilding(w, u, home);
    else goPoint(w, u, a.homeX, a.homeY);
    u.activity = 'moving';
    return;
  }
  const p = a.route[a.leg];
  if (Math.hypot(p.x - u.x, p.y - u.y) < 1.6 || u.pathState === 'unreachable' || u.stuck >= 3) {
    a.leg++;
    halt(u);
    u.pathState = 'ok';
    return;
  }
  goPoint(w, u, p.x, p.y, -1, 0.85);
  u.activity = 'moving';
}

function playerAssetNear(w: World, u: SimUnit): { x: number; y: number } | null {
  const r = u.def.vision;
  for (const b of w.buildingList) if (!b.dead && isPlayerSide(b.faction) && edgeDistance(u.x, u.y, b) < r) return { x: b.x, y: b.y };
  for (const v of w.near(u.x, u.y, r * 0.8, near)) if (isPlayerSide(v.faction) && !v.concealed) return { x: v.x, y: v.y };
  return null;
}
