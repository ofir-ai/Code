import { describe, expect, it } from 'vitest';
import { overlaps, rig, wall } from './fixtures';
import { BUILDING_DEFS, UNIT_DEFS } from '../../src/shared/catalog';

const hq = { building: 'hq' as const, tx: 8, ty: 20 };
const ids = (us: { id: number }[]) => us.map((u) => u.id);

describe('gathering', () => {
  it('gathers, delivers and goes back to the same pile on its own', () => {
    const g = rig({ plastic: 0, buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22 }], nodes: [{ node: 'toyTruck', x: 22, y: 22, amount: 500 }] });
    const [w] = g.units();
    const node = [...g.sim.state.nodes.values()][0];
    expect(g.sim.issue({ type: 'gather', units: [w.id], node: node.id }).ok).toBe(true);
    g.run(60);
    const trips = g.of('resourceDelivered');
    expect(trips.length).toBeGreaterThanOrEqual(4);
    const total = trips.reduce((s, e) => s + e.amount, 0);
    expect(g.sim.state.economy.plastic).toBe(total);
    expect(g.sim.state.economy.plasticDelivered).toBe(total);
    expect(node.amount + total + (w.carrying?.amount ?? 0)).toBe(500);
    expect(w.orders[0]).toMatchObject({ kind: 'gather', target: node.id });
  });

  it('earns more once a depot stands next to the toys, and builders start using it', () => {
    const income = (depot: boolean) => {
      const g = rig({ plastic: 100, buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22, count: 4 }], nodes: [{ node: 'toyCastle', x: 44, y: 22, amount: 5000 }] });
      const node = [...g.sim.state.nodes.values()][0];
      if (depot) {
        expect(g.sim.issue({ type: 'build', units: ids(g.units()), building: 'depot', tx: 37, ty: 20 })).toMatchObject({ ok: true });
        expect(g.sim.state.economy.plastic).toBe(0);
        g.until(() => g.count('buildingCompleted') === 1, 40, 'depot');
        g.run(1);
        for (const u of g.units()) expect(u.orders[0]).toMatchObject({ kind: 'gather', target: node.id });
      } else g.sim.issue({ type: 'gather', units: ids(g.units()), node: node.id });
      g.run(90);
      return g.sim.state.economy.plasticDelivered;
    };
    const far = income(false), near = income(true);
    expect(far).toBeGreaterThan(20);
    expect(near).toBeGreaterThan(far * 1.7);
  });

  it('moves on to a similar pile when one runs dry, then idles', () => {
    const g = rig({ buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22, count: 2 }], nodes: [{ node: 'toyTruck', x: 20, y: 22, amount: 25 }, { node: 'toyRobot', x: 26, y: 26, amount: 25 }] });
    const [a, b] = [...g.sim.state.nodes.values()];
    g.sim.issue({ type: 'gather', units: ids(g.units()), node: a.id });
    g.until(() => !g.sim.state.nodes.has(a.id), 40, 'first pile empty');
    g.until(() => !g.sim.state.nodes.has(b.id), 60, 'second pile empty');
    g.run(20);
    expect(g.sim.state.economy.plasticDelivered).toBe(50);
    expect(g.count('nodeDepleted')).toBe(2);
    for (const u of g.units()) expect(u.orders).toHaveLength(0);
  });

  it('keeps ten workers on one pile busy through a narrow lane', () => {
    const g = rig({ plastic: 0, map: { props: wall(20, 64, 22, 1) }, buildings: [hq], units: [{ unit: 'worker', x: 15, y: 22, count: 10 }], nodes: [{ node: 'toyCastle', x: 27, y: 22, amount: 5000 }] });
    const node = [...g.sim.state.nodes.values()][0];
    g.sim.issue({ type: 'gather', units: ids(g.units()), node: node.id });
    g.run(60, () => expect(overlaps(g.sim)).toEqual([]));
    const per = new Map<number, number>();
    for (const e of g.of('resourceDelivered')) per.set(e.worker, (per.get(e.worker) ?? 0) + 1);
    expect(per.size).toBe(10);
    expect(Math.min(...per.values())).toBeGreaterThanOrEqual(2);
  });

  it('carries battery packs home as power and unloads old cargo first', () => {
    const g = rig({ plastic: 0, power: 0, buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22 }], nodes: [{ node: 'toyTruck', x: 20, y: 18, amount: 100 }, { node: 'batteryPack', x: 20, y: 26, amount: 30 }] });
    const [w] = g.units();
    const [toy, pack] = [...g.sim.state.nodes.values()];
    g.sim.issue({ type: 'gather', units: [w.id], node: toy.id });
    g.until(() => (w.carrying?.amount ?? 0) >= 4, 20);
    g.sim.issue({ type: 'gather', units: [w.id], node: pack.id });
    g.run(60);
    expect(g.sim.state.economy.plastic).toBeGreaterThanOrEqual(4);
    expect(g.sim.state.economy.powerDelivered).toBe(30);
    expect(g.sim.state.economy.power).toBe(30);
  });
});

