import { TICK_SECONDS, type HazardState } from '../shared/types';
import { isArmed, isPlayerSide, edgeDistance, rectDistance, type AntBrain, type AntGroup, type SimBuilding, type SimUnit, type Target } from './entities';
import { engage, fire, hostile, lieDown, pickTarget, validTarget } from './combat';
import { deliver, findNode, harvest, releaseSlot } from './economy';
import { hazardDistance, hazardFlank } from './hazards';
import { goBuilding, goPoint, halt } from './movement';
import type { Colony } from './colony';
import { seconds, type World } from './world';

/** Individual ant behaviour. Group and colony decisions live in colony.ts. */

const NOTICE_GROUP = 7;
const CHASE_LIMIT = seconds(8);
const near: SimUnit[] = [];

export function updateAnt(w: World, colony: Colony, u: SimUnit): void {
  const a = u.ant!;
  if (u.asleep) {
    halt(u);
    u.anchored = true;
    u.activity = 'idle';
    return;
  }
  if (lieDown(w, u)) return;
  if (u.skyward && spitUp(w, u)) return;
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
    case 'tunneler':
      tunnel(w, colony, u, a);
      break;
    case 'queen':
      holdCourt(w, u, a);
      break;
    default:
      defendHome(w, u, a);
  }
}

// --- anti-air ------------------------------------------------------------------

/** Rears up in plain sight before it spits, so a pilot who looks can still leave. */
function spitUp(w: World, u: SimUnit): boolean {
  const weapon = u.def.airWeapon!;
  let t: SimUnit | null = null;
  if (u.windupStart >= 0) {
    const cur = w.units.get(u.target ?? 0);
    if (cur && !cur.dead && cur.air && edgeDistance(u.x, u.y, cur) <= weapon.range + 1) t = cur;
  } else if (u.cooldown <= 0 && (w.tick + u.id) % 4 === 0) {
    let best = weapon.range;
    for (const v of w.near(u.x, u.y, weapon.range + 1, near)) {
      if (!v.air || !hostile(u, v)) continue;
      const d = edgeDistance(u.x, u.y, v);
      if (d <= best) {
        best = d;
        t = v;
      }
    }
  }
  if (!t) {
    u.windupStart = -1;
    u.windup = 0;
    return false;
  }
  if (u.windupStart < 0) u.windupStart = w.tick;
  halt(u);
  u.anchored = true;
  u.activity = 'attacking';
  u.target = t.id;
  u.lookAt = Math.atan2(t.y - u.y, t.x - u.x);
  u.windup = Math.min(1, ((w.tick - u.windupStart) * TICK_SECONDS) / weapon.windup!);
  if (u.windup < 1) return true;
  fire(w, u, weapon, t);
  u.cooldown = weapon.cooldown;
  u.windupStart = -1;
  u.windup = 0;
  return true;
}

// --- fighting ------------------------------------------------------------------

