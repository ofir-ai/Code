import { describe, expect, it } from 'vitest';
import { overlaps, rig, wall } from './fixtures';
import { FOG_EXPLORED, FOG_HIDDEN, FOG_VISIBLE } from '../../src/shared/types';

const ids = (us: { id: number }[]) => us.map((u) => u.id);

describe('combat', () => {
  it('troopers beat an equal number of biters, and both sides get hurt', () => {
    const g = rig({ units: [{ unit: 'trooper', x: 20, y: 20, count: 5 }, { unit: 'antSoldier', x: 30, y: 20, count: 5 }] });
    g.sim.issue({ type: 'attackMove', units: ids(g.units('trooper')), x: 30, y: 20 });
    g.until(() => g.units(undefined, 'ants').length === 0, 30, 'ants dead');
    expect(g.units('trooper').length).toBeGreaterThanOrEqual(3);
    expect(g.sim.state.stats.antsKilled).toBe(5);
    expect(g.count('shot')).toBeGreaterThan(20);
    expect(g.of('unitDied').filter((e) => e.faction === 'ants')).toHaveLength(5);
  });

  it('idle soldiers defend themselves and return to their post', () => {
    const g = rig({ units: [{ unit: 'trooper', x: 20, y: 20, count: 4 }, { unit: 'antSoldier', x: 28.6, y: 20, guard: { radius: 30 } }] });
    const start = g.units('trooper').map((u) => ({ x: u.x, y: u.y }));
    g.until(() => g.units(undefined, 'ants').length === 0, 30, 'intruder dead');
    g.run(6);
    g.units('trooper').forEach((u, i) => {
      expect(Math.hypot(u.x - start[i].x, u.y - start[i].y)).toBeLessThan(2);
      expect(u.activity).toBe('idle');
    });
  });

  it('a plain move ignores enemies, hold never chases', () => {
    const g = rig({ units: [{ unit: 'trooper', x: 20, y: 20 }, { unit: 'trooper', x: 20, y: 40 }, { unit: 'antWorker', x: 29, y: 40, guard: { radius: 1 } }] });
    const [a, b] = g.units('trooper');
    g.sim.issue({ type: 'hold', units: [b.id] });
    g.sim.issue({ type: 'move', units: [a.id], x: 40, y: 20 });
    g.run(9);
    expect(a.x).toBeGreaterThan(39);
    expect(Math.hypot(b.x - 20, b.y - 40)).toBeLessThan(0.1);
  });

  it('lobbers respect their minimum range and splash groups', () => {
    const g = rig({ units: [{ unit: 'lobber', x: 20, y: 20, count: 2 }, { unit: 'antSoldier', x: 28, y: 20, count: 6, guard: { radius: 1 } }] });
    g.sim.issue({ type: 'attack', units: ids(g.units('lobber')), target: g.units('antSoldier')[0].id });
    g.until(() => g.count('impact') >= 2, 15);
    expect(g.units('antSoldier').filter((u) => u.hp < u.maxHp).length).toBeGreaterThan(1);
    for (const e of g.of('shot').filter((s) => s.shot === 'lob')) {
      expect(Math.hypot(e.from.x - e.to.x, e.from.y - e.to.y)).toBeGreaterThan(2.4);
      expect(e.travel).toBeGreaterThan(0);
    }
  });

  it('a tank turns its turret, cracks a nest entrance and shrugs off biters', () => {
    const g = rig({ units: [{ unit: 'tank', x: 20, y: 20, facing: Math.PI }], buildings: [{ building: 'burrow', tx: 30, ty: 19, tag: 'hole' }] });
    const [tank] = g.units('tank');
    const hole = [...g.sim.state.buildings.values()][0];
    g.sim.issue({ type: 'attack', units: [tank.id], target: hole.id });
    g.until(() => !g.sim.state.buildings.has(hole.id), 60, 'burrow destroyed');
    expect(g.of('buildingDestroyed')[0]).toMatchObject({ tag: 'hole', building: 'burrow' });
    expect(Math.abs(tank.aim)).toBeLessThan(0.6);
  });

  it('cover reduces ranged damage', () => {
    const loss = (cover: boolean) => {
      const g = rig({ map: cover ? { props: [{ kind: 'crayon', x: 20, y: 21 }] } : {}, units: [{ unit: 'medic', x: 20, y: 22.5 }, { unit: 'antSpitter', x: 24.6, y: 22.5 }] });
      const [m] = g.units('medic');
      expect(m.inCover).toBe(false);
      g.run(5);
      expect(m.inCover).toBe(cover);
      return m.maxHp - m.hp;
    };
    const open = loss(false), covered = loss(true);
    expect(open).toBeGreaterThan(10);
    expect(covered).toBeCloseTo(open * 0.6, 0);
  });

  it('medics patch up wounded friends', () => {
    const g = rig({ units: [{ unit: 'medic', x: 20, y: 20 }, { unit: 'trooper', x: 26, y: 20, hpFraction: 0.4 }] });
    const [t] = g.units('trooper'), [m] = g.units('medic');
    g.until(() => m.activity === 'healing' && m.target === t.id, 8, 'medic reaches the patient');
    g.until(() => t.hp === t.maxHp, 12, 'healed');
  });

  it('workers under attack bite back but keep gathering', () => {
    const g = rig({ buildings: [{ building: 'hq', tx: 8, ty: 20 }], units: [{ unit: 'worker', x: 14, y: 22 }, { unit: 'antWorker', x: 21, y: 20, guard: { radius: 9 } }], nodes: [{ node: 'toyTruck', x: 20, y: 22, amount: 300 }] });
    const [w] = g.units('worker');
    g.sim.issue({ type: 'gather', units: [w.id], node: [...g.sim.state.nodes.values()][0].id });
    g.run(25);
    expect(g.of('shot').some((e) => e.source === w.id)).toBe(true);
    expect(w.orders[0]?.kind).toBe('gather');
    expect(g.count('resourceDelivered')).toBeGreaterThan(0);
  });

  it('emplacements shoot, need no orders and stop when destroyed', () => {
    const g = rig({ buildings: [{ building: 'gunnest', tx: 20, ty: 20 }, { building: 'zapper', tx: 24, ty: 20 }], units: [{ unit: 'antSoldier', x: 23, y: 34, count: 8, patrol: [{ x: 23, y: 24 }] }] });
    g.until(() => g.units(undefined, 'ants').length === 0, 40, 'ants shot');
    expect(g.sim.state.buildings.size).toBe(2);
    expect(g.of('shot').some((e) => e.shot === 'mg')).toBe(true);
    expect(g.of('shot').some((e) => e.shot === 'zap')).toBe(true);
  });

  it('player commands only target what the player can see', () => {
    const g = rig({ dark: true, units: [{ unit: 'trooper', x: 10, y: 10 }, { unit: 'antSoldier', x: 50, y: 50 }] });
    const r = g.sim.issue({ type: 'attack', units: ids(g.units('trooper')), target: g.units('antSoldier')[0].id });
    expect(r).toMatchObject({ ok: false, code: 'invalidTarget' });
  });
});

