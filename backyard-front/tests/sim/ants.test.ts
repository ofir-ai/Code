import { describe, expect, it } from 'vitest';
import { overlaps, rig } from './fixtures';

const hq = { building: 'hq' as const, tx: 8, ty: 28 };

describe('waves', () => {
  it('warns, counts down, launches, attacks the HQ and reports defeat', () => {
    const g = rig({
      buildings: [hq], units: [{ unit: 'trooper', x: 16, y: 30, count: 10 }],
      ants: { waves: [{ id: 'first', label: 'First wave', at: 12, warning: 8, from: { x: 56, y: 30 }, units: { antSoldier: 5, antSpitter: 2 }, via: [{ x: 40, y: 12 }], target: 'hq' }] },
    });
    g.run(3.9);
    expect(g.count('waveWarning')).toBe(0);
    expect(g.sim.state.waves).toHaveLength(0);
    g.run(0.2);
    expect(g.of('waveWarning')[0]).toMatchObject({ wave: 'first', label: 'First wave' });
    expect(g.of('waveWarning')[0].eta).toBeCloseTo(8, 0);
    const eta = g.sim.state.waves[0].eta;
    g.run(2);
    expect(g.sim.state.waves[0].eta).toBeCloseTo(eta - 2, 1);
    g.run(6.5);
    expect(g.sim.state.waves).toHaveLength(0);
    expect(g.of('waveLaunched')[0]).toMatchObject({ wave: 'first', count: 7 });
    let north = false;
    g.until(() => {
      north ||= g.units('antSoldier').some((u) => u.y < 16);
      return g.count('waveDefeated') === 1;
    }, 90, 'wave defeated');
    expect(north).toBe(true);
    expect(g.of('waveDefeated')[0].wave).toBe('first');
    expect(g.sim.state.stats.antsKilled).toBe(7);
  });

  it('arrives as a group instead of trickling in', () => {
    const g = rig({ width: 96, height: 64, buildings: [hq], ants: { waves: [{ id: 'mix', label: 'Mixed', at: 0, warning: 0, from: { x: 90, y: 30 }, units: { antSoldier: 6, antMajor: 1, antScout: 3 }, target: 'hq' }] } });
    const base = [...g.sim.state.buildings.values()][0];
    g.until(() => base.hp < base.maxHp, 90, 'first bite');
    const ants = g.units(undefined, 'ants');
    expect(ants).toHaveLength(10);
    const near = ants.filter((u) => Math.hypot(u.x - base.x, u.y - base.y) < 14);
    expect(near.length).toBeGreaterThanOrEqual(8);
  });

  it('script waves use the same telegraph; closed entrances cancel theirs', () => {
    const g = rig({
      buildings: [hq, { building: 'burrow', tx: 50, ty: 10, tag: 'b1' }], units: [{ unit: 'tank', x: 44, y: 11, count: 3 }],
      ants: { waves: [{ id: 's', label: 'Scripted', warning: 5, from: { x: 55, y: 50 }, units: { antWorker: 1 }, target: { x: 40, y: 50 } }, { id: 'b', label: 'From the burrow', at: 60, requiresTag: 'b1', from: { x: 51, y: 14 }, units: { antSoldier: 5 }, target: 'hq' }] },
    });
    const hole = [...g.sim.state.buildings.values()].find((b) => b.tag === 'b1')!;
    g.run(1);
    g.sim.script.startWave('s');
    g.run(0.5);
    expect(g.of('waveWarning').map((e) => e.wave)).toEqual(['s']);
    g.run(5);
    expect(g.of('waveLaunched').map((e) => e.wave)).toEqual(['s']);
    g.sim.issue({ type: 'attack', units: g.units('tank').map((u) => u.id), target: hole.id });
    g.run(60);
    expect(g.sim.state.buildings.has(hole.id)).toBe(false);
    expect(g.of('waveLaunched').some((e) => e.wave === 'b')).toBe(false);
    expect(g.of('waveDefeated').some((e) => e.wave === 'b')).toBe(true);
  });

  it('repeats with growth', () => {
    const g = rig({ buildings: [hq, { building: 'gunnest', tx: 40, ty: 30 }, { building: 'gunnest', tx: 40, ty: 27 }], ants: { waves: [{ id: 'r', label: 'Again', at: 1, warning: 1, from: { x: 56, y: 30 }, units: { antSoldier: 2 }, target: 'hq', repeat: { every: 10, growth: 2, times: 2 } }] } });
    g.run(45);
    expect(g.of('waveLaunched').map((e) => e.count)).toEqual([2, 4, 8]);
    expect(g.count('waveDefeated')).toBe(3);
  });

  it('retargets when the original target is gone and never freezes', () => {
    const g = rig({
      buildings: [{ building: 'depot', tx: 40, ty: 30, tag: 'bait', hpFraction: 0.1 }, { building: 'depot', tx: 10, ty: 10, hpFraction: 0.2 }],
      ants: { waves: [{ id: 'w', label: 'W', at: 0, warning: 0, from: { x: 56, y: 30 }, units: { antSoldier: 8 }, target: { tag: 'bait' } }] },
    });
    g.until(() => g.count('buildingDestroyed') === 2, 90, 'both depots destroyed');
  });

  it('spawns next to a blocked entrance point', () => {
    const g = rig({ buildings: [hq, { building: 'nest', tx: 50, ty: 28 }], ants: { waves: [{ id: 'w', label: 'W', at: 0, warning: 0, from: { x: 52.5, y: 30.5 }, units: { antSoldier: 14, antMajor: 2 }, target: 'hq' }] } });
    g.run(5);
    expect(overlaps(g.sim)).toEqual([]);
    const base = [...g.sim.state.buildings.values()][0];
    g.until(() => base.hp < base.maxHp, 60);
  });
});

