import { describe, expect, it } from 'vitest';
import { overlaps, rig, wall } from './fixtures';

const ids = (us: { id: number }[]) => us.map((u) => u.id);

describe('movement', () => {
  it('walks around an obstacle without touching it', () => {
    const g = rig({ map: { props: [{ kind: 'flowerpot', x: 24, y: 24 }] }, units: [{ unit: 'trooper', x: 15, y: 24 }] });
    const [u] = g.units();
    expect(g.sim.issue({ type: 'move', units: [u.id], x: 33, y: 24 }).ok).toBe(true);
    const t = g.until(() => u.orders.length === 0, 15, 'arrival');
    expect(Math.hypot(u.x - 33, u.y - 24)).toBeLessThan(0.3);
    expect(t).toBeLessThan(9);
    expect(overlaps(g.sim)).toEqual([]);
  });

  it('never cuts corners or enters solid tiles on the way', () => {
    const g = rig({ map: { props: [...wall(20, 64, 30, 1), ...wall(30, 64, 12, 2), { kind: 'toyBlock', x: 25, y: 24 }] }, units: [{ unit: 'trooper', x: 10, y: 10, count: 6 }] });
    g.sim.issue({ type: 'move', units: ids(g.units()), x: 40, y: 40 });
    g.run(40, () => expect(overlaps(g.sim)).toEqual([]));
    for (const u of g.units()) expect(Math.hypot(u.x - 40, u.y - 40)).toBeLessThan(3.5);
  });

  it('brings 20 units through a 2-tile gap', () => {
    const g = rig({ map: { props: wall(30, 64, 30, 2) }, units: [{ unit: 'trooper', x: 18, y: 20, count: 20 }] });
    g.sim.issue({ type: 'move', units: ids(g.units()), x: 44, y: 30 });
    const t = g.until(() => g.units().every((u) => u.orders.length === 0), 40, 'all 20 through');
    for (const u of g.units()) expect(Math.hypot(u.x - 44, u.y - 30)).toBeLessThan(5);
    expect(overlaps(g.sim)).toEqual([]);
    expect(t).toBeLessThan(22);
  });

  it('lets two groups pass each other in a 2-tile gap', () => {
    const g = rig({ map: { props: wall(30, 64, 30, 2) }, units: [{ unit: 'trooper', x: 18, y: 31, count: 10, tag: 'a' }, { unit: 'trooper', x: 44, y: 31, count: 10, tag: 'b' }] });
    const a = g.units().filter((u) => u.tag === 'a'), b = g.units().filter((u) => u.tag === 'b');
    g.sim.issue({ type: 'move', units: ids(a), x: 44, y: 31 });
    g.sim.issue({ type: 'move', units: ids(b), x: 18, y: 31 });
    g.until(() => g.units().every((u) => u.orders.length === 0), 45, 'both groups across');
    for (const u of a) expect(u.x).toBeGreaterThan(38);
    for (const u of b) expect(u.x).toBeLessThan(24);
  });

  it('routes a tank around a 1-tile gap that infantry use', () => {
    const props = [
      { kind: 'fence' as const, x: 30.5, y: 7.5, w: 1, h: 15 },
      { kind: 'fence' as const, x: 30.5, y: 28, w: 1, h: 24 },
      { kind: 'fence' as const, x: 30.5, y: 53.5, w: 1, h: 21 },
    ]; // openings: y 15..16 (1 tile) and y 40..43 (3 tiles)
    const g = rig({ map: { props }, units: [{ unit: 'tank', x: 22, y: 15.5 }, { unit: 'trooper', x: 22, y: 18 }] });
    const [tank] = g.units('tank'), [inf] = g.units('trooper');
    let maxTank = 0, maxInf = 0;
    g.sim.issue({ type: 'move', units: [tank.id], x: 38, y: 15.5 });
    g.sim.issue({ type: 'move', units: [inf.id], x: 38, y: 18 });
    g.run(50, () => {
      maxTank = Math.max(maxTank, tank.y);
      maxInf = Math.max(maxInf, inf.y);
    });
    expect(Math.hypot(tank.x - 38, tank.y - 15.5)).toBeLessThan(0.5);
    expect(maxTank).toBeGreaterThan(38);
    expect(maxInf).toBeLessThan(22);
    expect(overlaps(g.sim)).toEqual([]);
  });

  it('drives a tank through an exact 2-tile gap', () => {
    const g = rig({ map: { props: wall(30, 64, 30, 2) }, units: [{ unit: 'tank', x: 20, y: 22, count: 3 }] });
    g.sim.issue({ type: 'move', units: ids(g.units()), x: 42, y: 36 });
    g.until(() => g.units().every((u) => u.orders.length === 0), 40, 'tanks through');
    for (const u of g.units()) expect(u.x).toBeGreaterThan(36);
    expect(overlaps(g.sim)).toEqual([]);
  });

  it('refuses goals in a sealed area and accepts the nearest edge of an obstacle', () => {
    const g = rig({ map: { props: [...wall(40, 64, 63, 0), { kind: 'flowerpot', x: 24, y: 24 }] }, units: [{ unit: 'trooper', x: 15, y: 24 }] });
    const [u] = g.units();
    const r = g.sim.issue({ type: 'move', units: [u.id], x: 55, y: 30 });
    expect(r).toMatchObject({ ok: false, code: 'unreachable' });
    g.run(0.1);
    expect(g.of('orderFailed')[0]).toMatchObject({ code: 'unreachable' });
    expect(g.sim.issue({ type: 'move', units: [u.id], x: 24, y: 24 }).ok).toBe(true);
    g.until(() => u.orders.length === 0, 15);
    expect(Math.hypot(u.x - 24, u.y - 24)).toBeLessThan(4.6);
  });

  it('spreads a group over distinct spots and then stands still', () => {
    const g = rig({ units: [{ unit: 'trooper', x: 12, y: 12, count: 12 }, { unit: 'tank', x: 12, y: 18, count: 2 }, { unit: 'scout', x: 16, y: 12, count: 3 }] });
    g.sim.issue({ type: 'move', units: ids(g.units()), x: 40, y: 40 });
    g.until(() => g.units().every((u) => u.orders.length === 0), 40);
    g.run(1);
    const before = g.units().map((u) => ({ x: u.x, y: u.y }));
    g.run(3);
    g.units().forEach((u, i) => expect(Math.hypot(u.x - before[i].x, u.y - before[i].y)).toBeLessThan(0.05));
    const us = g.units();
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) expect(Math.hypot(us[i].x - us[j].x, us[i].y - us[j].y)).toBeGreaterThan(0.6);
  });

  it('idle units make room for a passing column', () => {
    const g = rig({ map: { props: wall(30, 64, 30, 2) }, units: [{ unit: 'trooper', x: 30.5, y: 31, count: 2, tag: 'plug' }, { unit: 'trooper', x: 20, y: 31, count: 5, tag: 'go' }] });
    const go = g.units().filter((u) => u.tag === 'go');
    g.sim.issue({ type: 'move', units: ids(go), x: 42, y: 31 });
    g.until(() => go.every((u) => u.orders.length === 0), 25, 'column past the plug');
    for (const u of go) expect(u.x).toBeGreaterThan(38);
  });

  it('follows queued waypoints in order', () => {
    const g = rig({ units: [{ unit: 'scout', x: 10, y: 10 }] });
    const [u] = g.units();
    g.sim.issue({ type: 'move', units: [u.id], x: 20, y: 10 });
    g.sim.issue({ type: 'move', units: [u.id], x: 20, y: 20, queue: true });
    expect(u.orders).toHaveLength(2);
    let corner = false;
    g.run(8, () => (corner ||= Math.hypot(u.x - 20, u.y - 10) < 0.5));
    expect(corner).toBe(true);
    expect(Math.hypot(u.x - 20, u.y - 20)).toBeLessThan(0.3);
  });
});
