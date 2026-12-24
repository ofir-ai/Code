import { UNIT_DEFS } from '../../shared/catalog';
import type { Command } from '../../shared/commands';
import type { BuildingState, NodeState, UnitState } from '../../shared/types';
import type { UiEvent } from '../../shared/mission';
import { isCombat, isEnemy } from './selection';

export type MarkerKind = 'move' | 'attack' | 'gather' | 'build';

export type Target = UnitState | BuildingState | NodeState | null;

export interface PlannedOrder {
  command: Command;
  marker: MarkerKind;
  /** Entity to flash, if the order has one. */
  flash?: number;
  ui?: UiEvent;
}

/**
 * What a right-click means for this selection. A mixed group may get several
 * orders (workers gather while soldiers walk over to cover them).
 */
export function contextOrders(units: readonly UnitState[], building: BuildingState | null, target: Target, x: number, y: number, queue: boolean): PlannedOrder[] {
  if (building) {
    if (building.faction !== 'player' || !building.complete) return [];
    const t = target && (target.kind === 'node' || (target.kind === 'building' && target.id !== building.id)) ? target.id : undefined;
    return [{ command: { type: 'setRally', building: building.id, x, y, target: t }, marker: target?.kind === 'node' ? 'gather' : 'move', flash: t, ui: 'rallySet' }];
  }
  if (!units.length) return [];
  const all = units.map((u) => u.id);
  const workers = units.filter((u) => u.type === 'worker');
  const others = units.filter((u) => u.type !== 'worker').map((u) => u.id);
  const wid = workers.map((u) => u.id);
  const move = (ids: number[]): PlannedOrder => ({ command: { type: 'move', units: ids, x, y, queue }, marker: 'move', ui: 'moveOrdered' });
  const split = (first: PlannedOrder): PlannedOrder[] => (others.length ? [first, { ...move(others), ui: undefined }] : [first]);

  if (!target) return [move(all)];

  if (target.kind === 'node') {
    if (!wid.length || target.resource === 'food') return [move(all)];
    return split({ command: { type: 'gather', units: wid, node: target.id, queue }, marker: 'gather', flash: target.id, ui: 'gatherOrdered' });
  }

  if (isEnemy(target)) {
    // Medics cannot shoot; send them along behind the others.
    const able = units.filter((u) => UNIT_DEFS[u.type].weapon).map((u) => u.id);
    const support = units.filter((u) => !UNIT_DEFS[u.type].weapon).map((u) => u.id);
    if (!able.length) return [move(all)];
    const out: PlannedOrder[] = [{ command: { type: 'attack', units: able, target: target.id, queue }, marker: 'attack', flash: target.id, ui: 'attackOrdered' }];
    if (support.length) out.push({ command: { type: 'follow', units: support, target: able[0], queue }, marker: 'attack' });
    return out;
  }

  if (target.kind === 'building') {
    if (wid.length && target.faction !== 'neutral') {
      const carrying = workers.filter((u) => u.carrying && u.carrying.amount > 0).map((u) => u.id);
      if (!target.complete || target.hp < target.maxHp) return split({ command: { type: 'repair', units: wid, target: target.id, queue }, marker: 'build', flash: target.id });
      if (carrying.length) return split({ command: { type: 'returnCargo', units: carrying, depot: target.id, queue }, marker: 'gather', flash: target.id });
    }
    return [move(all)];
  }

  // A friendly unit: mechanics fix vehicles, everyone else escorts.
  const rest = all.filter((id) => id !== target.id);
  if (!rest.length) return [];
  if (target.faction === 'neutral') return [move(rest)];
  if (wid.length && UNIT_DEFS[target.type].vehicle && target.hp < target.maxHp) return split({ command: { type: 'repair', units: wid.filter((id) => id !== target.id), target: target.id, queue }, marker: 'build', flash: target.id });
  return [{ command: { type: 'follow', units: rest, target: target.id, queue }, marker: 'move', flash: target.id }];
}

export type CursorKind = 'default' | 'select' | 'move' | 'attack' | 'gather' | 'build' | 'rally' | 'no';

/** Cursor hint for hovering `target` with this selection. */
export function hoverCursor(units: readonly UnitState[], building: BuildingState | null, target: Target): CursorKind {
  if (building?.faction === 'player' && building.complete && building.type !== 'barricade') return target?.kind === 'node' ? 'gather' : target && 'faction' in target && target.faction === 'player' ? 'select' : 'default';
  if (!units.length) return target ? 'select' : 'default';
  if (!target) return 'move';
  const plan = contextOrders(units, null, target, 0, 0, false)[0];
  if (!plan) return 'select';
  if (plan.marker === 'attack') return 'attack';
  if (plan.marker === 'gather') return 'gather';
  if (plan.marker === 'build') return 'build';
  if (target.kind === 'unit' && target.faction === 'player') return 'select';
  if (target.kind === 'building' && target.faction === 'player') return 'select';
  return 'move';
}

export const canAttack = (units: readonly UnitState[]): boolean => units.some((u) => UNIT_DEFS[u.type].weapon && (isCombat(u) || u.type === 'worker'));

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
