import { TICK_SECONDS } from '../shared/types';
import type { SimBuilding, SimNode, SimUnit } from './entities';
import { FIELD_BUILDING, FIELD_NODE, FIELD_POINT, Nav, type Field, type FollowResult, type Profile } from './nav';
import type { World } from './world';

const GOAL_UNIT = 3;
const PATH_REFRESH = 5;
const EJECT_SPEED = 7;

// --- goals (set by unit brains, consumed by moveUnits) ----------------------

function setGoal(w: World, u: SimUnit, kind: number, id: number, x: number, y: number, scale: number): void {
  if (!u.moving || u.goalKind !== kind || u.goalId !== id || Math.abs(u.goalX - x) + Math.abs(u.goalY - y) > 0.01) {
    u.wpTick = 0;
    u.pathDist = Infinity;
    u.ownPath = false;
    if (!u.moving) {
      u.checkX = u.x;
      u.checkY = u.y;
      u.checkTick = w.tick + 16;
      u.stuck = 0;
    }
    u.goalKind = kind;
    u.goalId = id;
    u.goalX = x;
    u.goalY = y;
    if (u.pathState === 'unreachable') u.pathState = 'pending';
  }
  u.moving = true;
  u.speedScale = scale;
}

/** Walk to a point. `shared` is the nav node of the group's common goal. */
export function goPoint(w: World, u: SimUnit, x: number, y: number, shared = -1, scale = 1): void {
  setGoal(w, u, FIELD_POINT, shared, x, y, scale);
}
export function goBuilding(w: World, u: SimUnit, b: SimBuilding, scale = 1): void {
  setGoal(w, u, FIELD_BUILDING, b.id, b.x, b.y, scale);
}
export function goNode(w: World, u: SimUnit, n: SimNode, scale = 1): void {
  setGoal(w, u, FIELD_NODE, n.id, n.x, n.y, scale);
}
export function goUnit(w: World, u: SimUnit, t: SimUnit, scale = 1): void {
  // Follow a sampled position so chasers of one target share a path field.
  const keep = u.moving && u.goalKind === GOAL_UNIT && u.goalId === t.id && Math.hypot(u.goalX - t.x, u.goalY - t.y) < 1.4;
  setGoal(w, u, GOAL_UNIT, t.id, keep ? u.goalX : t.x, keep ? u.goalY : t.y, scale);
}
export function halt(u: SimUnit): void {
  u.moving = false;
  u.stuck = 0;
  u.breach = 0;
}

// --- shared fields -----------------------------------------------------------

export function buildingField(w: World, profile: Profile, b: SimBuilding): Field {
  return w.nav.field(Nav.key(FIELD_BUILDING, b.id, profile), profile, () => {
    const out: number[] = [];
    const lead = profile & 1;
    for (let j = b.ty - lead; j < b.ty + b.size; j++) for (let i = b.tx - lead; i < b.tx + b.size; i++) out.push(j * w.nav.w + i);
    return out;
  });
}

export function nodeField(w: World, profile: Profile, n: SimNode): Field {
  return w.nav.field(Nav.key(FIELD_NODE, n.id, profile), profile, () => {
    if (!n.tiles.length) return [w.nav.startNode(profile, n.x, n.y)];
    if (!(profile & 1)) return [...n.tiles];
    // Wide bodies stand on tile corners: every 2x2 block that touches the pile.
    const out = new Set<number>();
    for (const t of n.tiles) for (const k of [t, t - 1, t - w.nav.w, t - w.nav.w - 1]) out.add(k);
    return [...out];
  });
}

const result: FollowResult = { status: 'ok', x: 0, y: 0, dist: 0, breach: 0 };

