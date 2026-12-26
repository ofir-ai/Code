import { describe, expect, it } from 'vitest';
import { atan2, cos, hypot, root, sin } from '../../src/shared/dmath';
import { Rng } from '../../src/shared/rng';

/** The simulation's own mathematics must agree with the real thing to the last few digits. */
describe('deterministic mathematics', () => {
  const r = new Rng(11);
  it('agrees with the engine', () => {
    for (let i = 0; i < 20000; i++) {
      const a = r.range(-60, 60), x = r.range(-90, 90), y = r.range(-90, 90);
      expect(Math.abs(sin(a) - Math.sin(a))).toBeLessThan(1e-14);
      expect(Math.abs(cos(a) - Math.cos(a))).toBeLessThan(1e-14);
      expect(Math.abs(atan2(y, x) - Math.atan2(y, x))).toBeLessThan(1e-14);
      expect(Math.abs(hypot(x, y) - Math.hypot(x, y))).toBeLessThan(1e-12);
      const b = Math.abs(x) / 9;
      expect(Math.abs(root(b, 0.7) - b ** 0.7)).toBeLessThan(1e-9);
    }
  });
  it('handles the axes', () => {
    for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [1, 1], [-1, -1]]) expect(atan2(y, x)).toBeCloseTo(Math.atan2(y, x), 14);
    expect(root(1, 0.7)).toBe(1);
  });
});
