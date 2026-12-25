import { BUILDING_DEFS, UNIT_DEFS, canReach } from '../../shared/catalog';
import type { Command } from '../../shared/commands';
import type { BuildingState, EntityId, NodeState, UnitState } from '../../shared/types';
import type { UiEvent } from '../../shared/mission';
import { isCombat, isEnemy, isLabour } from './selection';

export type MarkerKind = 'move' | 'attack' | 'gather' | 'build';

export type Target = UnitState | BuildingState | NodeState | null;

export interface PlannedOrder {
  command: Command;
  marker: MarkerKind;
  /** Entity to flash, if the order has one. */
  flash?: number;
  ui?: UiEvent;
}

/** Earth that a Toy Dozer can push away. */
export const isDirt = (t: Target): t is BuildingState => t?.kind === 'building' && (t.type === 'mound' || t.type === 'tunnel');
const flying = (t: UnitState | BuildingState): boolean => t.kind === 'unit' && !!UNIT_DEFS[t.type].air;
const reaches = (u: UnitState, t: UnitState | BuildingState): boolean => {
  const w = UNIT_DEFS[u.type].weapon;
  return !!w && canReach(w, flying(t));
};

/**
 * What a right-click means for this selection. A mixed group may get several
 * orders (Haulers gather while soldiers walk over to cover them).
 */
export function contextOrders(units: readonly UnitState[], building: BuildingState | null, target: Target, x: number, y: number, queue: boolean): PlannedOrder[] {
  if (building) {
    if (building.faction !== 'player' || !building.complete || !BUILDING_DEFS[building.type].trains.length) return [];
    const t = target && (target.kind === 'node' || (target.kind === 'building' && target.id !== building.id)) ? target.id : undefined;
    return [{ command: { type: 'setRally', building: building.id, x, y, target: t }, marker: target?.kind === 'node' ? 'gather' : 'move', flash: t, ui: 'rallySet' }];
  }
  if (!units.length) return [];
  const all = units.map((u) => u.id);
  const having = (test: (u: UnitState) => unknown): EntityId[] => units.filter((u) => u !== target && test(u)).map((u) => u.id);
  const move = (ids: EntityId[]): PlannedOrder => ({ command: { type: 'move', units: ids, x, y, queue }, marker: 'move', ui: 'moveOrdered' });
  /** Whoever cannot do the job walks over to cover those who can. */
  const split = (busy: EntityId[], first: PlannedOrder): PlannedOrder[] => {
    const others = all.filter((id) => !busy.includes(id) && id !== target?.id);
    return others.length ? [first, { ...move(others), ui: undefined }] : [first];
  };

  if (!target) return [move(all)];

  if (target.kind === 'node') {
    const crew = having((u) => UNIT_DEFS[u.type].gatherPerSecond);
    if (!crew.length || target.resource === 'food') return [move(all)];
    return split(crew, { command: { type: 'gather', units: crew, node: target.id, queue }, marker: 'gather', flash: target.id, ui: 'gatherOrdered' });
  }

  if (isEnemy(target)) {
    const out: PlannedOrder[] = [];
    const dozers = isDirt(target) ? having((u) => UNIT_DEFS[u.type].digSpeed) : [];
    if (dozers.length) out.push({ command: { type: 'clear', units: dozers, target: target.id, queue }, marker: 'build', flash: target.id });
    let able = having((u) => reaches(u, target));
    // Nobody can shoot that high: let the simulation say so.
    if (!able.length && !out.length) able = having((u) => UNIT_DEFS[u.type].weapon);
    if (able.length) out.push({ command: { type: 'attack', units: able, target: target.id, queue }, marker: 'attack', flash: target.id, ui: 'attackOrdered' });
    if (!out.length) return [move(all)];
    // Medics cannot shoot; send them along behind the others.
    const support = all.filter((id) => !able.includes(id) && !dozers.includes(id));
    if (support.length) out.push({ command: { type: 'follow', units: support, target: able[0] ?? dozers[0], queue }, marker: 'attack' });
    return out;
  }

  if (target.kind === 'building') {
    if (target.faction !== 'neutral') {
      const fixers = having((u) => UNIT_DEFS[u.type].buildSpeed || (UNIT_DEFS[u.type].mend && target.complete));
      if (fixers.length && (!target.complete || target.hp < target.maxHp)) return split(fixers, { command: { type: 'repair', units: fixers, target: target.id, queue }, marker: 'build', flash: target.id });
      const loaded = having((u) => u.carrying && u.carrying.amount > 0);
      if (loaded.length) return split(loaded, { command: { type: 'returnCargo', units: loaded, depot: target.id, queue }, marker: 'gather', flash: target.id });
    }
    return [move(all)];
  }

  // A friendly unit: mechanics fix vehicles, everyone else escorts.
  const rest = all.filter((id) => id !== target.id);
  if (!rest.length) return [];
  if (target.faction === 'neutral') return [move(rest)];
  const fixers = having((u) => UNIT_DEFS[u.type].buildSpeed || UNIT_DEFS[u.type].mend);
  if (fixers.length && UNIT_DEFS[target.type].vehicle && target.hp < target.maxHp) return split(fixers, { command: { type: 'repair', units: fixers, target: target.id, queue }, marker: 'build', flash: target.id });
  return [{ command: { type: 'follow', units: rest, target: target.id, queue }, marker: 'move', flash: target.id }];
}

export type CursorKind = 'default' | 'select' | 'move' | 'attack' | 'gather' | 'build' | 'rally' | 'no';

/** Cursor hint for hovering `target` with this selection. */
export function hoverCursor(units: readonly UnitState[], building: BuildingState | null, target: Target): CursorKind {
  if (building?.faction === 'player' && building.complete && building.type !== 'barricade') return target?.kind === 'node' ? 'gather' : target && 'faction' in target && target.faction === 'player' ? 'select' : 'default';
  if (!units.length) return target ? 'select' : 'default';
  if (!target) return 'move';
  if (target.kind === 'unit' && isEnemy(target) && flying(target) && !units.some((u) => reaches(u, target))) return 'no';
  const plan = contextOrders(units, null, target, 0, 0, false)[0];
  if (!plan) return 'select';
  if (plan.marker === 'attack') return 'attack';
  if (plan.marker === 'gather') return 'gather';
  if (plan.marker === 'build') return 'build';
  if (target.kind === 'unit' && target.faction === 'player') return 'select';
  if (target.kind === 'building' && target.faction === 'player') return 'select';
  return 'move';
}

export const canAttack = (units: readonly UnitState[]): boolean => units.some((u) => UNIT_DEFS[u.type].weapon && (isCombat(u) || isLabour(u)));

/** Top-left tile for a footprint centred on the cursor. */
export const snapFootprint = (x: number, y: number, size: number): { tx: number; ty: number } => ({ tx: Math.round(x - size / 2), ty: Math.round(y - size / 2) });

/** Straight run of single tiles from a to b along the longer axis. */
export function lineTiles(ax: number, ay: number, bx: number, by: number, max = 24): { tx: number; ty: number }[] {
  const dx = bx - ax;
  const dy = by - ay;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const n = Math.min(max - 1, Math.abs(horizontal ? dx : dy));
  const s = Math.sign(horizontal ? dx : dy) || 1;
  return Array.from({ length: n + 1 }, (_, i) => (horizontal ? { tx: ax + i * s, ty: ay } : { tx: ax, ty: ay + i * s }));
}