/** Tell nearby fighters who is attacking, so that they respond together. */
export function rouse(w: World, u: SimUnit | SimBuilding, enemy: number, radius: number): void {
  for (const v of w.near(u.x, u.y, radius, near)) {
    if (v === u || !v.ant || v.faction !== 'ants' || v.asleep || v.target || v.ant.role === 'forager' || v.ant.role === 'scout') continue;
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
  if (u.def.frontArmor) return keepDoor(w, u, a);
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

/**
 * A Nest Guard bites whoever comes to the door and turns its plate toward one
 * attacker at a time. It is slow to turn, so a second group gets a free flank.
 */
function keepDoor(w: World, u: SimUnit, a: AntBrain): void {
  const t = acquire(w, u, a, a.leash + 1, true);
  const near = t && edgeDistance(a.homeX, a.homeY, t) <= a.leash ? t : null;
  let face = w.target(a.faceId);
  if (!face || w.tick >= a.faceUntil) {
    const hit = u.attackerTick > w.tick - seconds(2) ? w.target(u.attacker) : null;
    face = near ?? hit;
    a.faceId = face ? face.id : 0;
    a.faceUntil = w.tick + seconds(3.5);
  }
  if (near) {
    engage(w, u, near, true);
    if (u.activity === 'attacking') return;
  } else {
    u.target = null;
    if (Math.hypot(a.homeX - u.x, a.homeY - u.y) > 0.9 && u.stuck < 4 && u.pathState !== 'unreachable') {
      goPoint(w, u, a.homeX, a.homeY);
      u.activity = 'moving';
      return;
    }
    halt(u);
    u.pathState = 'ok';
    u.activity = 'idle';
  }
  u.anchored = true;
  if (face) u.lookAt = Math.atan2(face.y - u.y, face.x - u.x);
  else {
    const home = w.buildings.get(a.homeId);
    if (home && !home.dead) u.lookAt = Math.atan2(u.y - home.y, u.x - home.x);
  }
}

/** The Queen never chases. Once the entrance is lost to the player she goes below. */
function holdCourt(w: World, u: SimUnit, a: AntBrain): void {
  if (u.aura) {
    const t = acquire(w, u, a, a.leash + 1, false);
    if (t && edgeDistance(a.homeX, a.homeY, t) <= a.leash) {
      engage(w, u, t, true);
      return;
    }
    u.target = null;
    if (Math.hypot(a.homeX - u.x, a.homeY - u.y) > 1.2) {
      goPoint(w, u, a.homeX, a.homeY);
      u.activity = 'moving';
    } else {
      halt(u);
      u.activity = 'idle';
    }
    return;
  }
  const home = homeBuilding(w, u, a);
  if (!a.timer) a.timer = w.tick + seconds(20);
  if (!home || rectDistance(u.x, u.y, home.tx, home.ty, home.size) < u.radius + 0.5 || w.tick > a.timer || u.pathState === 'unreachable') return w.leave(u);
  u.target = null;
  goBuilding(w, u, home, 1.6);
  u.activity = 'moving';
}

const DIG_SECONDS = 2.5;

/** Walks to its digging spot, fighting only what stands in the way, then disappears. */
function tunnel(w: World, colony: Colony, u: SimUnit, a: AntBrain): void {
  const p = a.route[0];
  if (Math.hypot(p.x - u.x, p.y - u.y) < 1 || a.waiting || u.stuck >= 6 || u.pathState === 'unreachable') {
    a.waiting = true;
    halt(u);
    u.anchored = true;
    u.target = null;
    u.activity = 'digging';
    u.workTimer += TICK_SECONDS;
    if (u.workTimer >= DIG_SECONDS) colony.goUnder(u);
    return;
  }
  const t = acquire(w, u, a, 1.8, false);
  if (t && w.tick >= a.ignoreUntil && pursue(w, u, a, t)) return;
  advance(w, u, a, () => goPoint(w, u, p.x, p.y));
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
  // Flyers bound for the Haulers do not stop for the first soldier they see.
  let t = acquire(w, u, a, u.air && g.target === 'gatherers' && !u.attacker ? 3.5 : NOTICE_GROUP, false);
  const goal = colony.groupGoal(g);
  if (!t && goal.target && edgeDistance(u.x, u.y, goal.target) < 6 && validTarget(w, u, goal.target)) t = goal.target;
  if (!t && !u.air && w.tick >= a.ignoreUntil) t = gunNear(w, u);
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
  if (goal.machine) return swarmMachine(w, u, a, goal.machine);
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

/** Climb into the works: enough of them stop the machine. */
function swarmMachine(w: World, u: SimUnit, a: AntBrain, h: HazardState): void {
  if (hazardDistance(h, u.x, u.y) < 1.5) {
    halt(u);
    u.target = null;
    u.activity = 'attacking';
    u.lookAt = Math.atan2(h.y - u.y, h.x - u.x);
    return;
  }
  const p = hazardFlank(h, u.x, u.y);
  advance(w, u, a, () => goPoint(w, u, p.x, p.y));
  if (u.pathState === 'unreachable') wanderFrom(w, u, a);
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
    if (b.dead || !b.weapon || !isPlayerSide(b.faction)) continue;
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
  if (own && !own.dead && own.faction === u.faction) return own;
  let best: SimBuilding | null = null, bestD = Infinity;
  for (const b of w.buildingList) {
    if (b.dead || b.faction !== u.faction || !b.def.dropOff) continue;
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
    for (const v of w.near(u.x, u.y, 6, near)) {
      const enemy = u.faction === 'ants' ? isPlayerSide(v.faction) && isArmed(v) && !v.concealed : v.faction === 'ants' && isArmed(v);
      if (enemy) danger = danger ?? v;
    }
    const hit = u.attackerTick > w.tick - 8 ? w.target(u.attacker) : null;
    if (danger || hit) {
      if (w.tick >= a.fleeUntil) releaseSlot(w, u);
      a.fleeUntil = w.tick + seconds(4);
      if (u.faction === 'ants') rouse(w, u, (danger ?? hit)!.id, 13);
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
      if (u.faction === 'ants') colony.food += amount;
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
