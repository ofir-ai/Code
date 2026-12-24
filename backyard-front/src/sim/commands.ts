import { BUILDING_DEFS, MAX_QUEUE, UNIT_DEFS } from '../shared/catalog';
import type { Command, CommandResult, FailCode, PlacementCheck } from '../shared/commands';
import { SURFACES, SURFACE_DEFS } from '../shared/terrain';
import { FOG_HIDDEN, type BuildingType, type EntityId, type PlayerBuildingType, type PlayerUnitType, type UnitType } from '../shared/types';
import { buildingExplored } from './combat';
import { livingPlayerUnits, nodeReachable, queuedUnits } from './economy';
import { isPlayerSide, rectDistance, type Order, type SimBuilding, type SimUnit } from './entities';
import { assignSlots } from './formation';
import { halt } from './movement';
import { clearJob } from './units';
import type { World } from './world';

const fail = (code: FailCode, message: string): CommandResult => ({ ok: false, code, message });
const OK: CommandResult = { ok: true };

const article = (name: string): string => (/^[AEIOU]/.test(name) ? `an ${name}` : `a ${name}`);

export function issueCommand(w: World, c: Command): CommandResult {
  switch (c.type) {
    case 'train':
      return train(w, c.building, c.unit);
    case 'cancelTrain':
      return cancelTrain(w, c.building, c.index);
    case 'setRally':
      return setRally(w, c.building, c.x, c.y, c.target ?? null);
    case 'demolish':
      return demolish(w, c.building);
    default:
  }
  const units = ownUnits(w, c.units);
  if (!units.length) return fail('noUnits', 'No units selected.');
  switch (c.type) {
    case 'move':
    case 'attackMove':
    case 'patrol':
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return fail('outOfBounds', 'That spot is off the map.');
      return moveGroup(w, units, c.type, c.x, c.y, !!c.queue);
    case 'attack':
      return attack(w, units, c.target, !!c.queue);
    case 'follow':
      return follow(w, units, c.target, !!c.queue);
    case 'gather':
      return gather(w, units, c.node, !!c.queue);
    case 'returnCargo':
      return returnCargo(w, units, c.depot, !!c.queue);
    case 'repair':
      return repair(w, units, c.target, !!c.queue);
    case 'build':
      return build(w, units, c.building, c.tx, c.ty, !!c.queue);
    case 'stop':
      for (const u of units) replaceOrders(w, u, []);
      return OK;
    case 'hold':
      for (const u of units) replaceOrders(w, u, [{ kind: 'hold', x: u.x, y: u.y, shared: -1 }]);
      return OK;
  }
}

function ownUnits(w: World, ids: readonly EntityId[]): SimUnit[] {
  const out: SimUnit[] = [];
  for (const id of ids) {
    const u = w.units.get(id);
    if (u && !u.dead && u.faction === 'player' && !u.stranded && !u.convoy && !out.includes(u)) out.push(u);
  }
  return out;
}

function replaceOrders(w: World, u: SimUnit, orders: Order[]): void {
  clearJob(w, u);
  halt(u);
  u.pathState = 'ok';
  u.batch = 0;
  u.orders = orders;
  u.anchorX = u.x;
  u.anchorY = u.y;
  if (!orders.length) u.activity = 'idle';
}

export function giveOrder(w: World, u: SimUnit, order: Order, queue: boolean): void {
  if (queue && u.orders.length) u.orders.push(order);
  else replaceOrders(w, u, [order]);
}

// --- travel ----------------------------------------------------------------------

