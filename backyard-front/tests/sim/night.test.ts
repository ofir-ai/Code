import { describe, expect, it } from 'vitest';
import { UNIT_DEFS } from '../../src/shared/catalog';
import type { HazardDef } from '../../src/shared/mission';
import type { MapDef } from '../../src/shared/terrain';
import { FOG_HIDDEN } from '../../src/shared/types';
import { hashState } from '../../src/sim';
import { rig } from './fixtures';

const night = { lighting: 'night' as const };

describe('sleeping ants', () => {
  it('let a careful squad stand beside them, and are not shot at unasked', () => {
    const g = rig({ rules: night, units: [{ unit: 'trooper', x: 20, y: 20, count: 3 }, { unit: 'antSoldier', x: 25, y: 20, count: 3, asleep: true, tag: 'den' }] });
    g.run(20);
    expect(g.count('shot')).toBe(0);
    expect(g.units('antSoldier').every((u) => u.asleep)).toBe(true);
  });
  it('wake up when somebody walks into them, one after the other', () => {
    const g = rig({ rules: night, units: [{ unit: 'trooper', x: 14, y: 20 }, { unit: 'antSoldier', x: 25, y: 20, count: 4, asleep: true, tag: 'den' }] });
    g.sim.issue({ type: 'move', units: [g.units('trooper')[0].id], x: 34, y: 20 });
    g.until(() => g.count('antWoke') === 4, 20, 'the pile stirs');
    const at = g.of('antWoke');
    expect(at[0].tag).toBe('den');
    expect(g.units('antSoldier').some((u) => u.asleep)).toBe(false);
  });
  it('hear a rifle, a cannon farther off, and no water at all', () => {
    const wokenBy = (unit: 'trooper' | 'sprayer' | 'tank', sleeper: number) => {
      const g = rig({ rules: night, units: [{ unit, x: 20, y: 20 }, { unit: 'antWorker', x: 22.6, y: 20, guard: { radius: 1 }, hpFraction: 1 }, { unit: 'antSoldier', x: 20, y: 20 + sleeper, asleep: true }] });
      g.run(5);
      expect(g.count('shot')).toBeGreaterThan(0);
      return g.count('antWoke');
    };
    expect(wokenBy('trooper', 5.5)).toBe(1);
    expect(wokenBy('trooper', 9)).toBe(0);
    expect(wokenBy('tank', 9)).toBe(1);
    expect(wokenBy('sprayer', 5.5)).toBe(0);
  });
  it('take double damage from the first hit on order, then fight back', () => {
    const g = rig({ rules: night, units: [{ unit: 'trooper', x: 20, y: 20 }, { unit: 'antMajor', x: 25, y: 20, asleep: true }] });
    const [prey] = g.units('antMajor'), [man] = g.units('trooper');
    expect(g.sim.issue({ type: 'attack', units: [man.id], target: prey.id }).ok).toBe(true);
    g.until(() => prey.hp < prey.maxHp, 5, 'first hit');
    expect(prey.maxHp - prey.hp).toBeCloseTo(Math.max(1, UNIT_DEFS.trooper.weapon!.damage * 2 - UNIT_DEFS.antMajor.armor), 5);
    g.run(1);
    expect(prey.asleep).toBe(false);
    g.until(() => man.hp < man.maxHp, 15, 'it strikes back');
  });
  it('come as one pack when the script wakes them to hunt', () => {
    const g = rig({ rules: night, units: [{ unit: 'trooper', x: 8, y: 20, count: 2 }, { unit: 'antSoldier', x: 50, y: 40, count: 5, asleep: true, tag: 'floor' }, { unit: 'antSoldier', x: 50, y: 10, count: 2, asleep: true, tag: 'other' }] });
    g.run(1);
    g.sim.script.wakeTag('floor', true);
    g.until(() => g.units('antSoldier').some((u) => Math.hypot(u.x - 8, u.y - 20) < 5), 40, 'the hunters arrive');
    expect(g.of('antWoke').every((e) => e.tag === 'floor')).toBe(true);
  });
});

