import { describe, expect, it } from 'vitest';
import { rig } from './fixtures';

describe('zones', () => {
  const zone = { id: 'z', label: 'Bridge', x: 32, y: 32, radius: 5, capturable: true, captureTime: 4 };
  it('changes hands, passing through neutral', () => {
    const g = rig({ zones: [{ ...zone, owner: 'ants' }], units: [{ unit: 'trooper', x: 32, y: 32, count: 3 }] });
    const z = g.sim.state.zones.get('z')!;
    expect(z.control).toBe(-1);
    g.run(4.3);
    expect(z.owner).toBe('neutral');
    g.run(4.2);
    expect(z.owner).toBe('player');
    expect(g.of('zoneCaptured').map((e) => e.owner)).toEqual(['neutral', 'player']);
  });
  it('is contested while both sides stand in it, and ignores workers', () => {
    const g = rig({ zones: [zone], units: [{ unit: 'trooper', x: 30, y: 32, count: 2 }, { unit: 'antMajor', x: 34, y: 32 }] });
    g.run(1);
    const z = g.sim.state.zones.get('z')!;
    expect(z.contested).toBe(true);
    expect(z.control).toBe(0);
    const h = rig({ zones: [zone], units: [{ unit: 'worker', x: 32, y: 32, count: 3 }] });
    h.run(6);
    expect(h.sim.state.zones.get('z')!.owner).toBe('neutral');
  });
});

describe('convoys', () => {
  const convoy = { path: [{ x: 24, y: 20 }, { x: 40, y: 24 }, { x: 52, y: 24 }] };
  it('rolls only with an escort, stops for ants and arrives', () => {
    const g = rig({ units: [{ unit: 'truck', x: 14, y: 20, convoy, tag: 'convoy', count: 2 }, { unit: 'trooper', x: 14, y: 40, count: 5 }, { unit: 'antWorker', x: 36, y: 23, guard: { radius: 1 }, count: 2 }] });
    const [truck] = g.units('truck');
    expect(truck.faction).toBe('ally');
    const x0 = truck.x;
    g.run(3);
    expect(truck.x - x0).toBeLessThan(0.5);
    expect(g.of('convoyHalted')[0]).toMatchObject({ reason: 'noEscort' });
    const men = g.units('trooper').map((u) => u.id);
    g.sim.issue({ type: 'follow', units: men, target: truck.id });
    g.until(() => g.count('convoyResumed') > 0, 20, 'escort arrives');
    g.until(() => g.count('convoyArrived') === 2, 120, 'both trucks arrive');
    expect(g.of('convoyArrived')[0].tag).toBe('convoy');
    expect(g.units('truck').every((u) => u.activity === 'idle')).toBe(true);
    g.run(10);
    expect(g.count('convoyArrived')).toBe(2);
    expect(g.count('convoyHalted')).toBeLessThan(12);
    expect(g.sim.issue({ type: 'move', units: [truck.id], x: 10, y: 10 }).ok).toBe(false);
  });
  it('armed allies with radius 0 never wait and shoot on the move', () => {
    const g = rig({ units: [{ unit: 'tank', x: 10, y: 30, faction: 'ally', convoy: { path: [{ x: 50, y: 30 }], escortRadius: 0, haltRadius: 0 } }, { unit: 'antSoldier', x: 30, y: 34 }] });
    g.until(() => g.count('convoyArrived') === 1, 60, 'relief tank arrives');
    expect(g.count('convoyHalted')).toBe(0);
    expect(g.of('shot').some((e) => e.shot === 'cannon')).toBe(true);
  });
});

describe('a column', () => {
  const column = { path: [{ x: 58, y: 30 }], escortRadius: 9, haltRadius: 9.5, column: true };
  const trucks = (x = 20) => [0, 3.5].map((lead) => ({ unit: 'truck' as const, x: x - lead, y: 30, convoy: column, tag: 'convoy' }));

  it('stays behind its escort and follows the first vehicle', () => {
    const g = rig({ units: [...trucks(), { unit: 'trooper', x: 27, y: 33 }] });
    const [first, second] = g.units('truck');
    g.run(12);
    // The soldier stands still: the first truck pulls up beside him and no further.
    expect(first.x).toBeGreaterThan(23);
    expect(first.x).toBeLessThan(28.5);
    expect(second.x).toBeGreaterThan(19);
    expect(first.x - second.x).toBeLessThan(6);
    // He walks on, a stretch at a time.
    for (const x of [33, 39, 45, 51, 57, 61]) {
      g.sim.issue({ type: 'move', units: g.units('trooper').map((u) => u.id), x, y: 33 });
      g.run(4);
    }
    g.until(() => g.count('convoyArrived') === 2, 60, 'both trucks arrive');
  });
  it('does not follow Sweepers or Medics, who are no protection', () => {
    const g = rig({ units: [...trucks(), { unit: 'medic', x: 27, y: 30 }, { unit: 'sweeper', x: 27, y: 32 }] });
    const x = g.units('truck')[0].x;
    g.run(6);
    expect(g.units('truck')[0].x - x).toBeLessThan(0.6);
  });
  it('stops for a mine that was found, and rolls over one that was not', () => {
    const mine = { x: 34, y: 30 };
    const run = (scout: boolean) => {
      const g = rig({ tan: { plastic: 0, power: 0 }, mines: [mine], units: [...trucks(), { unit: 'trooper', x: 44, y: 34 }, { unit: 'trooper', x: 26, y: 34 }, { unit: 'trooper', x: 30, y: 34 }, { unit: 'trooper', x: 35, y: 34 }, ...(scout ? [{ unit: 'dash' as const, x: 34, y: 36 }] : [])] });
      g.run(20);
      return g;
    };
    const blind = run(false);
    expect(blind.count('mineBlown')).toBe(1);
    const seen = run(true);
    expect(seen.count('mineFound')).toBe(1);
    expect(seen.count('mineBlown')).toBe(0);
    expect(seen.of('convoyHalted').some((e) => e.reason === 'mines')).toBe(true);
    expect(Math.max(...seen.units('truck').map((u) => u.x))).toBeLessThan(mine.x);
  });
  it('waits outside the reach of a Tan gun position', () => {
    const lone = { ...trucks()[0], convoy: { ...column, escortRadius: 0 } };
    const g = rig({ tan: { plastic: 0, power: 0 }, units: [lone], buildings: [{ building: 'gunnest', tx: 44, ty: 29, faction: 'tan' }] });
    g.run(15);
    const [first] = g.units('truck');
    expect(first.hp).toBe(first.maxHp);
    expect(first.x).toBeGreaterThan(30);
    expect(first.x).toBeLessThan(36);
    expect(g.of('convoyHalted').some((e) => e.reason === 'enemies')).toBe(true);
  });
});