describe('construction', () => {
  it('explains why a spot is not usable', () => {
    const g = rig({
      dark: true, buildings: [hq], nodes: [{ node: 'toyTruck', x: 18, y: 26, amount: 100 }],
      units: [{ unit: 'worker', x: 14, y: 22 }, { unit: 'antSoldier', x: 16, y: 16 }],
      map: { patches: [{ surface: 'mud', shape: 'rect', x: 14, y: 28, w: 4, h: 4, rough: 0 }], props: [{ kind: 'toyBlock', x: 9, y: 15 }] },
    });
    const code = (tx: number, ty: number) => g.sim.checkPlacement('depot', tx, ty).code;
    expect(code(9, 21)).toBe('blockedByBuilding');
    expect(code(15, 24)).toBe('tooCloseToNode');
    expect(code(14, 28)).toBe('blockedByTerrain');
    expect(code(8, 14)).toBe('blockedByTerrain');
    expect(code(15, 15)).toBe('blockedByUnit');
    expect(code(50, 50)).toBe('notExplored');
    expect(code(-1, 21)).toBe('outOfBounds');
    expect(code(13, 21)).toBeUndefined();
    const check = g.sim.checkPlacement('depot', 6, 18);
    expect(check.ok).toBe(false);
    expect(check.tiles).toHaveLength(9);
    expect(check.tiles.filter((t) => !t).length).toBe(1);
  });

  it('names missing requirements and money', () => {
    const g = rig({ plastic: 60, power: 0, buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22 }], rules: { buildings: ['depot', 'barracks', 'workshop'], units: ['worker'] } });
    expect(g.sim.buildBlocker('workshop')?.message).toBe('Requires a Barracks.');
    expect(g.sim.buildBlocker('depot')?.message).toBe('Not enough plastic: need 40 more.');
    expect(g.sim.buildBlocker('zapper')?.message).toBe('The Zapper is not available in this mission.');
    expect(g.sim.issue({ type: 'build', units: [g.units()[0].id], building: 'depot', tx: 20, ty: 20 })).toMatchObject({ ok: false, code: 'noPlastic' });
    expect(g.sim.state.economy.plastic).toBe(60);
  });

  it('pushes friendly units out of the footprint and blocks the ground', () => {
    const g = rig({ buildings: [hq], units: [{ unit: 'worker', x: 24, y: 24 }, { unit: 'trooper', x: 26, y: 26, count: 5 }] });
    const [w] = g.units('worker');
    expect(g.sim.issue({ type: 'build', units: [w.id], building: 'workshop', tx: 24, ty: 24 })).toMatchObject({ ok: false });
    expect(g.sim.issue({ type: 'build', units: [w.id], building: 'barracks', tx: 25, ty: 25 })).toMatchObject({ ok: true });
    g.run(1.5);
    expect(overlaps(g.sim)).toEqual([]);
    g.run(24);
    expect(g.count('buildingCompleted')).toBe(1);
    const b = [...g.sim.state.buildings.values()].find((x) => x.type === 'barracks')!;
    expect(b.complete).toBe(true);
    expect(b.hp).toBeGreaterThan(b.maxHp * 0.98);
  });

  it('builds faster with more hands, with diminishing returns', () => {
    const time = (n: number) => {
      const g = rig({ buildings: [hq], units: [{ unit: 'worker', x: 18, y: 26, count: n }] });
      g.sim.issue({ type: 'build', units: ids(g.units()), building: 'barracks', tx: 17, ty: 20 });
      return g.until(() => g.count('buildingCompleted') === 1, 60);
    };
    const one = time(1), three = time(3);
    expect(three).toBeLessThan(one * 0.65);
    expect(three).toBeGreaterThan(one / 3);
  });

  it('resumes, repairs and refunds', () => {
    const g = rig({ plastic: 500, buildings: [hq, { building: 'depot', tx: 20, ty: 10, hpFraction: 0.5, tag: 'hurt' }], units: [{ unit: 'worker', x: 14, y: 22 }] });
    const [w] = g.units();
    const placed = g.sim.issue({ type: 'build', units: [w.id], building: 'barracks', tx: 17, ty: 20 });
    const id = (placed as { entity: number }).entity;
    g.run(8);
    g.sim.issue({ type: 'stop', units: [w.id] });
    const site = g.sim.state.buildings.get(id)!;
    const at = site.progress;
    expect(at).toBeGreaterThan(0.1);
    g.run(3);
    expect(site.progress).toBeCloseTo(at, 1);
    g.sim.issue({ type: 'repair', units: [w.id], target: id });
    g.until(() => site.complete, 40, 'resumed construction');
    const depot = [...g.sim.state.buildings.values()].find((b) => b.tag === 'hurt')!;
    const before = g.sim.state.economy.plastic;
    g.sim.issue({ type: 'repair', units: [w.id], target: depot.id });
    g.until(() => depot.hp >= depot.maxHp, 60, 'repair');
    expect(before - g.sim.state.economy.plastic).toBeGreaterThan(5);
    expect(before - g.sim.state.economy.plastic).toBeLessThan(BUILDING_DEFS.depot.cost.plastic / 2);
    const money = g.sim.state.economy.plastic;
    g.sim.issue({ type: 'demolish', building: id });
    expect(g.sim.state.economy.plastic - money).toBe(BUILDING_DEFS.barracks.cost.plastic / 2);
    g.run(0.1);
    expect(g.count('buildingRemoved')).toBe(1);
    expect(g.sim.state.buildings.has(id)).toBe(false);
  });
});

