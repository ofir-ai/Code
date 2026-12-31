import { describe, expect, it } from 'vitest';
import { ZOOM, clampFocus, footprint, pitchFor } from '../../src/present/input/camera';
import { MinimapTransform } from '../../src/present/hud/minimap';
import { PROP_DEFS, propExtent, type PropKind } from '../../src/shared/terrain';
import { buildProp } from '../../src/present/gfx/models-props';
import { BUILDING_MODELS, NODE_MODELS } from '../../src/present/gfx/models-buildings';
import { UNIT_MODELS } from '../../src/present/gfx/models-units';
import { BUILDING_DEFS, NODE_DEFS } from '../../src/shared/catalog';
import type { BuildingType, NodeType, UnitType } from '../../src/shared/types';
import type { Model } from '../../src/present/gfx/geo';

describe('camera', () => {
  const map = { width: 96, height: 80 };
  it('keeps the view within a few tiles of the map at every zoom and shape', () => {
    for (const span of [ZOOM.min, ZOOM.start, ZOOM.max])
      for (const aspect of [16 / 9, 16 / 10, 21 / 9]) {
        const f = footprint(span, aspect);
        for (const [x, y] of [[-50, -50], [500, 500], [48, 40]]) {
          const c = clampFocus(x, y, span, aspect, map);
          expect(c.x - f.side).toBeGreaterThanOrEqual(-4.01);
          expect(c.x + f.side).toBeLessThanOrEqual(map.width + 4.01);
          expect(c.y - f.north).toBeGreaterThanOrEqual(-6.51);
          expect(c.y + f.south).toBeLessThanOrEqual(map.height + 4.01);
        }
      }
  });
  it('centres maps smaller than the view', () => {
    expect(clampFocus(0, 0, 44, 2, { width: 20, height: 12 }).x).toBe(10);
  });
  it('gets steeper when zoomed out', () => {
    expect(pitchFor(ZOOM.min)).toBeLessThan(pitchFor(ZOOM.start));
    expect(pitchFor(ZOOM.start)).toBeLessThan(pitchFor(ZOOM.max));
  });
});

describe('minimap', () => {
  it('converts both ways on maps of any shape', () => {
    for (const [w, h] of [[64, 56], [126, 100], [60, 120]]) {
      const t = new MinimapTransform(w, h, 200);
      const p = t.toPanel(12.5, 30);
      const m = t.toMap(p.x, p.y);
      expect(m.x).toBeCloseTo(12.5);
      expect(m.y).toBeCloseTo(30);
    }
  });
  it('clamps clicks beside the map', () => {
    const t = new MinimapTransform(100, 50, 200);
    expect(t.toMap(-20, 0)).toEqual({ x: 0, y: 0 });
    expect(t.toMap(500, 199)).toEqual({ x: 100, y: 50 });
  });
});

/** Reach of a model from its middle; `below` leaves out whatever hangs over people's heads. */
function bounds(m: Model, below = Infinity): { x: number; z: number; bad: number } {
  const p = m.geometry.getAttribute('position').array;
  let x = 0;
  let z = 0;
  let bad = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2])) bad++;
    if (p[i + 1] > below) continue;
    x = Math.max(x, Math.abs(p[i]));
    z = Math.max(z, Math.abs(p[i + 2]));
  }
  return { x, z, bad };
}

/** Thin parts that may stick out: the handle of a mug, a loose thread and a cable on the floor. */
const LOOSE_END: Partial<Record<PropKind, number>> = { mug: 0.5, yarn: 2.4, powerStrip: 1.7 };

describe('models', () => {
  it.each(Object.keys(PROP_DEFS) as PropKind[])('prop %s fills its collision shape', (kind) => {
    const def = { kind, x: 0, y: 0, variant: 0 };
    const e = propExtent(def);
    const b = bounds(buildProp(def), 3);
    expect(b.bad).toBe(0);
    if (!e) return;
    const [hw, hh] = e.kind === 'circle' ? [e.r, e.r] : [e.w / 2, e.h / 2];
    // Close to the blocked area: neither invisible walls nor deep overlap.
    expect(b.x).toBeGreaterThan(hw * 0.72);
    expect(b.x).toBeLessThan(hw * 1.15 + 0.25 + (LOOSE_END[kind] ?? 0));
    expect(b.z).toBeGreaterThan(hh * 0.55);
    expect(b.z).toBeLessThan(hh * 1.2 + 0.4 + (LOOSE_END[kind] ?? 0));
  });
  it.each(Object.keys(BUILDING_MODELS) as BuildingType[])('building %s stays on its footprint', (t) => {
    const b = bounds(BUILDING_MODELS[t]());
    expect(b.bad).toBe(0);
    expect(Math.max(b.x, b.z)).toBeLessThan(BUILDING_DEFS[t].size / 2 + 0.45);
  });
  it.each(Object.keys(NODE_MODELS) as NodeType[])('node %s matches its radius', (t) => {
    const b = bounds(NODE_MODELS[t]());
    expect(b.bad).toBe(0);
    expect(Math.max(b.x, b.z)).toBeGreaterThan(NODE_DEFS[t].radius * 0.75);
    expect(Math.max(b.x, b.z)).toBeLessThan(NODE_DEFS[t].radius * 1.25 + 0.1);
  });
  it.each(Object.keys(UNIT_MODELS) as UnitType[])('unit %s stays within its vertex budget', (t) => {
    const m = UNIT_MODELS[t]();
    expect(bounds(m).bad).toBe(0);
    expect(m.geometry.getAttribute('position').count).toBeLessThan(8000);
  });
});
