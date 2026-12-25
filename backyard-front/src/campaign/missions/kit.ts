import { atan2, hypot } from '../../shared/dmath';
import { hash2 } from '../../shared/rng';
import { PROP_DEFS, type PropDef, type PropKind, type PropShape } from '../../shared/terrain';
import type { Vec2 } from '../../shared/types';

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