describe('colony', () => {
  it('foragers bring crumbs home and run from soldiers', () => {
    const g = rig({ buildings: [{ building: 'nest', tx: 48, ty: 28 }], nodes: [{ node: 'crumbs', x: 40, y: 30, amount: 200 }], units: [{ unit: 'trooper', x: 8, y: 8, count: 3 }], ants: { foragersPerNest: 3 } });
    g.run(40);
    expect(g.of('resourceDelivered').filter((e) => e.resource === 'food').length).toBeGreaterThan(3);
    expect(g.sim.state.economy.plasticDelivered).toBe(0);
    g.sim.issue({ type: 'move', units: g.units('trooper').map((u) => u.id), x: 38, y: 30 });
    g.run(16);
    for (const u of g.units('antWorker')) expect(u.x).toBeGreaterThan(40);
  });

  it('garrisons are replaced slowly and run out during a siege', () => {
    const g = rig({ buildings: [{ building: 'nest', tx: 48, ty: 28 }], units: [{ unit: 'tank', x: 30, y: 30, count: 4 }, { unit: 'trooper', x: 28, y: 30, count: 10 }], ants: { garrison: { antSoldier: 4, antSpitter: 1 } } });
    expect(g.units(undefined, 'ants')).toHaveLength(5);
    const nest = [...g.sim.state.buildings.values()][0];
    g.sim.issue({ type: 'attackMove', units: g.units(undefined, 'player').map((u) => u.id), x: 46, y: 30 });
    g.run(20);
    g.sim.issue({ type: 'attack', units: g.units(undefined, 'player').map((u) => u.id), target: nest.id });
    g.until(() => !g.sim.state.buildings.has(nest.id), 120, 'nest destroyed');
    expect(g.sim.state.stats.antsKilled).toBeGreaterThanOrEqual(5);
    expect(g.sim.state.stats.antsKilled).toBeLessThanOrEqual(10);
  });

  it('a scout that gets home brings a raid to what it saw', () => {
    const g = rig({
      width: 80, buildings: [hq, { building: 'depot', tx: 40, ty: 10, tag: 'lonely' }, { building: 'nest', tx: 68, ty: 28 }], units: [{ unit: 'trooper', x: 16, y: 30, count: 6 }],
      ants: { scoutInterval: 5, scoutRoutes: [[{ x: 50, y: 12 }, { x: 36, y: 12 }]], raids: { firstAt: 25, interval: 60, size: 4, growth: 2, maxSize: 12, mix: ['antSoldier'] } },
    });
    g.until(() => g.count('antScoutReport') === 1, 40, 'scout report');
    const rep = g.of('antScoutReport')[0];
    expect(Math.hypot(rep.x - 41.5, rep.y - 11.5)).toBeLessThan(6);
    g.until(() => g.count('waveLaunched') === 1, 60, 'raid launched');
    const warn = g.of('waveWarning')[0], launch = g.of('waveLaunched')[0];
    expect(warn).toMatchObject({ wave: 'raid-1', major: false });
    expect(launch.count).toBe(4);
    const depot = [...g.sim.state.buildings.values()].find((b) => b.tag === 'lonely')!;
    g.until(() => depot.hp < depot.maxHp, 60, 'raid hits the lonely depot');
  });

  it('raids wait for firstAt and grow', () => {
    const g = rig({ width: 80, buildings: [{ ...hq, building: 'hq' }, { building: 'nest', tx: 68, ty: 28 }, { building: 'gunnest', tx: 14, ty: 28 }, { building: 'gunnest', tx: 14, ty: 31 }, { building: 'zapper', tx: 14, ty: 25 }], ants: { raids: { firstAt: 30, interval: 30, size: 3, growth: 3, maxSize: 8, mix: ['antSoldier', 'antSpitter'] } } });
    g.run(17);
    expect(g.count('waveWarning')).toBe(0);
    g.run(115);
    const n = g.of('waveLaunched').map((e) => e.count);
    expect(n.length).toBeGreaterThanOrEqual(3);
    expect(n[1]).toBeGreaterThan(n[0]);
    expect(Math.max(...n)).toBeLessThanOrEqual(8);
  });

  it('guards respond together but do not follow forever', () => {
    const g = rig({ width: 96, units: [{ unit: 'antSoldier', x: 60, y: 30, count: 5, guard: { radius: 6 } }, { unit: 'scout', x: 45, y: 30 }] });
    const [s] = g.units('scout');
    g.sim.issue({ type: 'attack', units: [s.id], target: g.units('antSoldier')[0].id });
    g.until(() => g.units('antSoldier').filter((u) => u.target === s.id).length >= 3, 12, 'group response');
    g.sim.issue({ type: 'move', units: [s.id], x: 8, y: 30 });
    g.run(20);
    expect(g.sim.state.units.has(s.id)).toBe(true);
    for (const u of g.units('antSoldier')) expect(Math.hypot(u.x - 60, u.y - 30)).toBeLessThan(9);
  });

  it('patrols loop until they spot somebody', () => {
    const g = rig({ units: [{ unit: 'antSoldier', x: 40, y: 20, patrol: [{ x: 50, y: 20 }, { x: 50, y: 40 }] }, { unit: 'worker', x: 10, y: 50 }] });
    const [a] = g.units('antSoldier'), [w] = g.units('worker');
    let south = 0, was = false;
    g.run(60, () => {
      const now = a.y > 37;
      if (now && !was) south++;
      was = now;
    });
    expect(south).toBeGreaterThanOrEqual(2);
    g.sim.issue({ type: 'move', units: [w.id], x: 47, y: 30 });
    g.until(() => !g.sim.state.units.has(w.id), 60, 'worker caught');
  });
});