describe('training', () => {
  it('refunds the queue when ants destroy the building', () => {
    const g = rig({ plastic: 200, buildings: [hq, { building: 'barracks', tx: 30, ty: 20, hpFraction: 0.02 }], units: [{ unit: 'antMajor', x: 29, y: 21.5 }] });
    const b = [...g.sim.state.buildings.values()][1];
    g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' });
    g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' });
    expect(g.sim.state.economy.plastic).toBe(80);
    g.until(() => g.count('buildingDestroyed') === 1, 9);
    expect(g.sim.state.economy.plastic).toBe(200);
  });

  it('pays on queueing, refunds on cancel and trains in order', () => {
    const g = rig({ plastic: 200, buildings: [hq, { building: 'barracks', tx: 16, ty: 20 }] });
    const b = [...g.sim.state.buildings.values()][1];
    expect(g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' }).ok).toBe(true);
    expect(g.sim.issue({ type: 'train', building: b.id, unit: 'scout' }).ok).toBe(true);
    expect(g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' }).ok).toBe(true);
    expect(g.sim.state.economy.plastic).toBe(200 - 165);
    expect(g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' })).toMatchObject({ ok: false, code: 'noPlastic', message: 'Not enough plastic: need 25 more.' });
    g.sim.issue({ type: 'cancelTrain', building: b.id, index: 2 });
    expect(g.sim.state.economy.plastic).toBe(95);
    g.until(() => g.count('unitTrained') === 2, 20);
    expect(g.of('unitTrained').map((e) => e.unit)).toEqual(['trooper', 'scout']);
    expect(g.sim.state.stats.unitsTrained).toBe(2);
  });

  it('honours requirements and the unit cap', () => {
    const g = rig({ unitCap: 3, buildings: [hq, { building: 'barracks', tx: 16, ty: 20 }], units: [{ unit: 'trooper', x: 30, y: 30, count: 2 }] });
    const [base, b] = [...g.sim.state.buildings.values()];
    expect(g.sim.trainBlocker(b.id, 'sprayer')?.message).toBe('Requires a Battery Station.');
    expect(g.sim.trainBlocker(b.id, 'tank')?.message).toContain('cannot train');
    expect(g.sim.issue({ type: 'train', building: base.id, unit: 'worker' }).ok).toBe(true);
    expect(g.sim.state.economy.unitCount).toBe(3);
    expect(g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' })).toMatchObject({ ok: false, code: 'unitCap' });
  });

  it('sends recruits to the rally point, workers straight to work', () => {
    const g = rig({ buildings: [hq, { building: 'barracks', tx: 16, ty: 20 }], nodes: [{ node: 'toyTruck', x: 24, y: 34, amount: 300 }] });
    const [base, b] = [...g.sim.state.buildings.values()];
    const node = [...g.sim.state.nodes.values()][0];
    g.sim.issue({ type: 'setRally', building: b.id, x: 40, y: 12 });
    g.sim.issue({ type: 'setRally', building: base.id, x: node.x, y: node.y, target: node.id });
    for (let i = 0; i < 5; i++) g.sim.issue({ type: 'train', building: b.id, unit: 'trooper' });
    g.sim.issue({ type: 'train', building: base.id, unit: 'worker' });
    g.until(() => g.count('unitTrained') === 6, 60);
    g.run(14);
    for (const u of g.units('trooper')) expect(Math.hypot(u.x - 40, u.y - 12)).toBeLessThan(4);
    expect(g.of('resourceDelivered').length).toBeGreaterThan(0);
  });

  it('finds an exit even when the base is packed', () => {
    const buildings = [hq];
    const g = rig({ buildings: [...buildings, ...[...Array(4)].flatMap((_, i) => [{ building: 'barricade' as const, tx: 8 + i, ty: 24 }, { building: 'barricade' as const, tx: 8 + i, ty: 19 }]), ...[...Array(6)].map((_, i) => ({ building: 'barricade' as const, tx: 12, ty: 19 + i }))] });
    const base = [...g.sim.state.buildings.values()][0];
    g.sim.issue({ type: 'train', building: base.id, unit: 'worker' });
    g.run(UNIT_DEFS.worker.buildTime + 2);
    expect(g.count('unitTrained')).toBe(1);
    expect(overlaps(g.sim)).toEqual([]);
  });
});
