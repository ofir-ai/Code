import { hypot } from '../shared/dmath';
import { BUILDING_DEFS, MAX_QUEUE, SUPPORT_DEFS, UNIT_DEFS, UPGRADE_DEFS, buildingName, unitName } from '../shared/catalog';
import type { Command, CommandResult, FailCode, PlacementCheck } from '../shared/commands';
import { SURFACES, SURFACE_DEFS } from '../shared/terrain';
import { FOG_HIDDEN, type BuildingType, type EntityId, type PlayerBuildingType, type PlayerUnitType, type SupportId, type UnitType, type UpgradeId } from '../shared/types';
import { buildingExplored, foes, popFoam, reaches, spottedBy } from './combat';
import { livingUnits, nodeReachable, queuedUnits } from './economy';
import { rectDistance, sideOf, type Order, type SimBuilding, type SimUnit } from './entities';
import { assignSlots } from './formation';
import { MINE_GAP } from './mines';
import { halt } from './movement';
import { clearJob, isDirt } from './units';
import { seconds, type Side, type World } from './world';
import { onRoute } from './hazards';

const fail = (code: FailCode, message: string): CommandResult => ({ ok: false, code, message });
const OK: CommandResult = { ok: true };

const article = (name: string): string => (/^[AEIOU]/.test(name) ? `an ${name}` : `a ${name}`);

export function issueCommand(w: World, c: Command, side: Side = w.player): CommandResult {
  switch (c.type) {
    case 'train':
      return train(w, side, c.building, c.unit);
    case 'cancelTrain':
      return cancelTrain(w, side, c.building, c.index);
    case 'setRally':
      return setRally(w, side, c.building, c.x, c.y, c.target ?? null);
    case 'demolish':
      return demolish(w, side, c.building);
    case 'upgrade':
      return upgrade(w, side, c.building, c.upgrade);
    case 'cancelUpgrade':
      return cancelUpgrade(w, side, c.building);
    case 'support':
      return callSupport(w, side, c.support, c.x, c.y);
    default:
  }
  const units = ownUnits(w, side, c.units);
  if (!units.length) return fail('noUnits', 'No units selected.');
  switch (c.type) {
    case 'move':
    case 'attackMove':
    case 'patrol':
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return fail('outOfBounds', 'That spot is off the map.');
      return moveGroup(w, units, c.type, c.x, c.y, !!c.queue);
    case 'attack':
      return attack(w, side, units, c.target, !!c.queue);
    case 'follow':
      return follow(w, side, units, c.target, !!c.queue);
    case 'gather':
      return gather(w, side, units, c.node, !!c.queue);
    case 'returnCargo':
      return returnCargo(w, side, units, c.depot, !!c.queue);
    case 'repair':
      return repair(w, side, units, c.target, !!c.queue);
    case 'build':
      return build(w, side, units, c.building, c.tx, c.ty, !!c.queue);
    case 'clear':
      return clear(w, side, units, c.target, !!c.queue);
    case 'placePad':
      return placePad(w, side, units, c.x, c.y, !!c.queue);
    case 'placeMine':
      return placeMine(w, side, units, c.x, c.y, !!c.queue);
    case 'sweep':
      return sweep(w, units, c.x, c.y, !!c.queue);
    case 'burst': {
      const bots = units.filter((u) => u.def.weapon?.selfDestruct);
      if (!bots.length) return fail('cannotAttack', 'Only Pop-Up Bots carry a foam charge.');
      for (const u of bots) popFoam(w, u);
      return OK;
    }
    case 'stop':
      for (const u of units) replaceOrders(w, u, []);
      return OK;
    case 'hold':
      for (const u of units) replaceOrders(w, u, [{ kind: 'hold', x: u.x, y: u.y, shared: -1 }]);
      return OK;
  }
}