function moveGroup(w: World, units: SimUnit[], kind: 'move' | 'attackMove' | 'patrol', x: number, y: number, queue: boolean): CommandResult {
  const nav = w.nav;
  x = Math.max(1.2, Math.min(nav.w - 1.2, x));
  y = Math.max(1.2, Math.min(nav.h - 1.2, y));
  // Units may be split over disconnected areas; each area gets its own closest goal.
  const groups = new Map<number, { goal: { x: number; y: number }; members: SimUnit[] }>();
  const stranded: SimUnit[] = [];
  for (const u of units) {
    const start = nav.startNode(u.profile, u.x, u.y, 6);
    const comp = start >= 0 ? nav.component(u.profile, start) : 0;
    const node = comp ? reachableGoal(w, u, comp, x, y) : -1;
    if (node < 0) {
      stranded.push(u);
      continue;
    }
    const key = node * 4 + u.profile;
    const exact = nav.nodeAt(u.profile, x, y) === node;
    const g = groups.get(key) ?? { goal: exact ? { x, y } : { x: nav.nodeX(u.profile, node), y: nav.nodeY(u.profile, node) }, members: [] };
    g.members.push(u);
    groups.set(key, g);
  }
  const small = [...groups.values()];
  if (!small.length) {
    w.orderFailed(units, 'unreachable', 'There is no way to get there.', x, y);
    return fail('unreachable', 'There is no way to get there.');
  }
  // Tanks and infantry clicking the same open spot form up together.
  const merged: { goal: { x: number; y: number }; members: SimUnit[] }[] = [];
  for (const g of small) {
    const same = merged.find((m) => Math.hypot(m.goal.x - g.goal.x, m.goal.y - g.goal.y) < 1.6);
    if (same) same.members.push(...g.members);
    else merged.push({ goal: g.goal, members: [...g.members] });
  }
  for (const g of merged) {
    const batch = w.nextBatch();
    const slots = assignSlots(w, g.members, g.goal.x, g.goal.y);
    for (const u of g.members) {
      const s = slots.get(u)!;
      const shared = g.members.length > 2 ? nav.startNode(u.profile, g.goal.x, g.goal.y, 6) : -1;
      const order: Order = { kind, x: s.x, y: s.y, shared, batch };
      if (kind === 'patrol') {
        const last = queue ? lastPoint(u) : u;
        order.bx = last.x;
        order.by = last.y;
      }
      giveOrder(w, u, order, queue);
    }
  }
  if (stranded.length) w.orderFailed(stranded, 'unreachable', 'Some units cannot get there.', x, y);
  return OK;
}

function lastPoint(u: SimUnit): { x: number; y: number } {
  for (let k = u.orders.length - 1; k >= 0; k--) {
    const o = u.orders[k];
    if (o.x !== undefined && o.y !== undefined) return { x: o.x, y: o.y };
  }
  return u;
}

/**
 * Where a click ends up for one unit: the spot itself, the nearest edge when
 * the click landed on an obstacle, or -1 when it is open ground they cannot reach.
 */
function reachableGoal(w: World, u: SimUnit, comp: number, x: number, y: number): number {
  const nav = w.nav;
  const n = nav.nodeAt(u.profile, x, y);
  if (nav.component(u.profile, n) === comp) return n;
  const tile = nav.tileAt(x, y);
  const open = !nav.solid[tile] && !(u.profile & 1);
  return nav.nearestInComponent(u.profile, comp, x, y, open ? 2 : 9);
}

// --- combat ------------------------------------------------------------------------