describe('Hollow Ants', () => {
  const pair = (unit: 'trooper' | 'sprayer', more: Parameters<typeof rig>[0] = {}) =>
    rig({ rules: night, units: [{ unit, x: 20, y: 20, count: 5 }, { unit: 'antHollow', x: 25, y: 20 }], ...more });
  it('get up twice in the dark, and then stay down', () => {
    const g = pair('trooper');
    const [h] = g.units('antHollow');
    g.until(() => h.fallen > 0, 20, 'it falls');
    expect(g.count('unitDied')).toBe(0);
    const shots = g.count('shot');
    g.run(4);
    expect(g.count('shot')).toBe(shots); // nobody wastes ammunition on it
    expect(h.fallen).toBeGreaterThan(0);
    g.until(() => g.count('antRose') === 1, 8, 'it gets up');
    g.until(() => g.of('unitDied').some((e) => e.unit === 'antHollow'), 60, 'it dies for good');
    expect(g.count('antFell')).toBe(2);
    expect(g.sim.state.stats.antsKilled).toBe(1);
  });
  it('stay down in the light of a Light Post, a lantern or a flare, and by day', () => {
    const falls = (more: Parameters<typeof rig>[0]) => {
      const g = pair('trooper', more);
      g.until(() => g.of('unitDied').some((e) => e.unit === 'antHollow'), 30, 'it dies');
      return g.count('antFell');
    };
    expect(falls({ buildings: [{ building: 'lightpost', tx: 24, ty: 23 }] })).toBe(0);
    expect(falls({ map: { props: [{ kind: 'lantern', x: 26, y: 25 }] } })).toBe(0);
    expect(falls({ rules: { lighting: 'noon' } })).toBe(0);
    const g = pair('trooper', { buildings: [{ building: 'hq', tx: 6, ty: 6, upgrades: ['annex', 'mast'] }], units: [{ unit: 'trooper', x: 20, y: 20, count: 5 }, { unit: 'antHollow', x: 45, y: 40, guard: { radius: 1 } }] });
    expect(g.sim.issue({ type: 'support', support: 'flare', x: 25, y: 20 }).ok).toBe(true);
    g.until(() => g.count('supportArrived') === 1, 10, 'the flare');
    g.sim.script.spawnUnits([{ unit: 'antHollow', x: 25, y: 20 }]);
    g.until(() => g.of('unitDied').some((e) => e.unit === 'antHollow'), 20, 'it dies in the flare light');
    expect(g.count('antFell')).toBe(0);
  });
  it('do not survive being washed down', () => {
    const g = pair('sprayer', { units: [{ unit: 'sprayer', x: 22, y: 20, count: 3 }, { unit: 'antHollow', x: 25, y: 20 }] });
    g.until(() => g.of('unitDied').some((e) => e.unit === 'antHollow'), 20, 'washed away');
    expect(g.count('antFell')).toBe(0);
  });
  it('are finished on the ground by water or by light', () => {
    const g = pair('trooper', { units: [{ unit: 'trooper', x: 20, y: 20, count: 5 }, { unit: 'sprayer', x: 10, y: 40 }, { unit: 'antHollow', x: 25, y: 20 }] });
    const [h] = g.units('antHollow');
    g.until(() => h.fallen > 0, 20, 'it falls');
    expect(g.sim.issue({ type: 'attack', units: g.units('trooper').map((u) => u.id), target: h.id })).toMatchObject({ ok: false });
    expect(g.sim.issue({ type: 'attack', units: g.units('sprayer').map((u) => u.id), target: h.id }).ok).toBe(true);
    const lit = pair('trooper');
    const [k] = lit.units('antHollow');
    lit.until(() => k.fallen > 0, 20, 'it falls');
    lit.sim.script.setAmbient('dawn', 4);
    lit.run(0.6);
    expect(lit.of('unitDied').some((e) => e.id === k.id)).toBe(true);
  });
});

describe('Spore Caps', () => {
  it('shrug off everything while closed, open under a lamp, and grow Hollow Ants', () => {
    const cap = [{ building: 'sporecap' as const, tx: 30, ty: 19, tag: 'cap' }];
    const g = rig({ rules: night, buildings: cap, units: [{ unit: 'tank', x: 24, y: 20, count: 2 }], ants: { sprouts: { every: 10, max: 2 } } });
    const b = [...g.sim.state.buildings.values()].find((x) => x.type === 'sporecap')!;
    g.run(1);
    expect(b.shut).toBe(true);
    g.sim.issue({ type: 'attack', units: g.units('tank').map((u) => u.id), target: b.id });
    g.run(12);
    expect(b.hp).toBe(b.maxHp);
    expect(g.count('capShut')).toBeGreaterThan(0);
    expect(g.of('unitSpawned').some((e) => e.unit === 'antHollow')).toBe(true);
    g.sim.script.spawnBuildings([{ building: 'lightpost', tx: 30, ty: 23 }]);
    g.run(1);
    expect(b.shut).toBe(false);
    g.until(() => g.of('buildingDestroyed').some((e) => e.building === 'sporecap'), 90, 'the cap comes down');
  });
});

