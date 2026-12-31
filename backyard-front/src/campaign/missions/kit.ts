import { atan2, hypot } from '../../shared/dmath';
import { hash2 } from '../../shared/rng';
import { PROP_DEFS, type PropDef, type PropKind, type PropShape } from '../../shared/terrain';
import { BUILDING_DEFS } from '../../shared/catalog';
import type { BuildingSpawn, MineSpawn, NodeSpawn, SpeakerId, TriggerDef, UnitSpawn } from '../../shared/mission';
import type { Vec2 } from '../../shared/types';

const BURROW = BUILDING_DEFS.burrow.size;

/** Short helpers for hand-placed maps. No gameplay logic lives here. */

export const at = (x: number, y: number): Vec2 => ({ x, y });

export const prop = (kind: PropKind, x: number, y: number, extra: Omit<PropDef, 'kind' | 'x' | 'y'> = {}): PropDef => ({ kind, x, y, ...extra });

/** Several props of one kind at listed spots. */
export const props = (kind: PropKind, spots: [number, number, number?][], scale?: number): PropDef[] =>
  spots.map(([x, y, rot], i) => ({ kind, x, y, variant: i, ...(rot !== undefined && { rot }), ...(scale !== undefined && { scale }) }));

/**
 * A wall of resizable pieces (planks, fences, planters, block walls) from one
 * point to another, cut into pieces no longer than `piece` tiles.
 */
export function wall(kind: PropKind, x0: number, y0: number, x1: number, y1: number, thickness?: number, piece = 10): PropDef[] {
  const length = hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.ceil(length / piece));
  const rot = atan2(y1 - y0, x1 - x0);
  const shape = (PROP_DEFS[kind] as PropShape).shape;
  const h = thickness ?? (shape?.kind === 'rect' ? shape.h : 1);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return { kind, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, rot, w: length / n, h, variant: i };
  });
}

/** Soldiers of the other army who hold one spot. */
export const tan = (unit: UnitSpawn['unit'], x: number, y: number, count = 1, radius = 6, extra: Partial<UnitSpawn> = {}): UnitSpawn =>
  ({ unit, x, y, count, faction: 'tan', guard: { radius }, facing: Math.PI, ...extra });

/** A Tan patrol that walks the same round until it sees somebody. */
export const beat = (unit: UnitSpawn['unit'], count: number, ...round: [number, number][]): UnitSpawn =>
  ({ unit, x: round[0][0], y: round[0][1], count, faction: 'tan', patrol: round.slice(1).map(([x, y]) => ({ x, y })) });

/** Snap-cap mines of the other army. */
export const mines = (...spots: [number, number][]): MineSpawn[] => spots.map(([x, y]) => ({ x, y }));

/**
 * Ants that only live here. They carry crumbs along their own trail, nobody
 * shoots at them, and they pay no attention to either army.
 */
export function anthill(tx: number, ty: number, crumbs: [number, number][], foragers = 5): { buildings: BuildingSpawn[]; units: UnitSpawn[]; nodes: NodeSpawn[] } {
  const [x, y] = [tx + BURROW / 2, ty + BURROW / 2];
  const d = hypot(crumbs[0][0] - x, crumbs[0][1] - y) || 1;
  const door = { x: x + ((crumbs[0][0] - x) / d) * 3, y: y + ((crumbs[0][1] - y) / d) * 3 };
  return {
    buildings: [{ building: 'burrow', tx, ty, faction: 'neutral' }],
    units: [{ unit: 'antWorker', ...door, count: foragers, faction: 'neutral' }],
    nodes: crumbs.map(([cx, cy]) => ({ node: 'crumbs', x: cx, y: cy, amount: 4000 })),
  };
}

/** Attacks by the clock: `squads(i)` says who comes the i-th time and which way. */
export function raids(id: string, times: number[], squads: (i: number) => { units: [UnitSpawn['unit'], number][]; path: Vec2[]; text?: string; speaker?: SpeakerId }[], tag?: string): TriggerDef[] {
  return times.map((time, i) => {
    const parts = squads(i);
    const text = parts.find((p) => p.text);
    return {
      id: `${id}-${i + 1}`,
      when: { kind: 'time', at: time },
      do: [
        { kind: 'spawnUnits', units: parts.flatMap((p) => p.units.filter(([, n]) => n > 0).map(([unit, count], k): UnitSpawn => ({ unit, count, x: p.path[0].x, y: p.path[0].y + k * 0.6, faction: 'tan', march: p.path.slice(1), ...(tag && { tag }) }))) },
        ...parts.map((p) => ({ kind: 'ping' as const, x: p.path[0].x, y: p.path[0].y, tone: 'warning' as const })),
        ...(text ? [{ kind: 'message' as const, speaker: text.speaker ?? ('scout' as const), text: text.text!, tone: 'warning' as const }] : []),
      ],
    };
  });
}

type Decoration = 'leaf' | 'clover' | 'daisy' | 'grassTuft' | 'bottleCap' | 'twig' | 'petal' | 'cereal' | 'dust' | 'paperclip';

/** Scatters walk-through decoration over a rectangle, always the same way. */
export function strew(kinds: Decoration[], seed: number, x: number, y: number, w: number, h: number, count: number): PropDef[] {
  return Array.from({ length: count }, (_, i) => ({
    kind: kinds[Math.floor(hash2(i, 3, seed) * kinds.length)],
    x: x + hash2(i, 1, seed) * w,
    y: y + hash2(i, 2, seed) * h,
    rot: hash2(i, 4, seed) * Math.PI * 2,
    scale: 0.8 + hash2(i, 5, seed) * 0.5,
    variant: i % 4,
  }));
}