function ownUnits(w: World, side: Side, ids: readonly EntityId[]): SimUnit[] {
  const out: SimUnit[] = [];
  for (const id of ids) {
    const u = w.units.get(id);
    if (u && !u.dead && u.faction === side.id && !u.stranded && !u.convoy && !out.includes(u)) out.push(u);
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

function moveGroup(w: World, units: SimUnit[], kind: 'move' | 'attackMove' | 'patrol' | 'sweep', x: number, y: number, queue: boolean): CommandResult {
  const nav = w.nav;
  x = Math.max(1.2, Math.min(nav.w - 1.2, x));
  y = Math.max(1.2, Math.min(nav.h - 1.2, y));
  // Units may be split over disconnected areas; each area gets its own closest goal.
  const groups = new Map<number, { goal: { x: number; y: number }; members: SimUnit[] }>();
  const stranded: SimUnit[] = [];
  const flyers = units.filter((u) => u.air);
  if (flyers.length) {
    // The sky has no walls: straight there, spread out.
    const batch = w.nextBatch();
    const slots = assignSlots(w, flyers, x, y);
    for (const u of flyers) {
      const s = slots.get(u)!;
      const order: Order = { kind, x: s.x, y: s.y, shared: -1, batch };
      if (kind === 'patrol') {
        const last = queue ? lastPoint(u) : u;
        order.bx = last.x;
        order.by = last.y;
      }
      giveOrder(w, u, order, queue);
    }
    if (flyers.length === units.length) return OK;
    units = units.filter((u) => !u.air);
  }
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
    const same = merged.find((m) => hypot(m.goal.x - g.goal.x, m.goal.y - g.goal.y) < 1.6);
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

function attack(w: World, side: Side, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const t = w.target(target);
  if (!t) return fail('invalidTarget', 'That target is gone.');
  if (!foes(side.id, t)) return fail('invalidTarget', w.rivals.length ? 'You can only attack the enemy.' : 'You can only attack ants and their structures.');
  if (t.kind === 'unit' ? !spottedBy(side.id, t) : !buildingExplored(side, t)) return fail('invalidTarget', 'That target is out of sight.');
  if (!units.some((u) => u.def.weapon)) return fail('cannotAttack', 'These units cannot attack.');
  if (!units.some((u) => reaches(u, t))) return fail('cannotAttack', 'These units cannot reach a flying target.');
  if (t.kind === 'unit' && t.fallen > 0 && !units.some((u) => u.def.weapon?.cleans)) return fail('cannotAttack', 'Bullets will not keep it down. Use light, water or foam.');
  if (t.kind === 'building' && t.def.crushOnly) return fail('cannotAttack', `Nothing we carry gets through the ${t.def.name}.`);
  for (const u of units) giveOrder(w, u, { kind: 'attack', target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

function follow(w: World, side: Side, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const t = w.units.get(target);
  if (!t || t.dead || foes(side.id, t)) return fail('invalidTarget', 'Pick a friendly unit to follow.');
  const others = units.filter((u) => u !== t);
  if (!others.length) return fail('invalidTarget', 'A unit cannot follow itself.');
  for (const u of others) giveOrder(w, u, { kind: 'follow', target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

// --- work -----------------------------------------------------------------------------

function workersOf(units: SimUnit[]): SimUnit[] {
  return units.filter((u) => u.def.buildSpeed);
}
const gatherersOf = (units: SimUnit[]): SimUnit[] => units.filter((u) => u.def.gatherPerSecond);

function gather(w: World, side: Side, units: SimUnit[], node: EntityId, queue: boolean): CommandResult {
  const n = w.nodes.get(node);
  if (!n || n.amount <= 0) return fail('invalidTarget', 'Nothing left to gather there.');
  const workers = gatherersOf(units);
  if (!workers.length) return fail('needWorker', 'Only Haulers and Scrap Haulers can gather.');
  if (n.resource === 'food') return fail('invalidTarget', 'Haulers have no use for crumbs.');
  if (n.flooded) return fail('flooded', 'That pile is under water.');
  if (w.fogAt(side, n.x, n.y) === FOG_HIDDEN) return fail('notExplored', 'Scout that area first.');
  if (!workers.some((u) => nodeReachable(w, u, n))) {
    const message = `${workers[0].def.plural} cannot reach that pile.`;
    w.orderFailed(workers, 'unreachable', message, n.x, n.y);
    return fail('unreachable', message);
  }
  for (const u of workers) giveOrder(w, u, { kind: 'gather', target: node, x: n.x, y: n.y, shared: -1 }, queue);
  const rest = units.filter((u) => !u.def.gatherPerSecond);
  if (rest.length) moveGroup(w, rest, 'move', n.x, n.y, queue);
  return OK;
}

function returnCargo(w: World, side: Side, units: SimUnit[], depot: EntityId | undefined, queue: boolean): CommandResult {
  const loaded = units.filter((u) => u.carrying && u.carrying.amount > 0);
  if (!loaded.length) return fail('noCargo', 'No cargo to deliver.');
  if (depot !== undefined) {
    const b = w.buildings.get(depot);
    if (!b || b.dead || !b.def.dropOff || sideOf(b.faction) !== side.id) return fail('invalidTarget', 'Cargo cannot be dropped off there.');
    if (!b.complete) return fail('incomplete', `The ${b.def.name} is not finished yet.`);
    if (b.flooded) return fail('flooded', `The ${b.def.name} is under water.`);
  } else if (!w.buildingList.some((b) => !b.dead && b.complete && b.def.dropOff && sideOf(b.faction) === side.id)) {
    return fail('noDepot', 'There is no depot to deliver to.');
  }
  for (const u of loaded) giveOrder(w, u, { kind: 'return', depot, target: depot, shared: -1 }, queue);
  return OK;
}

function repair(w: World, side: Side, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const unfinished = w.buildings.get(target)?.complete === false;
  const workers = units.filter((u) => u.def.buildSpeed || (u.def.mend && !unfinished));
  if (!workers.length) return fail('needWorker', unfinished ? 'Only Haulers and Toy Dozers can build.' : 'Only Haulers, Toy Dozers and Patch-Up Buggies can repair.');
  const t = w.target(target);
  if (!t || sideOf(t.faction) !== side.id) return fail('invalidTarget', 'That cannot be repaired.');
  if (t.kind === 'unit' && !t.def.vehicle) return fail('invalidTarget', 'Only vehicles and buildings can be repaired.');
  if (t.hp >= t.maxHp && (t.kind === 'unit' || t.complete)) return fail('invalidTarget', `The ${t.def.name} is not damaged.`);
  const kind = t.kind === 'building' && !t.complete ? 'build' : 'repair';
  for (const u of workers) if (u !== t) giveOrder(w, u, { kind, target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

function build(w: World, side: Side, units: SimUnit[], type: BuildingType, tx: number, ty: number, queue: boolean): CommandResult {
  const workers = workersOf(units);
  if (!workers.length) return fail('needWorker', 'Select a Hauler or a Toy Dozer to build.');
  const why = buildProblem(w, type, side);
  if (why) return fail(why.code, why.message);
  const check = checkPlacement(w, type, tx, ty, side);
  if (!check.ok) return fail(check.code!, check.message!);
  const def = BUILDING_DEFS[type];
  const reachable = workers.some((u) => {
    const start = w.nav.startNode(u.profile, u.x, u.y, 6);
    return start >= 0 && w.nav.nearestInComponent(u.profile, w.nav.component(u.profile, start), tx + def.size / 2, ty + def.size / 2, def.size + 2) >= 0;
  });
  if (!reachable) return fail('unreachable', `${workers[0].def.plural} cannot reach that spot.`);
  side.economy.plastic -= def.cost.plastic;
  side.economy.power -= def.cost.power;
  const b = w.createBuilding(type, side.id, tx, ty, false, null);
  w.emit({ type: 'buildingPlaced', id: b.id, building: type, faction: side.id, x: b.x, y: b.y });
  for (const u of workers) giveOrder(w, u, { kind: 'build', target: b.id, x: b.x, y: b.y, shared: -1 }, queue);
  return { ok: true, entity: b.id };
}

function clear(w: World, side: Side, units: SimUnit[], target: EntityId, queue: boolean): CommandResult {
  const dozers = units.filter((u) => u.def.digSpeed);
  if (!dozers.length) return fail('needWorker', 'Only a Toy Dozer can clear dirt.');
  const t = w.buildings.get(target);
  if (!t || t.dead || !isDirt(t) || !buildingExplored(side, t)) return fail('invalidTarget', 'There is no dirt to clear there.');
  for (const u of dozers) giveOrder(w, u, { kind: 'clear', target, x: t.x, y: t.y, shared: -1 }, queue);
  return OK;
}

function placePad(w: World, side: Side, units: SimUnit[], x: number, y: number, queue: boolean): CommandResult {
  const layers = units.filter((u) => u.def.pads);
  if (!layers.length) return fail('needWorker', 'Only a Sticker-Layer carries sticker pads.');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('outOfBounds', 'That spot is off the map.');
  // Pads already promised count as used.
  const free = (u: SimUnit) => u.charges!.left - (queue ? u.orders.filter((o) => o.kind === 'pad').length : 0);
  const loaded = layers.filter((u) => free(u) > 0);
  if (!loaded.length) return fail('noCharges', 'Out of sticker pads. New ones are printed over time.');
  const k = w.nav.tileAt(x, y);
  if (side.fog[k] === FOG_HIDDEN) return fail('notExplored', 'Scout that area first.');
  if (w.nav.solid[k]) return fail('blockedByTerrain', 'A sticker pad needs open ground.');
  if (w.nav.flooded[k]) return fail('flooded', 'That ground is under water.');
  const u = loaded.reduce((a, b) => (hypot(b.x - x, b.y - y) < hypot(a.x - x, a.y - y) ? b : a));
  const spot = w.nav.nearestInComponent(u.profile, w.nav.component(u.profile, Math.max(0, w.nav.startNode(u.profile, u.x, u.y, 6))), x, y, 3);
  if (spot < 0) return fail('unreachable', 'There is no way to get there.');
  const px = w.nav.nodeX(u.profile, spot), py = w.nav.nodeY(u.profile, spot);
  const exact = w.nav.circleFree(x, y, u.radius + 0.02);
  giveOrder(w, u, { kind: 'pad', x: exact ? x : px, y: exact ? y : py, shared: -1 }, queue);
  return OK;
}

function placeMine(w: World, side: Side, units: SimUnit[], x: number, y: number, queue: boolean): CommandResult {
  const layers = units.filter((u) => u.def.mines);
  if (!layers.length) return fail('needWorker', 'Only Sweepers and Lieutenant Mold carry mines.');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('outOfBounds', 'That spot is off the map.');
  const free = (u: SimUnit) => u.charges!.left - (queue ? u.orders.filter((o) => o.kind === 'mine').length : 0);
  const loaded = layers.filter((u) => free(u) > 0);
  if (!loaded.length) return fail('noCharges', 'Out of mines. New ones are assembled over time.');
  const k = w.nav.tileAt(x, y);
  if (side.fog[k] === FOG_HIDDEN) return fail('notExplored', 'Scout that area first.');
  if (w.nav.solid[k]) return fail('blockedByTerrain', 'A mine needs open ground.');
  if (w.nav.flooded[k]) return fail('flooded', 'That ground is under water.');
  for (const m of w.mines.values()) if (m.faction === side.id && hypot(m.x - x, m.y - y) < MINE_GAP) return fail('blockedByUnit', 'Too close to another mine.');
  const u = loaded.reduce((a, b) => (hypot(b.x - x, b.y - y) + b.orders.length * 6 < hypot(a.x - x, a.y - y) + a.orders.length * 6 ? b : a));
  const spot = w.nav.nearestInComponent(u.profile, w.nav.component(u.profile, Math.max(0, w.nav.startNode(u.profile, u.x, u.y, 6))), x, y, 2);
  if (spot < 0) return fail('unreachable', 'There is no way to get there.');
  const exact = w.nav.circleFree(x, y, u.radius + 0.02);
  giveOrder(w, u, { kind: 'mine', x: exact ? x : w.nav.nodeX(u.profile, spot), y: exact ? y : w.nav.nodeY(u.profile, spot), shared: -1 }, queue);
  return OK;
}

function sweep(w: World, units: SimUnit[], x: number, y: number, queue: boolean): CommandResult {
  const crew = units.filter((u) => u.def.mines);
  if (!crew.length) return fail('needWorker', 'Only Sweepers and Lieutenant Mold can take mines apart.');
  if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('outOfBounds', 'That spot is off the map.');
  return moveGroup(w, crew, 'sweep', x, y, queue);
}

// --- placement and requirements ----------------------------------------------------

export function checkPlacement(w: World, type: BuildingType, tx: number, ty: number, side: Side = w.player): PlacementCheck {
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
      if (side.fog[t] === FOG_HIDDEN) {
        // Do not leak what lies in unexplored ground.
        problem(k, 8, 'notExplored', 'Scout that area first.');
        continue;
      }
      if (nav.owner[t] > 0) problem(k, 7, 'blockedByBuilding', 'Another structure is in the way.');
      else if (nav.owner[t] < 0) problem(k, 6, 'tooCloseToNode', 'Too close to a resource pile.');
      else if (terrain.blocked[t]) problem(k, 5, 'blockedByTerrain', 'Something is in the way.');
      else if (!SURFACE_DEFS[SURFACES[terrain.surface[t]]].buildable) problem(k, 4, 'blockedByTerrain', `Cannot build on ${SURFACES[terrain.surface[t]] === 'tallgrass' ? 'tall grass' : SURFACES[terrain.surface[t]]}.`);
      else if (nav.flooded[t]) problem(k, 3, 'flooded', 'That ground is under water.');
      else if (onRoute(w, x + 0.5, y + 0.5)) problem(k, 3, 'blockedByTerrain', 'The mower has to get through here.');
    }
  }
  for (const n of w.nodes.values()) {
    if (rectDistance(n.x, n.y, tx, ty, size) >= n.radius + 0.5 || w.fogAt(side, n.x, n.y) === FOG_HIDDEN) continue;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (rectDistance(n.x, n.y, tx + i, ty + j, 1) < n.radius + 0.5) problem(j * size + i, 6, 'tooCloseToNode', 'Too close to a resource pile.');
  }
  for (const u of w.unitList) {
    if (u.dead || u.air) continue;
    const enemy = foes(side.id, u);
    const foreign = enemy ? spottedBy(side.id, u) : u.stranded || !!u.convoy;
    if (!foreign || rectDistance(u.x, u.y, tx, ty, size) >= u.radius) continue;
    const i = Math.max(0, Math.min(size - 1, Math.floor(u.x - tx))), j = Math.max(0, Math.min(size - 1, Math.floor(u.y - ty)));
    problem(j * size + i, 2, 'blockedByUnit', u.faction === 'ants' ? 'Ants are in the way.' : enemy ? 'Enemy soldiers are in the way.' : 'A unit is in the way.');
  }
  return rank ? { ok: false, code, message, tiles } : { ok: true, tiles };
}

interface Problem {
  code: FailCode;
  message: string;
}

function missingRequirement(w: World, side: Side, requires: readonly PlayerBuildingType[]): Problem | null {
  for (const r of requires) {
    if (w.buildingList.some((b) => !b.dead && b.complete && b.type === r && b.faction === side.id)) continue;
    return { code: 'missingRequirement', message: `Requires ${article(BUILDING_DEFS[r].name)}.` };
  }
  return null;
}

/** Does this army own a finished building with this improvement? */
export function hasUpgrade(w: World, side: Side, id: UpgradeId): boolean {
  return w.buildingList.some((b) => !b.dead && b.faction === side.id && b.complete && b.upgrades.includes(id));
}

function missingUpgrade(w: World, side: Side, id: UpgradeId | undefined): Problem | null {
  if (!id || hasUpgrade(w, side, id)) return null;
  const def = UPGRADE_DEFS[id];
  return { code: 'missingRequirement', message: `Requires the ${def.name} on a ${BUILDING_DEFS[def.building].name}.` };
}

function missingFunds(side: Side, cost: { plastic: number; power: number }): Problem | null {
  const e = side.economy;
  if (e.plastic < cost.plastic) return { code: 'noPlastic', message: `Not enough plastic: need ${Math.ceil(cost.plastic - e.plastic)} more.` };
  if (e.power < cost.power) return { code: 'noPower', message: `Not enough power: need ${Math.ceil(cost.power - e.power)} more.` };
  return null;
}

export function buildProblem(w: World, type: BuildingType, side: Side = w.player): Problem | null {
  const def = BUILDING_DEFS[type];
  if (!def.constructible || !side.buildings.includes(type as PlayerBuildingType)) return { code: 'notAllowed', message: `The ${def.name} is not available in this mission.` };
  return missingRequirement(w, side, def.requires) ?? missingUpgrade(w, side, def.requiresUpgrade) ?? missingFunds(side, def.cost);
}

export function upgradeProblem(w: World, building: EntityId, id: UpgradeId, side: Side = w.player): Problem | null {
  const b = w.buildings.get(building);
  if (!b || b.dead || b.faction !== side.id) return { code: 'invalidTarget', message: 'That building is gone.' };
  const def = UPGRADE_DEFS[id];
  if (def.building !== b.type) return { code: 'notAllowed', message: `The ${def.name} does not fit on this building.` };
  if (!side.upgrades.includes(id)) return { code: 'notAllowed', message: `The ${def.name} is not available in this mission.` };
  if (b.upgrades.includes(id)) return { code: 'notAllowed', message: `The ${def.name} is already fitted.` };
  const other = def.excludes?.find((x) => b.upgrades.includes(x) || b.upgrading?.id === x);
  if (other) return { code: 'notAllowed', message: `This one was refitted as ${/^[AEIOU]/.test(UPGRADE_DEFS[other].name) ? 'an' : 'a'} ${UPGRADE_DEFS[other].name}.` };
  if (!b.complete) return { code: 'incomplete', message: `The ${buildingName(b)} is still under construction.` };
  if (b.upgrading) return { code: 'notReady', message: 'Another upgrade is being fitted.' };
  if (b.flooded) return { code: 'flooded', message: `The ${buildingName(b)} is under water.` };
  return missingRequirement(w, side, def.requires) ?? missingUpgrade(w, side, def.requiresUpgrade) ?? missingFunds(side, def.cost);
}

export function supportProblem(w: World, id: SupportId, side: Side = w.player): Problem | null {
  const def = SUPPORT_DEFS[id];
  if (!side.calls.includes(id)) return { code: 'notAllowed', message: `The ${def.name} is not available in this mission.` };
  const missing = missingUpgrade(w, side, def.requiresUpgrade);
  if (missing) return missing;
  const wait = Math.ceil(side.support[id]);
  if (wait > 0) return { code: 'notReady', message: `Ready again in ${wait} seconds.` };
  return missingFunds(side, def.cost);
}

export function trainProblem(w: World, building: EntityId, unit: UnitType, side: Side = w.player): Problem | null {
  const b = w.buildings.get(building);
  if (!b || b.dead || b.faction !== side.id) return { code: 'invalidTarget', message: 'That building is gone.' };
  const def = UNIT_DEFS[unit];
  if (!(b.def.trains as readonly UnitType[]).includes(unit)) return { code: 'notAllowed', message: `The ${b.def.name} cannot train ${def.plural}.` };
  if (!side.units.includes(unit as PlayerUnitType)) return { code: 'notAllowed', message: `${def.plural} are not available in this mission.` };
  if (!b.complete) return { code: 'incomplete', message: `The ${b.def.name} is still under construction.` };
  if (b.flooded) return { code: 'flooded', message: `The ${b.def.name} is under water.` };
  const missing = missingRequirement(w, side, def.requires) ?? missingUpgrade(w, side, def.requiresUpgrade);
  if (missing) return missing;
  if (def.hero && (w.unitList.some((u) => !u.dead && u.type === unit && u.faction === side.id) || w.buildingList.some((o) => !o.dead && o.faction === side.id && o.queue.some((q) => q.unit === unit)))) return { code: 'notAllowed', message: `${unitName(unit, side.id)} is already with us.` };
  if (b.queue.length >= MAX_QUEUE) return { code: 'queueFull', message: 'The training queue is full.' };
  const cap = side.economy.unitCap;
  if (livingUnits(w, side) + queuedUnits(w, side) >= cap) return { code: 'unitCap', message: `Unit limit reached (${cap}).` };
  return missingFunds(side, def.cost);
}

// --- production ----------------------------------------------------------------------

function train(w: World, side: Side, building: EntityId, unit: UnitType): CommandResult {
  const why = trainProblem(w, building, unit, side);
  if (why) return fail(why.code, why.message);
  const b = w.buildings.get(building)!;
  const cost = UNIT_DEFS[unit].cost;
  side.economy.plastic -= cost.plastic;
  side.economy.power -= cost.power;
  b.queue.push({ unit, progress: 0, blocked: false });
  return OK;
}

function ownBuilding(w: World, side: Side, id: EntityId): SimBuilding | null {
  const b = w.buildings.get(id);
  return b && !b.dead && b.faction === side.id ? b : null;
}

function refund(side: Side, cost: { plastic: number; power: number }, share: number): void {
  side.economy.plastic += Math.floor(cost.plastic * share);
  side.economy.power += Math.floor(cost.power * share);
}

function cancelTrain(w: World, side: Side, building: EntityId, index: number): CommandResult {
  const b = ownBuilding(w, side, building);
  const item = b?.queue[index];
  if (!b || !item) return fail('invalidTarget', 'Nothing to cancel there.');
  b.queue.splice(index, 1);
  refund(side, UNIT_DEFS[item.unit].cost, 1);
  return OK;
}

function upgrade(w: World, side: Side, building: EntityId, id: UpgradeId): CommandResult {
  const why = upgradeProblem(w, building, id, side);
  if (why) return fail(why.code, why.message);
  const b = w.buildings.get(building)!;
  const { cost } = UPGRADE_DEFS[id];
  side.economy.plastic -= cost.plastic;
  side.economy.power -= cost.power;
  b.upgrading = { id, progress: 0 };
  w.emit({ type: 'upgradeStarted', id: b.id, faction: b.faction, upgrade: id, x: b.x, y: b.y });
  return OK;
}

function cancelUpgrade(w: World, side: Side, building: EntityId): CommandResult {
  const b = ownBuilding(w, side, building);
  if (!b?.upgrading) return fail('invalidTarget', 'Nothing to cancel there.');
  refund(side, UPGRADE_DEFS[b.upgrading.id].cost, 1);
  b.upgrading = null;
  return OK;
}

function callSupport(w: World, side: Side, id: SupportId, x: number, y: number): CommandResult {
  const why = supportProblem(w, id, side);
  if (why) return fail(why.code, why.message);
  const def = SUPPORT_DEFS[id];
  const post = w.buildingList.find((b) => !b.dead && b.faction === side.id && b.complete && b.upgrades.includes(def.requiresUpgrade))!;
  if (!def.targeted) {
    // Lands in the yard, on the south side where units come out.
    x = post.x;
    y = post.y + post.size / 2 + 1.5;
  } else if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('outOfBounds', 'That spot is off the map.');
  x = Math.max(1, Math.min(w.nav.w - 1, x));
  y = Math.max(1, Math.min(w.nav.h - 1, y));
  side.economy.plastic -= def.cost.plastic;
  side.economy.power -= def.cost.power;
  side.support[id] = def.cooldown;
  w.deliveries.push({ support: id, x, y, tick: w.tick + seconds(def.delay), side: side.id });
  w.emit({ type: 'supportCalled', support: id, faction: side.id, x, y, eta: def.delay });
  return OK;
}

function setRally(w: World, side: Side, building: EntityId, x: number, y: number, target: EntityId | null): CommandResult {
  const b = ownBuilding(w, side, building);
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

function demolish(w: World, side: Side, building: EntityId): CommandResult {
  const b = ownBuilding(w, side, building);
  if (!b) return fail('invalidTarget', 'That building is gone.');
  for (const item of b.queue) refund(side, UNIT_DEFS[item.unit].cost, 1);
  b.queue.length = 0;
  if (b.upgrading) refund(side, UPGRADE_DEFS[b.upgrading.id].cost, 1);
  b.upgrading = null;
  refund(side, b.def.cost, b.complete ? 0.5 : 1);
  w.dismantle(b);
  return OK;
}