function refreshWaypoint(w: World, u: SimUnit): void {
  const nav = w.nav;
  if (u.air) return flyStraight(w, u);
  const r = u.radius + 0.02;
  u.breach = 0;
  u.wpTick = w.tick + PATH_REFRESH + (u.id % 3);
  let field: Field;
  if (u.goalKind === FIELD_POINT || u.goalKind === GOAL_UNIT) {
    const chase = u.goalKind === GOAL_UNIT;
    const t = chase ? w.units.get(u.goalId) : null;
    const gx = t ? t.x : u.goalX, gy = t ? t.y : u.goalY;
    const d = Math.hypot(gx - u.x, gy - u.y);
    const cost = nav.cost[u.profile];
    if (d < 16) {
      const limit = Math.max(14, cost[nav.nodeAt(u.profile, u.x, u.y)], cost[nav.nodeAt(u.profile, gx, gy)]);
      if (nav.clearLine(u.profile, u.x, u.y, gx, gy, u.radius, limit)) {
        u.wpX = gx;
        u.wpY = gy;
        u.wpFinal = true;
        u.pathDist = d;
        u.pathState = 'ok';
        return;
      }
    }
    if (chase) field = nav.pointField(u.profile, nearNode(w, u.profile, u.goalX, u.goalY));
    else {
      if (u.goalId >= 0 && !u.ownPath) {
        // Never switch back: the two paths may lead around different sides of an obstacle.
        const left = nav.distance(nav.pointField(u.profile, u.goalId), u.x, u.y);
        u.ownPath = left !== null && left < 7;
      }
      field = nav.pointField(u.profile, u.goalId >= 0 && !u.ownPath ? u.goalId : nearNode(w, u.profile, u.goalX, u.goalY));
    }
  } else if (u.goalKind === FIELD_BUILDING) {
    const b = w.buildings.get(u.goalId);
    if (!b || b.dead) return halt(u);
    field = buildingField(w, u.profile, b);
  } else {
    const n = w.nodes.get(u.goalId);
    if (!n) return halt(u);
    field = nodeField(w, u.profile, n);
  }
  nav.follow(field, u.x, u.y, r, result);
  u.pathState = result.status;
  if (result.status === 'pending') {
    u.wpTick = w.tick + 1;
    if (Math.hypot(u.wpX - u.x, u.wpY - u.y) > 3) {
      u.wpX = u.x;
      u.wpY = u.y;
    }
    u.wpFinal = false;
    return;
  }
  u.wpX = result.x;
  u.wpY = result.y;
  u.wpFinal = false;
  u.pathDist = result.dist;
  u.breach = result.breach;
}

/** Nothing is in the way up there. */
function flyStraight(w: World, u: SimUnit): void {
  const t = u.goalKind === GOAL_UNIT ? w.units.get(u.goalId) : null;
  u.breach = 0;
  u.wpTick = w.tick + 2;
  u.wpX = t ? t.x : u.goalX;
  u.wpY = t ? t.y : u.goalY;
  u.wpFinal = true;
  u.pathDist = Math.hypot(u.wpX - u.x, u.wpY - u.y);
  u.pathState = 'ok';
}

function nearNode(w: World, profile: Profile, x: number, y: number): number {
  const n = w.nav.startNode(profile, x, y, 6);
  return n >= 0 ? n : w.nav.nodeAt(profile, x, y);
}

// --- integration ---------------------------------------------------------------

const nearby: SimUnit[] = [];

/** Workers on the same kind of errand slip past each other (classic mining rule). */
function onErrand(u: SimUnit): boolean {
  if (u.ant) return u.ant.role === 'forager';
  const k = u.def.gatherPerSecond && u.orders.length ? u.orders[0].kind : null;
  return k === 'gather' || k === 'return';
}

function mass(u: SimUnit): number {
  if (u.stranded) return 1000;
  let m = u.def.vehicle ? 9 : u.radius > 0.5 ? 6 : 1;
  if (u.convoy) return m * 5;
  if (u.anchored) m *= 4;
  else if (!u.moving) m *= 0.3;
  return m;
}

export function turnToward(from: number, to: number, max: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  const a = Math.abs(d) <= max ? to : from + Math.sign(d) * max;
  return Math.atan2(Math.sin(a), Math.cos(a));
}
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