describe('barricades', () => {
  it('ants chew through a barricade that closes the only way', () => {
    const g = rig({
      map: { props: wall(30, 64, 30, 3) },
      buildings: [{ building: 'hq', tx: 10, ty: 29 }, { building: 'barricade', tx: 30, ty: 30 }, { building: 'barricade', tx: 30, ty: 31 }, { building: 'barricade', tx: 30, ty: 32 }],
      ants: { waves: [{ id: 'w', label: 'Rush', at: 1, warning: 0, from: { x: 50, y: 31 }, units: { antSoldier: 6 }, target: 'hq' }] },
    });
    g.until(() => g.of('buildingDestroyed').some((e) => e.building === 'barricade'), 60, 'barricade broken');
    const hq = [...g.sim.state.buildings.values()].find((b) => b.type === 'hq')!;
    expect(hq.hp).toBe(hq.maxHp);
    g.until(() => hq.hp < hq.maxHp, 30, 'attack on the HQ');
    expect(overlaps(g.sim)).toEqual([]);
  });

  it('ants walk around a barricade when there is another way', () => {
    const g = rig({
      map: { props: [...wall(30, 64, 30, 3).slice(0, 1), { kind: 'fence', x: 30.5, y: 34.5, w: 1, h: 3 }] },
      buildings: [{ building: 'hq', tx: 10, ty: 29 }, { building: 'barricade', tx: 30, ty: 30 }, { building: 'barricade', tx: 30, ty: 31 }, { building: 'barricade', tx: 30, ty: 32 }],
      ants: { waves: [{ id: 'w', label: 'Rush', at: 1, warning: 0, from: { x: 50, y: 31 }, units: { antSoldier: 6 }, target: 'hq' }] },
    });
    const hq = [...g.sim.state.buildings.values()].find((b) => b.type === 'hq')!;
    g.until(() => hq.hp < hq.maxHp, 60, 'attack on the HQ');
    expect(g.of('buildingDestroyed')).toHaveLength(0);
  });
});