function attack(w: World, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const t = w.target(target);
  if (!t) return fail('invalidTarget', 'That target is gone.');
  if (t.faction !== 'ants') return fail('invalidTarget', 'You can only attack ants and their structures.');
  if (t.kind === 'unit' ? !t.spotted : !buildingExplored(w, t)) return fail('invalidTarget', 'That target is out of sight.');
  if (!units.some((u) => u.def.weapon)) return fail('cannotAttack', 'These units cannot attack.');
  for (const u of units) giveOrder(w, u, { kind: 'attack', target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

function follow(w: World, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const t = w.units.get(target);
  if (!t || t.dead || t.faction === 'ants') return fail('invalidTarget', 'Pick a friendly unit to follow.');
  const others = units.filter((u) => u !== t);
  if (!others.length) return fail('invalidTarget', 'A unit cannot follow itself.');
  for (const u of others) giveOrder(w, u, { kind: 'follow', target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

// --- work -----------------------------------------------------------------------------

function workersOf(units: SimUnit[]): SimUnit[] {
  return units.filter((u) => u.def.buildSpeed);
}

function gather(w: World, units: SimUnit[], node: EntityId, queue: boolean): CommandResult {
  const n = w.nodes.get(node);
  if (!n || n.amount <= 0) return fail('invalidTarget', 'Nothing left to gather there.');
  const workers = workersOf(units);
  if (!workers.length) return fail('needWorker', 'Only Haulers can gather.');
  if (n.resource === 'food') return fail('invalidTarget', 'Haulers have no use for crumbs.');
  if (n.flooded) return fail('flooded', 'That pile is under water.');
  if (w.fogAt(n.x, n.y) === FOG_HIDDEN) return fail('notExplored', 'Scout that area first.');
  if (!workers.some((u) => nodeReachable(w, u, n))) {
    w.orderFailed(workers, 'unreachable', 'Haulers cannot reach that pile.', n.x, n.y);
    return fail('unreachable', 'Haulers cannot reach that pile.');
  }
  for (const u of workers) giveOrder(w, u, { kind: 'gather', target: node, x: n.x, y: n.y, shared: -1 }, queue);
  const rest = units.filter((u) => !u.def.buildSpeed);
  if (rest.length) moveGroup(w, rest, 'move', n.x, n.y, queue);
  return OK;
}

function returnCargo(w: World, units: SimUnit[], depot: EntityId | undefined, queue: boolean): CommandResult {
  const loaded = units.filter((u) => u.carrying && u.carrying.amount > 0);
  if (!loaded.length) return fail('noCargo', 'No cargo to deliver.');
  if (depot !== undefined) {
    const b = w.buildings.get(depot);
    if (!b || b.dead || !b.def.dropOff || !isPlayerSide(b.faction)) return fail('invalidTarget', 'Cargo cannot be dropped off there.');
    if (!b.complete) return fail('incomplete', `The ${b.def.name} is not finished yet.`);
    if (b.flooded) return fail('flooded', `The ${b.def.name} is under water.`);
  } else if (!w.buildingList.some((b) => !b.dead && b.complete && b.def.dropOff && isPlayerSide(b.faction))) {
    return fail('noDepot', 'There is no depot to deliver to.');
  }
  for (const u of loaded) giveOrder(w, u, { kind: 'return', depot, target: depot, shared: -1 }, queue);
  return OK;
}

function repair(w: World, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const workers = workersOf(units);
  if (!workers.length) return fail('needWorker', 'Only Haulers can build and repair.');
  const t = w.target(target);
  if (!t || !isPlayerSide(t.faction)) return fail('invalidTarget', 'That cannot be repaired.');
  if (t.kind === 'unit' && !t.def.vehicle) return fail('invalidTarget', 'Haulers only repair vehicles and buildings.');
  if (t.hp >= t.maxHp && (t.kind === 'unit' || t.complete)) return fail('invalidTarget', `The ${t.def.name} is not damaged.`);
  const kind = t.kind === 'building' && !t.complete ? 'build' : 'repair';
  for (const u of workers) if (u !== t) giveOrder(w, u, { kind, target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

function build(w: World, units: SimUnit[], type: BuildingType, tx: number, ty: number, queue: boolean): CommandResult {
  const workers = workersOf(units);
  if (!workers.length) return fail('needWorker', 'Select a Hauler to build.');
  const why = buildProblem(w, type);
  if (why) return fail(why.code, why.message);
  const check = checkPlacement(w, type, tx, ty);
  if (!check.ok) return fail(check.code!, check.message!);
  const def = BUILDING_DEFS[type];
  const reachable = workers.some((u) => {
    const start = w.nav.startNode(u.profile, u.x, u.y, 6);
    return start >= 0 && w.nav.nearestInComponent(u.profile, w.nav.component(u.profile, start), tx + def.size / 2, ty + def.size / 2, def.size + 2) >= 0;
  });
  if (!reachable) return fail('unreachable', 'Haulers cannot reach that spot.');
  w.state.economy.plastic -= def.cost.plastic;
  w.state.economy.power -= def.cost.power;
  const b = w.createBuilding(type, 'player', tx, ty, false, null);
  w.emit({ type: 'buildingPlaced', id: b.id, building: type, faction: 'player', x: b.x, y: b.y });
  for (const u of workers) giveOrder(w, u, { kind: 'build', target: b.id, x: b.x, y: b.y, shared: -1 }, queue);
  return { ok: true, entity: b.id };
}

// --- placement and requirements ----------------------------------------------------

export function checkPlacement(w: World, type: BuildingType, tx: number, ty: number): PlacementCheck {
  const def = BUILDING_DEFS[type];
  const size = def.size;
  const tiles = new Array<boolean>(size * size).fill(true);
  let code: FailCode | undefined, message = '', rank = 0;
  const problem = (k: number, r: number, c: FailCode, m: string) => {
    if (k >= 0) tiles[k] = false;
    if (r > rank) {
      rank = r;
      code = c;
      message = m;
    }
  };
  const { terrain, nav } = w;
  const W = terrain.width, H = terrain.height;
  if (!Number.isInteger(tx) || !Number.isInteger(ty)) return { ok: false, code: 'outOfBounds', message: 'That spot is off the map.', tiles: tiles.fill(false) };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = tx + i, y = ty + j, k = j * size + i;
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) {
        problem(k, 9, 'outOfBounds', 'Too close to the edge of the map.');
        continue;
      }
      const t = y * W + x;
      if (w.state.fog[t] === FOG_HIDDEN) {
        // Do not leak what lies in unexplored ground.
        problem(k, 8, 'notExplored', 'Scout that area first.');
        continue;
      }
      if (nav.owner[t] > 0) problem(k, 7, 'blockedByBuilding', 'Another structure is in the way.');
      else if (nav.owner[t] < 0) problem(k, 6, 'tooCloseToNode', 'Too close to a resource pile.');
      else if (terrain.blocked[t]) problem(k, 5, 'blockedByTerrain', 'Something is in the way.');
      else if (!SURFACE_DEFS[SURFACES[terrain.surface[t]]].buildable) problem(k, 4, 'blockedByTerrain', `Cannot build on ${SURFACES[terrain.surface[t]] === 'tallgrass' ? 'tall grass' : SURFACES[terrain.surface[t]]}.`);
      else if (nav.flooded[t]) problem(k, 3, 'flooded', 'That ground is under water.');
    }
  }
  for (const n of w.nodes.values()) {
    if (rectDistance(n.x, n.y, tx, ty, size) >= n.radius + 0.5 || w.fogAt(n.x, n.y) === FOG_HIDDEN) continue;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (rectDistance(n.x, n.y, tx + i, ty + j, 1) < n.radius + 0.5) problem(j * size + i, 6, 'tooCloseToNode', 'Too close to a resource pile.');
  }
  for (const u of w.unitList) {
    if (u.dead) continue;
    const foreign = u.faction === 'ants' ? u.spotted : u.stranded || !!u.convoy;
    if (!foreign || rectDistance(u.x, u.y, tx, ty, size) >= u.radius) continue;
    const i = Math.max(0, Math.min(size - 1, Math.floor(u.x - tx))), j = Math.max(0, Math.min(size - 1, Math.floor(u.y - ty)));
    problem(j * size + i, 2, 'blockedByUnit', u.faction === 'ants' ? 'Ants are in the way.' : 'A unit is in the way.');
  }
  return rank ? { ok: false, code, message, tiles } : { ok: true, tiles };
}

interface Problem {
  code: FailCode;
  message: string;
}

function missingRequirement(w: World, requires: readonly PlayerBuildingType[]): Problem | null {
  for (const r of requires) {
    if (w.buildingList.some((b) => !b.dead && b.complete && b.type === r && b.faction === 'player')) continue;
    return { code: 'missingRequirement', message: `Requires ${article(BUILDING_DEFS[r].name)}.` };
  }
  return null;
}

function missingFunds(w: World, cost: { plastic: number; power: number }): Problem | null {
  const e = w.state.economy;
  if (e.plastic < cost.plastic) return { code: 'noPlastic', message: `Not enough plastic: need ${Math.ceil(cost.plastic - e.plastic)} more.` };
  if (e.power < cost.power) return { code: 'noPower', message: `Not enough power: need ${Math.ceil(cost.power - e.power)} more.` };
  return null;
}

export function buildProblem(w: World, type: BuildingType): Problem | null {
  const def = BUILDING_DEFS[type];
  if (!def.constructible || !w.mission.rules.buildings.includes(type as PlayerBuildingType)) return { code: 'notAllowed', message: `The ${def.name} is not available in this mission.` };
  return missingRequirement(w, def.requires) ?? missingFunds(w, def.cost);
}

export function trainProblem(w: World, building: EntityId, unit: UnitType): Problem | null {
  const b = w.buildings.get(building);
  if (!b || b.dead || b.faction !== 'player') return { code: 'invalidTarget', message: 'That building is gone.' };
  const def = UNIT_DEFS[unit];
  if (!(b.def.trains as readonly UnitType[]).includes(unit)) return { code: 'notAllowed', message: `The ${b.def.name} cannot train ${def.plural}.` };
  if (!w.mission.rules.units.includes(unit as PlayerUnitType)) return { code: 'notAllowed', message: `${def.plural} are not available in this mission.` };
  if (!b.complete) return { code: 'incomplete', message: `The ${b.def.name} is still under construction.` };
  if (b.flooded) return { code: 'flooded', message: `The ${b.def.name} is under water.` };
  const missing = missingRequirement(w, def.requires);
  if (missing) return missing;
  if (b.queue.length >= MAX_QUEUE) return { code: 'queueFull', message: 'The training queue is full.' };
  const cap = w.state.economy.unitCap;
  if (livingPlayerUnits(w) + queuedUnits(w) >= cap) return { code: 'unitCap', message: `Unit limit reached (${cap}).` };
  return missingFunds(w, def.cost);
}

// --- production ----------------------------------------------------------------------

function train(w: World, building: EntityId, unit: UnitType): CommandResult {
  const why = trainProblem(w, building, unit);
  if (why) return fail(why.code, why.message);
  const b = w.buildings.get(building)!;
  const cost = UNIT_DEFS[unit].cost;
  w.state.economy.plastic -= cost.plastic;
  w.state.economy.power -= cost.power;
  b.queue.push({ unit, progress: 0, blocked: false });
  return OK;
}

function ownBuilding(w: World, id: EntityId): SimBuilding | null {
  const b = w.buildings.get(id);
  return b && !b.dead && b.faction === 'player' ? b : null;
}

function refund(w: World, cost: { plastic: number; power: number }, share: number): void {
  w.state.economy.plastic += Math.floor(cost.plastic * share);
  w.state.economy.power += Math.floor(cost.power * share);
}

function cancelTrain(w: World, building: EntityId, index: number): CommandResult {
  const b = ownBuilding(w, building);
  const item = b?.queue[index];
  if (!b || !item) return fail('invalidTarget', 'Nothing to cancel there.');
  b.queue.splice(index, 1);
  refund(w, UNIT_DEFS[item.unit].cost, 1);
  return OK;
}

function setRally(w: World, building: EntityId, x: number, y: number, target: EntityId | null): CommandResult {
  const b = ownBuilding(w, building);
  if (!b) return fail('invalidTarget', 'That building is gone.');
  if (!b.def.trains.length) return fail('invalidTarget', `The ${b.def.name} does not train units.`);
  const n = target !== null ? w.nodes.get(target) : undefined;
  if (n) b.rally = { x: n.x, y: n.y, target: n.id };
  else {
    x = Math.max(1.2, Math.min(w.nav.w - 1.2, x));
    y = Math.max(1.2, Math.min(w.nav.h - 1.2, y));
    b.rally = x >= b.tx && y >= b.ty && x <= b.tx + b.size && y <= b.ty + b.size ? null : { x, y, target: null };
  }
  return OK;
}

function demolish(w: World, building: EntityId): CommandResult {
  const b = ownBuilding(w, building);
  if (!b) return fail('invalidTarget', 'That building is gone.');
  for (const item of b.queue) refund(w, UNIT_DEFS[item.unit].cost, 1);
  b.queue.length = 0;
  refund(w, b.def.cost, b.complete ? 0.5 : 1);
  w.dismantle(b);
  return OK;
}