export function moveUnits(w: World): void {
  const dt = TICK_SECONDS;
  const nav = w.nav;
  const { terrain } = w;
  for (const u of w.unitList) {
    if (u.dead) continue;
    if (u.ejecting) {
      eject(w, u);
      continue;
    }
    if (u.stranded) continue;

    let dvx = 0, dvy = 0, heading = NaN;
    const tile = nav.tileAt(u.x, u.y);
    if (u.moving) {
      const toWp = Math.hypot(u.wpX - u.x, u.wpY - u.y);
      if (w.tick >= u.wpTick || (!u.wpFinal && toWp < 0.3)) refreshWaypoint(w, u);
    }
    if (u.moving) {
      const dx = u.wpX - u.x, dy = u.wpY - u.y;
      const d = Math.hypot(dx, dy);
      const sticky = w.tick < u.slowUntil ? (u.def.armor >= 3 ? 0.6 : 0.38) : 1;
      const top = u.air ? u.def.speed * u.speedScale : u.def.speed * terrain.speed[tile] * (nav.flooded[tile] ? 0.55 : 1) * u.speedScale * sticky;
      if (d > 0.02) {
        const ux = dx / d, uy = dy / d;
        let speed = u.wpFinal ? Math.min(top, d * 5 + 0.15) : top;
        heading = Math.atan2(uy, ux);
        if (u.def.vehicle && !u.air) speed *= Math.max(0.05, Math.cos(Math.min(1.5, angleDiff(u.facing, heading))));
        dvx = ux * speed;
        dvy = uy * speed;
        if (!u.air && w.tick >= u.ghostUntil) {
          const side = avoid(w, u, ux, uy, u.wpFinal ? d : 99);
          if (side !== 0) {
            const s = Math.abs(side);
            const px = -uy * Math.sign(side), py = ux * Math.sign(side);
            if (nav.circleFree(u.x + px * 0.4, u.y + py * 0.4, u.radius)) {
              dvx = (ux * (1 - 0.55 * s) + px * s) * speed;
              dvy = (uy * (1 - 0.55 * s) + py * s) * speed;
            }
          }
        }
      }
      watchProgress(w, u, top, d);
    }
    const blend = u.air ? 0.16 : u.def.vehicle ? 0.25 : 0.45;
    u.vx += (dvx - u.vx) * blend;
    u.vy += (dvy - u.vy) * blend;
    if (!u.moving && Math.abs(u.vx) + Math.abs(u.vy) < 0.05) u.vx = u.vy = 0;

    let nx = u.x + u.vx * dt, ny = u.y + u.vy * dt;
    w.near(u.x, u.y, u.radius + 0.9, nearby);
    if (nearby.length > 1) {
      let px = 0, py = 0;
      const mu = mass(u);
      const errand = onErrand(u);
      const ghost = w.tick < u.ghostUntil;
      for (const v of nearby) {
        if (v === u || v.air !== u.air || v.fallen > 0 || u.fallen > 0) continue;
        const reach = (u.radius + v.radius) * 0.96;
        let dx = nx - v.x, dy = ny - v.y;
        let d = Math.hypot(dx, dy);
        if (d >= reach) continue;
        const friends = (u.faction === 'ants') === (v.faction === 'ants');
        if (errand && friends && onErrand(v)) continue;
        if (d < 1e-3) {
          const a = (u.id * 2.399) % (Math.PI * 2);
          dx = Math.cos(a) * 0.01;
          dy = Math.sin(a) * 0.01;
          d = 0.01;
        }
        const overlap = reach - d;
        if (overlap < 0.015) continue;
        const mv = mass(v);
        let k = (mv / (mu + mv)) * 0.6 * overlap;
        if (friends && (ghost || w.tick < v.ghostUntil) && (u.moving || v.moving)) k *= 0.15;
        px += (dx / d) * k;
        py += (dy / d) * k;
      }
      const len = Math.hypot(px, py);
      if (len > 0) {
        const cap = u.def.vehicle ? 0.07 : 0.15;
        const s = len > cap ? cap / len : 1;
        nx += px * s;
        ny += py * s;
      }
    }
    if (nx !== u.x || ny !== u.y) place(w, u, nx, ny);

    const turn = (u.def.turnRate ?? (u.air && u.def.vehicle ? 4.5 : u.def.vehicle && u.radius > 0.5 ? 2.6 : u.radius > 0.5 ? 5 : 11)) * dt;
    if (!Number.isNaN(heading)) u.facing = turnToward(u.facing, heading, turn);
    else if (!Number.isNaN(u.lookAt) && !u.def.turret) u.facing = turnToward(u.facing, u.lookAt, turn);
    if (!u.def.turret) u.aim = u.facing;
    else if (Number.isNaN(u.lookAt)) u.aim = turnToward(u.aim, u.facing, 3 * dt);
    else u.aim = turnToward(u.aim, u.lookAt, 4.5 * dt);

    const now = nav.tileAt(u.x, u.y);
    u.inCover = terrain.cover[now] === 1 && !u.def.vehicle && !u.air;
    u.slowed = w.tick < u.slowUntil;
  }
}