describe('fog of war', () => {
  it('moves with units and remembers explored ground', () => {
    const g = rig({ dark: true, units: [{ unit: 'scout', x: 12, y: 32 }] });
    const at = (x: number, y: number) => g.sim.state.fog[y * 64 + x];
    expect(at(12, 32)).toBe(FOG_VISIBLE);
    expect(at(50, 32)).toBe(FOG_HIDDEN);
    const v = g.sim.state.fogVersion;
    g.sim.issue({ type: 'move', units: ids(g.units()), x: 50, y: 32 });
    g.run(12);
    expect(at(50, 32)).toBe(FOG_VISIBLE);
    expect(at(12, 32)).toBe(FOG_EXPLORED);
    expect(g.sim.state.fogVersion).toBeGreaterThan(v);
  });

  it('shrinks at night except around light posts', () => {
    const seen = (scale: number, building: 'lightpost' | 'depot') => {
      const g = rig({ dark: true, visionScale: scale, buildings: [{ building, tx: 32, ty: 32 }] });
      return g.sim.state.fog.reduce((s, v) => s + (v === FOG_VISIBLE ? 1 : 0), 0);
    };
    expect(seen(0.5, 'depot')).toBeLessThan(seen(1, 'depot') * 0.5);
    expect(seen(0.5, 'lightpost')).toBe(seen(1, 'lightpost'));
  });

  it('tall grass hides ants until someone comes close', () => {
    const patches = [{ surface: 'tallgrass' as const, shape: 'rect' as const, x: 26, y: 26, w: 10, h: 10, rough: 0 }];
    const g = rig({ map: { patches }, units: [{ unit: 'trooper', x: 20, y: 31 }, { unit: 'antWorker', x: 27.5, y: 31, guard: { radius: 1 } }] });
    const [ant] = g.units('antWorker'), [t] = g.units('trooper');
    g.run(3);
    expect(ant.concealed).toBe(true);
    expect(t.target).toBeNull();
    g.sim.issue({ type: 'move', units: [t.id], x: 24.5, y: 31 });
    g.until(() => !ant.concealed, 5, 'spotted');
    g.until(() => ant.hp < ant.maxHp || !g.sim.state.units.has(ant.id), 5, 'shot at');
  });

  it('a script reveal lights an area for a while', () => {
    const g = rig({ dark: true, units: [{ unit: 'trooper', x: 8, y: 8 }] });
    g.sim.script.reveal(50, 50, 5, 3);
    g.run(1);
    expect(g.sim.state.fog[50 * 64 + 50]).toBe(FOG_VISIBLE);
    g.run(3);
    expect(g.sim.state.fog[50 * 64 + 50]).toBe(FOG_EXPLORED);
  });
});