describe('the robot vacuum', () => {
  const vacuum: HazardDef = { id: 'v', kind: 'vacuum', label: 'The vacuum', path: [{ x: 12, y: 30 }, { x: 50, y: 30 }], again: [{ x: 50, y: 30 }, { x: 50, y: 55 }], speed: 4, warning: 3, width: 8, length: 8 };

  it('sleeps in its dock, takes everything on its way and can be started once more', () => {
    const g = rig({ hazards: [vacuum], units: [{ unit: 'trooper', x: 30, y: 31, count: 2 }, { unit: 'trooper', x: 30, y: 42 }, { unit: 'antSoldier', x: 50, y: 46, count: 2, asleep: true }] });
    const [v] = g.sim.state.hazards;
    expect(v.kind).toBe('vacuum');
    g.run(5);
    expect([v.phase, v.x, v.y]).toEqual(['idle', 12, 30]);
    g.sim.script.startHazard('v');
    g.until(() => v.phase === 'done', 20, 'the first round');
    expect(g.units('trooper')).toHaveLength(1);
    expect(g.units('antSoldier')).toHaveLength(2);
    g.sim.script.startHazard('v');
    g.until(() => v.phase === 'running', 5, 'the second start');
    expect(Math.hypot(v.x - 50, v.y - 30)).toBeLessThan(1);
    g.until(() => v.phase === 'done', 20, 'the second round');
    expect(g.units('antSoldier')).toHaveLength(0);
    expect(v.y).toBeCloseTo(55, 0);
    // There is no third round.
    g.sim.script.startHazard('v');
    g.run(5);
    expect(v.phase).toBe('done');
  });
  it('is round and solid while it sleeps', () => {
    const g = rig({ hazards: [vacuum], units: [{ unit: 'trooper', x: 4, y: 30 }] });
    g.sim.issue({ type: 'move', units: g.units('trooper').map((u) => u.id), x: 22, y: 30 });
    let closest = 99;
    g.run(10, () => (closest = Math.min(closest, Math.hypot(g.units('trooper')[0].x - 12, g.units('trooper')[0].y - 30))));
    expect(closest).toBeGreaterThan(3.4);
    expect(g.units('trooper')[0].x).toBeGreaterThan(18);
  });
});