/** Signed sidestep strength around somebody standing in the way, 0 if clear. */
function avoid(w: World, u: SimUnit, ux: number, uy: number, goalDist: number): number {
  const look = u.radius + 1.3;
  w.near(u.x + ux * 0.6, u.y + uy * 0.6, look, nearby);
  if (nearby.length < 2) return 0;
  const errand = onErrand(u);
  let best = 0, bestF = Infinity;
  for (const v of nearby) {
    if (v === u || v.air || v.fallen > 0 || v.id === u.target) continue;
    if (errand && onErrand(v)) continue;
    const rx = v.x - u.x, ry = v.y - u.y;
    const f = rx * ux + ry * uy;
    if (f <= 0.05 || f > look + v.radius || f > goalDist + 0.2) continue;
    const lat = ux * ry - uy * rx;
    const width = u.radius + v.radius + 0.08;
    if (Math.abs(lat) >= width) continue;
    const along = v.vx * ux + v.vy * uy;
    if (along > u.def.speed * 0.5) continue; // walking the same way fast enough
    if (f < bestF) {
      bestF = f;
      const headOn = along < -0.3;
      const dir = Math.abs(lat) < 0.12 ? (headOn || (u.id + v.id) & 1 ? 1 : -1) : lat > 0 ? -1 : 1;
      best = dir * Math.min(0.95, 0.35 + (1 - f / (look + v.radius)) * 0.8);
    }
  }
  return best;
}

function watchProgress(w: World, u: SimUnit, speed: number, wpDist: number): void {
  if (w.tick < u.checkTick) return;
  const moved = Math.hypot(u.x - u.checkX, u.y - u.checkY);
  const waiting = u.pathState === 'pending';
  if (!waiting && wpDist > 0.15 && moved < speed * 16 * TICK_SECONDS * 0.28) {
    u.stuck++;
    u.ghostUntil = w.tick + 26;
    u.wpTick = 0;
    if (u.stuck % 4 === 3) {
      // Shake loose from symmetric jams.
      const a = w.rng.range(0, Math.PI * 2);
      u.vx += Math.cos(a) * u.def.speed;
      u.vy += Math.sin(a) * u.def.speed;
    }
  } else if (u.stuck > 0 && !waiting) u.stuck--;
  u.checkX = u.x;
  u.checkY = u.y;
  u.checkTick = w.tick + 16;
}

/** Move to a new position while staying clear of solid tiles. */
function place(w: World, u: SimUnit, nx: number, ny: number): void {
  if (u.air) {
    u.x = Math.max(1, Math.min(w.nav.w - 1, nx));
    u.y = Math.max(1, Math.min(w.nav.h - 1, ny));
    return;
  }
  const { solid, w: width, h: height } = w.nav;
  const r = u.radius;
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    const x0 = Math.floor(nx - r), x1 = Math.floor(nx + r), y0 = Math.floor(ny - r), y1 = Math.floor(ny + r);
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const outside = i < 0 || j < 0 || i >= width || j >= height;
        if (!outside && !solid[j * width + i]) continue;
        const cx = Math.max(i, Math.min(i + 1, nx)), cy = Math.max(j, Math.min(j + 1, ny));
        const dx = nx - cx, dy = ny - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 < 1e-8) {
          // Centre crossed into the tile: cancel the step.
          nx = u.x;
          ny = u.y;
          continue;
        }
        const d = Math.sqrt(d2);
        nx = cx + (dx / d) * (r + 1e-4);
        ny = cy + (dy / d) * (r + 1e-4);
      }
    }
    if (!hit) break;
  }
  if (solid[w.nav.tileAt(nx, ny)]) {
    if (solid[w.nav.tileAt(u.x, u.y)]) w.startEject(u);
    return;
  }
  u.x = nx;
  u.y = ny;
}

function eject(w: World, u: SimUnit): void {
  const dx = u.ejectX - u.x, dy = u.ejectY - u.y;
  const d = Math.hypot(dx, dy);
  const step = EJECT_SPEED * TICK_SECONDS;
  if (d <= step) {
    u.x = u.ejectX;
    u.y = u.ejectY;
    u.ejecting = false;
    u.vx = u.vy = 0;
    if (!w.nav.circleFree(u.x, u.y, u.radius * 0.98)) w.startEject(u);
    return;
  }
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
}