describe('stranded soldiers', () => {
  it('join when a player unit comes close and keep their tag', () => {
    const g = rig({ unitCap: 1, units: [{ unit: 'scout', x: 10, y: 10 }, { unit: 'worker', x: 30, y: 10, stranded: true, tag: 'lost', count: 2 }, { unit: 'antSoldier', x: 33, y: 10, guard: { radius: 1 } }] });
    const lost = g.units('worker');
    g.run(5);
    expect(lost.map((u) => u.faction)).toEqual(['neutral', 'neutral']);
    expect(lost.map((u) => u.activity)).toEqual(['stranded', 'stranded']);
    expect(lost[0].hp).toBe(lost[0].maxHp);
    expect(g.sim.issue({ type: 'move', units: [lost[0].id], x: 5, y: 5 }).ok).toBe(false);
    g.sim.issue({ type: 'move', units: g.units('scout').map((u) => u.id), x: 28, y: 10 });
    g.until(() => g.count('unitRescued') === 2, 10, 'rescue');
    expect(g.of('unitRescued')[0].tag).toBe('lost');
    expect(lost.every((u) => u.faction === 'player' && u.tag === 'lost')).toBe(true);
    expect(g.sim.issue({ type: 'move', units: [lost[0].id], x: 5, y: 5 }).ok).toBe(true);
  });
  it('convertTag hands units over', () => {
    const g = rig({ units: [{ unit: 'trooper', x: 20, y: 20, faction: 'ally', tag: 'relief', count: 3 }] });
    g.sim.script.convertTag('relief', 'player');
    expect(g.units('trooper', 'player')).toHaveLength(3);
  });
});

describe('water', () => {
  const hills = [{ x: 48, y: 32, r: 18, height: 3, plateau: 0.6 }];
  it('rises, slows and hurts, blocks building and spoils nodes', () => {
    const g = rig({ map: { hills }, buildings: [{ building: 'hq', tx: 8, ty: 30 }], units: [{ unit: 'trooper', x: 20, y: 32 }, { unit: 'trooper', x: 48, y: 32 }, { unit: 'worker', x: 46, y: 30 }], nodes: [{ node: 'toyTruck', x: 20, y: 44, amount: 100 }] });
    const [low, high] = g.units('trooper');
    const base = [...g.sim.state.buildings.values()][0];
    g.sim.script.setWater(1, 5);
    g.run(2.5);
    const mid = g.sim.state.waterLevel;
    expect(mid).toBeGreaterThan(-1);
    expect(mid).toBeLessThan(1);
    g.run(2.6);
    expect(g.sim.state.waterLevel).toBeCloseTo(1, 5);
    const hp = low.hp, bhp = base.hp;
    g.run(5);
    expect(hp - low.hp).toBeCloseTo(20, 0);
    expect(bhp - base.hp).toBeCloseTo(base.maxHp * 0.125, -1);
    expect(high.hp).toBe(high.maxHp);
    expect(g.sim.checkPlacement('depot', 20, 20).code).toBe('flooded');
    expect(g.sim.issue({ type: 'gather', units: g.units('worker').map((u) => u.id), node: [...g.sim.state.nodes.values()][0].id })).toMatchObject({ ok: false, code: 'flooded' });
    expect(g.sim.issue({ type: 'train', building: base.id, unit: 'worker' })).toMatchObject({ ok: false, code: 'flooded' });
    const x = low.x;
    g.sim.issue({ type: 'move', units: [low.id], x: 40, y: 32 });
    g.run(2);
    expect(low.x - x).toBeLessThan(2.7 * 2 * 0.65);
    g.sim.script.setWater(-Infinity, 2);
    g.run(3);
    expect(g.sim.state.waterLevel).toBe(-Infinity);
  });
  it('paths keep to dry ground when they can', () => {
    const ridge = [{ x: 12, y: 32, r: 8, height: 3, plateau: 0.7 }, { x: 24, y: 24, r: 9, height: 3, plateau: 0.7 }, { x: 38, y: 24, r: 9, height: 3, plateau: 0.7 }, { x: 50, y: 32, r: 8, height: 3, plateau: 0.7 }];
    const g = rig({ map: { hills: ridge }, units: [{ unit: 'trooper', x: 12, y: 32 }] });
    const [u] = g.units();
    g.sim.script.setWater(1, 1);
    g.run(1.5);
    g.sim.issue({ type: 'move', units: [u.id], x: 50, y: 32 });
    g.until(() => u.orders.length === 0, 40, 'arrival');
    expect(u.hp).toBeGreaterThan(u.maxHp - 12);
  });
});
