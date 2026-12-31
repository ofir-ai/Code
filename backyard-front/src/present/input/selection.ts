import { COMBAT_UNITS, UNIT_DEFS, isAntUnit } from '../../shared/catalog';
import { isRival, type BuildingState, type EntityId, type NodeState, type SimState, type UnitState } from '../../shared/types';

export interface Point {
  x: number;
  y: number;
}

export interface ScreenBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type Selected = { kind: 'unit'; entity: UnitState } | { kind: 'building'; entity: BuildingState } | { kind: 'node'; entity: NodeState };

export const isCombat = (u: UnitState): boolean => (COMBAT_UNITS as string[]).includes(u.type);
export const isMine = (e: { faction?: string }): boolean => e.faction === 'player';

export function normalizeBox(ax: number, ay: number, bx: number, by: number): ScreenBox {
  return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
}

export const inBox = (b: ScreenBox, x: number, y: number): boolean => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/** Distance from a point to a unit drawn as an upright capsule on screen. */
export function capsuleDistance(px: number, py: number, foot: Point, head: Point): number {
  const dx = head.x - foot.x;
  const dy = head.y - foot.y;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((px - foot.x) * dx + (py - foot.y) * dy) / l));
  return Math.hypot(px - foot.x - dx * t, py - foot.y - dy * t);
}

/**
 * Current selection plus control groups. Holds ids only, so it can never keep
 * a dead entity alive; call `prune` once per frame.
 */
export class Selection {
  private order: EntityId[] = [];
  readonly groups: EntityId[][] = Array.from({ length: 10 }, () => []);
  /** Bumped on every change, for cheap HUD diffing. */
  version = 0;

  get ids(): readonly EntityId[] {
    return this.order;
  }
  get size(): number {
    return this.order.length;
  }
  has(id: EntityId): boolean {
    return this.order.includes(id);
  }

  set(ids: readonly EntityId[]): void {
    if (ids.length === this.order.length && ids.every((id, i) => id === this.order[i])) return;
    this.order = [...new Set(ids)];
    this.version++;
  }

  clear(): void {
    this.set([]);
  }

  /** Shift-select: add what is missing; if everything is already in, remove it. */
  toggle(ids: readonly EntityId[]): void {
    const missing = ids.filter((id) => !this.has(id));
    this.set(missing.length ? [...this.order, ...missing] : this.order.filter((id) => !ids.includes(id)));
  }

  /** Only own units can share a selection; anything else is selected alone. */
  add(state: SimState, ids: readonly EntityId[]): void {
    const mine = (id: EntityId) => {
      const u = state.units.get(id);
      return !!u && isMine(u);
    };
    if (!this.order.every(mine) || !ids.every(mine)) this.set(ids);
    else this.toggle(ids);
  }

  prune(state: SimState): void {
    const alive = (id: EntityId) => state.units.has(id) || state.buildings.has(id) || state.nodes.has(id);
    if (!this.order.every(alive)) {
      this.order = this.order.filter(alive);
      this.version++;
    }
    for (let g = 0; g < this.groups.length; g++) if (!this.groups[g].every(alive)) this.groups[g] = this.groups[g].filter(alive);
  }

  assign(group: number): boolean {
    if (!this.order.length) return false;
    this.groups[group] = [...this.order];
    this.version++;
    return true;
  }

  recall(group: number): boolean {
    if (!this.groups[group].length) return false;
    this.set(this.groups[group]);
    return true;
  }

  /** Lowest group number containing the unit, 0 if none. */
  groupOf(id: EntityId): number {
    for (let g = 1; g < this.groups.length; g++) if (this.groups[g].includes(id)) return g;
    return 0;
  }

  units(state: SimState): UnitState[] {
    const out: UnitState[] = [];
    for (const id of this.order) {
      const u = state.units.get(id);
      if (u) out.push(u);
    }
    return out;
  }

  /** Own units that take orders. */
  commandable(state: SimState): UnitState[] {
    return this.units(state).filter(isMine);
  }

  building(state: SimState): BuildingState | null {
    return this.order.length === 1 ? (state.buildings.get(this.order[0]) ?? null) : null;
  }

  node(state: SimState): NodeState | null {
    return this.order.length === 1 ? (state.nodes.get(this.order[0]) ?? null) : null;
  }
}

/** Own units inside the box; a lone own building only when no unit is. */
export function boxSelect(state: SimState, box: ScreenBox, project: (e: UnitState | BuildingState) => Point): EntityId[] {
  const units: EntityId[] = [];
  for (const u of state.units.values()) {
    if (!isMine(u)) continue;
    const p = project(u);
    if (inBox(box, p.x, p.y)) units.push(u.id);
  }
  if (units.length) return units;
  for (const b of state.buildings.values()) {
    if (b.faction !== 'player') continue;
    const p = project(b);
    if (inBox(box, p.x, p.y)) return [b.id];
  }
  return [];
}

/** Gathers or builds for a living: Haulers, Scrap Haulers and Toy Dozers. */
export const isLabour = (u: UnitState): boolean => !!UNIT_DEFS[u.type].gatherPerSecond || !!UNIT_DEFS[u.type].buildSpeed;
export const isIdleWorker = (u: UnitState): boolean => isLabour(u) && isMine(u) && u.activity === 'idle' && u.orders.length === 0;

/** Workers and work vehicles with nothing to do, in id order so cycling is stable. */
export function idleWorkers(state: SimState): UnitState[] {
  const out: UnitState[] = [];
  for (const u of state.units.values()) if (isIdleWorker(u)) out.push(u);
  return out;
}

export function nextIdleWorker(state: SimState, current: EntityId | null): UnitState | null {
  const all = idleWorkers(state);
  if (!all.length) return null;
  const i = current === null ? -1 : all.findIndex((u) => u.id === current);
  return all[(i + 1) % all.length];
}

export function allCombatUnits(state: SimState): EntityId[] {
  const out: EntityId[] = [];
  for (const u of state.units.values()) if (isMine(u) && isCombat(u)) out.push(u.id);
  return out;
}

export const isEnemy = (e: { faction: string }): boolean => e.faction === 'ants' || isRival(e.faction);
export const isAnt = (u: UnitState): boolean => isAntUnit(u.type);