describe('the mower', () => {
  const lane = (more: Partial<HazardDef> = {}): HazardDef => ({ id: 'lane', label: 'Mower', path: [{ x: -10, y: 30 }, { x: 74, y: 30 }], speed: 6, at: 10, warning: 5, ...more });
  it('announces itself, then flattens everything in its lane and nothing beside it', () => {
    const { sim, events, run } = rig({
      hazards: [lane()],
      map: { patches: [{ surface: 'tallgrass', shape: 'rect', x: 0, y: 24, w: 64, h: 12, rough: 0 }] },
      units: [{ unit: 'trooper', x: 30, y: 30, count: 2 }, { unit: 'trooper', x: 30, y: 44 }, { unit: 'antSoldier', x: 45, y: 30, count: 3, asleep: true }, { unit: 'helicopter', x: 40, y: 30 }],
      buildings: [{ building: 'depot', tx: 20, ty: 28 }, { building: 'depot', tx: 20, ty: 40 }, { building: 'mound', tx: 50, ty: 29 }],
      nodes: [{ node: 'toyTruck', x: 36, y: 30, amount: 100 }],
    });
    const k = 30 * 64 + 40;
    expect(sim.terrain.conceal[k]).toBe(1);
    run(6);
    expect(sim.state.hazards[0].phase).toBe('warning');
    expect(sim.state.hazards[0].eta).toBeCloseTo(4, 1);
    expect(events.filter((e) => e.type === 'hazardWarning')).toHaveLength(1);
    run(22);
    expect(sim.state.hazards[0].phase).toBe('done');
    expect(events.some((e) => e.type === 'hazardDone')).toBe(true);
    const left = [...sim.state.units.values()].map((u) => u.type).sort();
    expect(left).toEqual(['helicopter', 'trooper']);
    expect([...sim.state.buildings.values()].map((b) => b.ty)).toEqual([40]);
    expect(sim.state.nodes.size).toBe(0);
    expect(events.filter((e) => e.type === 'crushed' && e.faction === 'ants' && e.unit)).toHaveLength(3);
    expect(sim.terrain.conceal[k]).toBe(0);
    expect(sim.state.mown[k]).toBe(1);
  });
  it('escorted: waits for soldiers, spares them, runs over ants and jams when swarmed', () => {
    const push = lane({ at: undefined, path: [{ x: 12, y: 30 }, { x: 52, y: 30 }], speed: 2, width: 6, length: 6, escort: { radius: 9, jam: 4 }, warning: 1 });
    const { sim, events, run } = rig({ hazards: [push], units: [{ unit: 'trooper', x: 40, y: 50, count: 6 }, { unit: 'antWorker', x: 30, y: 30, guard: { radius: 1 }, asleep: true }] });
    const [h] = sim.state.hazards;
    run(3);
    expect(h.phase).toBe('idle');
    sim.script.startHazard('lane');
    run(4);
    expect(h.phase).toBe('halted');
    expect(events.find((e) => e.type === 'hazardHalted')).toMatchObject({ reason: 'noEscort' });
    const men = [...sim.state.units.values()].filter((u) => u.type === 'trooper').map((u) => u.id);
    sim.issue({ type: 'move', units: men, x: 20, y: 30 });
    run(16);
    expect(h.progress).toBeGreaterThan(0.1);
    expect(men.every((id) => sim.state.units.has(id))).toBe(true);
    for (const id of men) {
      const u = sim.state.units.get(id)!;
      const inside = Math.abs(u.x - h.x) < h.length / 2 - 0.4 && Math.abs(u.y - h.y) < h.width / 2 - 0.4;
      expect(inside, `${u.x},${u.y} under the machine at ${h.x},${h.y}`).toBe(false);
    }
    sim.issue({ type: 'move', units: men, x: 52, y: 36 });
    run(14);
    sim.script.spawnUnits([{ unit: 'antMajor', x: h.x, y: h.y + 4.2, count: 5 }]);
    for (const u of sim.world.unitList) if (u.type === 'antMajor') u.def = { ...u.def, speed: 0 };
    const before = h.progress;
    run(1);
    expect(h.phase === 'halted' || h.progress === before).toBe(true);
  });
});

describe('solid earth', () => {
  /** Two tunnels, 6 tiles apart, joined at the far end. */
  const map: Partial<MapDef> = {
    base: 'earth',
    patches: [
      { surface: 'dirt', shape: 'rect', x: 4, y: 10, w: 50, h: 6, rough: 0 },
      { surface: 'dirt', shape: 'rect', x: 4, y: 22, w: 50, h: 6, rough: 0 },
      { surface: 'dirt', shape: 'rect', x: 48, y: 10, w: 6, h: 18, rough: 0 },
    ],
  };
  it('blocks the way, the view and the shots', () => {
    const g = rig({ map, dark: true, units: [{ unit: 'trooper', x: 10, y: 14, count: 3 }, { unit: 'antMajor', x: 10, y: 24, guard: { radius: 2 } }] });
    g.run(6);
    expect(g.count('shot')).toBe(0);
    const fog = (x: number, y: number) => g.sim.state.fog[y * 64 + x];
    expect(fog(12, 13)).not.toBe(FOG_HIDDEN);
    expect(fog(10, 24)).toBe(FOG_HIDDEN);
    g.sim.issue({ type: 'attackMove', units: g.units('trooper').map((u) => u.id), x: 14, y: 25 });
    g.until(() => g.count('shot') > 0, 60, 'they get there the long way round');
    expect(g.units('trooper').every((u) => u.y > 20 && u.y < 28)).toBe(true);
  });
});

describe('light and sight', () => {
  it('can change on the way, for the player and for determinism', () => {
    const play = () => {
      const g = rig({ rules: { ...night, visionScale: 1 }, dark: true, units: [{ unit: 'scout', x: 32, y: 32 }, { unit: 'antHollow', x: 38, y: 32 }] });
      const seen = () => g.sim.state.fog.reduce((s, v) => s + (v === 2 ? 1 : 0), 0);
      g.run(0.5);
      const wide = seen();
      g.sim.script.setAmbient('mist', 3, 0.5);
      g.run(0.5);
      expect(seen()).toBeLessThan(wide * 0.45);
      expect(g.sim.state.ambient.lighting).toBe('mist');
      g.run(30);
      return hashState(g.sim);
    };
    expect(play()).toBe(play());
  });
});
