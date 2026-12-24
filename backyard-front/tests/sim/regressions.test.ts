import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/shared/rng';
import type { PropKind } from '../../src/shared/terrain';
import { hashState } from '../../src/sim';
import { overlaps, rig } from './fixtures';

const hq = { building: 'hq' as const, tx: 8, ty: 20 };
const ids = (us: { id: number }[]) => us.map((u) => u.id);

describe('random maps', () => {
  const kinds: PropKind[] = ['rock', 'toyBlock', 'flowerpot', 'brick', 'log', 'domino', 'pebble', 'stump', 'bucket', 'planterBox', 'stick'];
  for (const seed of [12, 16, 17, 21, 33]) {
    it(`mixed groups always arrive, form up and settle (seed ${seed})`, () => {
      const r = new Rng(seed);
      const props = Array.from({ length: 45 }, () => ({ kind: r.pick(kinds), x: r.range(4, 76), y: r.range(4, 76), rot: r.range(0, 3) }));
      const hoses = [{ points: [{ x: r.range(20, 60), y: 0 }, { x: r.range(20, 60), y: 25 }, { x: r.range(20, 60), y: 45 }] }];
      const g = rig({ width: 80, height: 80, map: { props, hoses }, seed, units: [{ unit: 'trooper', x: 20, y: 40, count: 14 }, { unit: 'tank', x: 24, y: 48, count: 3 }, { unit: 'scout', x: 18, y: 34, count: 3 }, { unit: 'lobber', x: 16, y: 44, count: 4 }] });
      const us = g.units();
      for (let k = 0; k < 4; k++) {
        if (!g.sim.issue({ type: 'move', units: ids(us), x: r.range(5, 75), y: r.range(5, 75) }).ok) continue;
        const slots = us.map((u) => ({ x: u.orders[0]?.x ?? u.x, y: u.orders[0]?.y ?? u.y }));
        g.until(() => us.every((u) => u.orders.length === 0), 90, 'everyone to arrive');
        expect(overlaps(g.sim)).toEqual([]);
        const off = us.filter((u) => Math.min(...slots.map((s) => Math.hypot(s.x - u.x, s.y - u.y))) > 1.5);
        expect(off.length).toBeLessThanOrEqual(2);
      }
    });
  }
});

describe('odd situations', () => {
  it('tells the player once when there is nowhere to unload', () => {
    const g = rig({ units: [{ unit: 'worker', x: 14, y: 22, count: 2 }], nodes: [{ node: 'toyTruck', x: 20, y: 22, amount: 300 }] });
    g.sim.issue({ type: 'gather', units: ids(g.units()), node: [...g.sim.state.nodes.values()][0].id });
    g.run(60);
    expect(g.of('orderFailed').filter((e) => e.code === 'noDepot').length).toBeLessThanOrEqual(2);
    g.sim.script.spawnBuildings([{ building: 'outpost', tx: 10, ty: 20, faction: 'ally' }]);
    g.run(12);
    expect(g.sim.state.economy.plasticDelivered).toBeGreaterThan(0);
  });

  it('builds a queued line of barricades', () => {
    const g = rig({ plastic: 200, buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22, count: 2 }] });
    for (let k = 0; k < 5; k++) expect(g.sim.issue({ type: 'build', units: ids(g.units()), building: 'barricade', tx: 24, ty: 18 + k, queue: k > 0 }).ok).toBe(true);
    expect(g.sim.state.economy.plastic).toBe(125);
    g.until(() => g.count('buildingCompleted') === 5, 40, 'five barricades');
    expect(overlaps(g.sim)).toEqual([]);
  });

  it('an attacker in the dark is given away by its own shots', () => {
    const g = rig({ dark: true, visionScale: 0.4, units: [{ unit: 'trooper', x: 20, y: 20, count: 3 }, { unit: 'antSpitter', x: 25.8, y: 20 }] });
    const ant = g.units('antSpitter')[0];
    g.until(() => ant.lastAttackTick > 0, 6, 'spitter opens fire');
    g.until(() => ant.hp < ant.maxHp || !g.sim.state.units.has(ant.id), 5, 'troopers answer');
  });

  it('rescued units may exceed the cap, training then waits', () => {
    const g = rig({ unitCap: 3, buildings: [hq], units: [{ unit: 'scout', x: 30, y: 30, count: 2 }, { unit: 'worker', x: 31, y: 40, count: 3, stranded: true }] });
    const base = [...g.sim.state.buildings.values()][0];
    expect(g.sim.issue({ type: 'train', building: base.id, unit: 'worker' }).ok).toBe(true);
    g.sim.issue({ type: 'move', units: ids(g.units('scout')), x: 31, y: 38 });
    g.run(20);
    expect(g.sim.state.economy.unitCount).toBe(6);
    expect(base.queue[0].blocked).toBe(true);
    expect(g.sim.trainBlocker(base.id, 'worker')?.message).toBe('Unit limit reached (3).');
  });

  it('survives nonsense commands', () => {
    const g = rig({ buildings: [hq], units: [{ unit: 'worker', x: 14, y: 22 }, { unit: 'antSoldier', x: 50, y: 50 }] });
    const [w] = g.units('worker'), [ant] = g.units('antSoldier');
    const before = hashState(g.sim);
    const bad = [
      g.sim.issue({ type: 'move', units: [], x: 5, y: 5 }),
      g.sim.issue({ type: 'move', units: [ant.id], x: 5, y: 5 }),
      g.sim.issue({ type: 'move', units: [w.id], x: NaN, y: 5 }),
      g.sim.issue({ type: 'gather', units: [w.id], node: 12345 }),
      g.sim.issue({ type: 'attack', units: [w.id], target: w.id }),
      g.sim.issue({ type: 'follow', units: [w.id], target: w.id }),
      g.sim.issue({ type: 'repair', units: [w.id], target: ant.id }),
      g.sim.issue({ type: 'build', units: [w.id], building: 'nest', tx: 30, ty: 30 }),
      g.sim.issue({ type: 'build', units: [w.id], building: 'depot', tx: 30.5, ty: 30 }),
      g.sim.issue({ type: 'cancelTrain', building: 1, index: 3 }),
      g.sim.issue({ type: 'demolish', building: 999 }),
      g.sim.issue({ type: 'returnCargo', units: [w.id] }),
    ];
    for (const r of bad) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/^[A-Z].*\.$/);
    }
    expect(hashState(g.sim)).toBe(before);
  });

  it('a convoy squeezes past idle soldiers on the road', () => {
    const g = rig({ units: [{ unit: 'truck', x: 10, y: 30, convoy: { path: [{ x: 45, y: 30 }] }, count: 3 }, { unit: 'trooper', x: 20, y: 30, count: 9 }] });
    g.run(1);
    g.sim.issue({ type: 'follow', units: ids(g.units('trooper')).slice(0, 4), target: g.units('truck')[0].id });
    g.until(() => g.count('convoyArrived') === 3, 60, 'three trucks');
    expect(overlaps(g.sim)).toEqual([]);
    const t = g.units('truck');
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(t[i].x - t[j].x, t[i].y - t[j].y)).toBeGreaterThan(1.4);
  });
});
