import { describe, expect, it } from 'vitest';
import { HEROES, MINE, UNIT_DEFS } from '../../src/shared/catalog';
import type { RivalDef } from '../../src/shared/mission';
import type { PlayerUnitType, SideId } from '../../src/shared/types';
import { hashState } from '../../src/sim/hash';
import { FULL_ROSTER, mission, rig, type FixtureOptions } from './fixtures';
import { GameSimulation } from '../../src/sim/simulation';

const TAN: RivalDef = { plastic: 1000, power: 500 };
const EVERYONE: PlayerUnitType[] = [...FULL_ROSTER, 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', ...HEROES];
const both = (o: FixtureOptions = {}) => rig({ tan: TAN, ...o, rules: { units: EVERYONE, ...o.rules } });

describe('two toy armies', () => {
  it('fight each other and nobody else in their own colour', () => {
    const r = both({ units: [{ unit: 'trooper', x: 20, y: 20, count: 4 }, { unit: 'trooper', faction: 'tan', x: 25, y: 20, count: 2 }] });
    r.run(25);
    expect(r.units('trooper', 'tan')).toHaveLength(0);
    expect(r.units('trooper', 'player').length).toBeGreaterThan(1);
    expect(r.of('unitDied').every((e) => e.faction !== 'player' || e.unit === 'trooper')).toBe(true);
  });

  it('keep their money, their buildings and their orders apart', () => {
    const r = both({ buildings: [{ building: 'hq', tx: 10, ty: 10 }, { building: 'hq', faction: 'tan', tx: 45, ty: 45 }] });
    const hq = (f: string) => [...r.sim.state.buildings.values()].find((b) => b.faction === f)!;
    expect(r.sim.issue({ type: 'train', building: hq('tan').id, unit: 'worker' }).ok).toBe(false);
    expect(r.sim.issue({ type: 'train', building: hq('tan').id, unit: 'worker' }, 'tan').ok).toBe(true);
    expect(r.sim.state.economy.plastic).toBe(1000);
    expect(r.sim.state.rivals[0].economy.plastic).toBe(1000 - UNIT_DEFS.worker.cost.plastic);
    r.run(UNIT_DEFS.worker.buildTime + 1);
    expect(r.units('worker', 'tan')).toHaveLength(1);
    expect(r.units('worker', 'player')).toHaveLength(0);
    const theirs = r.units('worker', 'tan')[0];
    expect(r.sim.issue({ type: 'move', units: [theirs.id], x: 5, y: 5 }).ok).toBe(false);
  });

  it('is won by whoever brings more, and ground can be taken by either', () => {
    const r = both({
      zones: [{ id: 'hill', label: 'Hill', x: 30, y: 30, radius: 5, capturable: true, captureTime: 5 }],
      units: [{ unit: 'trooper', faction: 'tan', x: 30, y: 30, count: 3 }],
    });
    r.until(() => r.sim.state.zones.get('hill')!.owner === 'tan', 20, 'Tan taking the hill');
  });

  it('plays the same battle for both seats of a network game', () => {
    const units = (a: SideId, b: SideId) => [
      { unit: 'trooper' as const, faction: a, x: 20, y: 20, count: 5 }, { unit: 'worker' as const, faction: a, x: 14, y: 20, count: 2 },
      { unit: 'gunner' as const, faction: b, x: 32, y: 22, count: 4 }, { unit: 'worker' as const, faction: b, x: 40, y: 20, count: 2 },
    ];
    const buildings = (a: SideId, b: SideId) => [{ building: 'hq' as const, faction: a, tx: 8, ty: 18 }, { building: 'hq' as const, faction: b, tx: 44, ty: 18 }];
    const zones = [{ id: 'mid', label: 'Middle', x: 28, y: 21, radius: 5, capturable: true, captureTime: 6 }];
    const make = (a: SideId, b: SideId) =>
      new GameSimulation(mission({ tan: TAN, rules: { units: EVERYONE }, units: units(a, b), buildings: buildings(a, b), zones, nodes: [{ node: 'toyRobot', x: 12, y: 28, amount: 400 }] }), { seed: 9, difficulty: 'normal' });
    const one = make('player', 'tan'), two = make('tan', 'player');
    expect(hashState(one)).toBe(hashState(two, 'tan'));
    const other = (s: SideId): SideId => (s === 'player' ? 'tan' : 'player');
    const node = [...one.state.nodes.keys()][0];
    for (let t = 0; t < 900; t++) {
      if (t === 10 || t === 300) {
        for (const s of ['player', 'tan'] as const) {
          const own = (type: string) => [...one.state.units.values()].filter((u) => u.faction === s && (type === 'worker') === (u.type === 'worker')).map((u) => u.id);
          const hq = [...one.state.buildings.values()].find((b) => b.faction === s)!;
          for (const c of [{ type: 'attackMove' as const, units: own('army'), x: 28, y: 21 }, { type: 'gather' as const, units: own('worker'), node }, { type: 'train' as const, building: hq.id, unit: 'worker' as const }]) {
            expect(one.issue(c, s).ok).toBe(two.issue(c, other(s)).ok);
          }
        }
      }
      one.step();
      two.step();
      if (t % 20 === 0) expect(hashState(one), `tick ${t}`).toBe(hashState(two, 'tan'));
    }
  });
});

describe('new soldiers', () => {
  it('the Longshot outranges a Trooper, the Corker beats a Tank, the Thumper outranges a Gun Nest', () => {
    const duel = (a: PlayerUnitType, n: number, b: PlayerUnitType, m: number, gap: number) => {
      const r = both({ units: [{ unit: a, x: 20, y: 30, count: n }, { unit: b, faction: 'tan', x: 20 + gap, y: 30, count: m }] });
      r.run(40);
      return [r.units(a, 'player').length, r.units(b, 'tan').length];
    };
    expect(duel('marksman', 2, 'trooper', 1, 11)[1]).toBe(0);
    const [corkers, tanks] = duel('rocketeer', 3, 'tank', 1, 7);
    expect(tanks).toBe(0);
    expect(corkers).toBeGreaterThan(0);
    const r = both({ units: [{ unit: 'thumper', x: 20, y: 30, count: 3 }], buildings: [{ building: 'gunnest', faction: 'tan', tx: 31, ty: 29 }] });
    const nest = [...r.sim.state.buildings.values()][0];
    r.sim.issue({ type: 'attack', units: r.units('thumper').map((u) => u.id), target: nest.id });
    r.until(() => !r.sim.state.buildings.has(nest.id), 90, 'the nest falling');
    expect(r.units('thumper')).toHaveLength(3);
  });

  it('only one of each hero, who recovers out of a fight', () => {
    const r = both({ plastic: 2000, buildings: [{ building: 'hq', tx: 10, ty: 10 }, { building: 'barracks', tx: 16, ty: 10 }] });
    const hq = [...r.sim.state.buildings.values()].find((b) => b.type === 'hq')!;
    expect(r.sim.issue({ type: 'train', building: hq.id, unit: 'sprue' }).ok).toBe(true);
    expect(r.sim.issue({ type: 'train', building: hq.id, unit: 'sprue' }).ok).toBe(false);
    r.until(() => r.units('sprue').length === 1, 40, 'the Sergeant');
    expect(r.sim.issue({ type: 'train', building: hq.id, unit: 'sprue' }).ok).toBe(false);
    expect(r.sim.issue({ type: 'train', building: hq.id, unit: 'dash' }).ok).toBe(true);
    const s = r.sim.world.units.get(r.units('sprue')[0].id)!;
    s.hp = 100;
    r.run(10);
    expect(s.hp).toBeGreaterThan(140);
  });

  it('soldiers hit harder next to their Sergeant', () => {
    const time = (lead: boolean) => {
      const r = both({ units: [{ unit: 'trooper', x: 20, y: 30, count: 4 }, ...(lead ? [{ unit: 'sprue' as const, x: 16, y: 30 }] : [])], buildings: [{ building: 'depot', faction: 'tan', tx: 25, ty: 29 }] });
      const d = [...r.sim.state.buildings.values()][0];
      r.sim.issue({ type: 'attack', units: r.units('trooper').map((u) => u.id), target: d.id });
      return r.until(() => !r.sim.state.buildings.has(d.id), 200, 'the depot falling');
    };
    expect(time(true)).toBeLessThan(time(false) * 0.9);
  });
});

describe('mines', () => {
  it('are laid, armed, hidden from the enemy and go off under him', () => {
    const r = both({ units: [{ unit: 'sweeper', faction: 'tan', x: 30, y: 30 }, { unit: 'trooper', x: 45, y: 30, count: 2 }] });
    const s = r.units('sweeper')[0];
    expect(r.sim.issue({ type: 'placeMine', units: [s.id], x: 33, y: 30 }, 'tan').ok).toBe(true);
    r.until(() => r.count('minePlaced') === 1, 10, 'the mine');
    expect(s.charges!.left).toBe(UNIT_DEFS.sweeper.mines!.max - 1);
    r.sim.issue({ type: 'move', units: [s.id], x: 12, y: 30 }, 'tan');
    r.run(MINE.arm + 3);
    const m = [...r.sim.state.mines.values()][0];
    expect(m.armed).toBe(true);
    expect(m.known).toBe(false);
    r.sim.issue({ type: 'move', units: r.units('trooper').map((u) => u.id), x: 33, y: 30 });
    r.until(() => r.count('mineBlown') === 1, 15, 'the bang');
    r.run(1);
    expect(r.units('trooper', 'player').length).toBeLessThan(2);
  });

  it('can lie there from the start, without a sound', () => {
    const r = both({ mines: [{ x: 30, y: 30 }, { x: 50, y: 30, faction: 'player' }], units: [{ unit: 'trooper', x: 40, y: 30 }] });
    expect(r.count('minePlaced')).toBe(0);
    expect([...r.sim.state.mines.values()].map((m) => [m.faction, m.armed, m.known])).toEqual([['tan', true, false], ['player', true, false]]);
    r.sim.issue({ type: 'move', units: r.units('trooper').map((u) => u.id), x: 56, y: 30 });
    r.run(8);
    expect(r.count('mineBlown')).toBe(0);
    r.sim.issue({ type: 'move', units: r.units('trooper').map((u) => u.id), x: 30, y: 30 });
    r.until(() => r.count('mineBlown') === 1, 15, 'the bang');
  });

  it('do not care about friends, and a Sweeper finds and clears those of others', () => {
    const r = both({ units: [{ unit: 'sweeper', faction: 'tan', x: 30, y: 30 }] });
    const s = r.units('sweeper', 'tan')[0];
    r.sim.issue({ type: 'placeMine', units: [s.id], x: 33, y: 30 }, 'tan');
    r.sim.issue({ type: 'placeMine', units: [s.id], x: 33, y: 33, queue: true }, 'tan');
    r.until(() => r.count('minePlaced') === 2, 15, 'two mines');
    r.sim.issue({ type: 'move', units: [s.id], x: 10, y: 10 }, 'tan');
    r.run(12);
    const w = r.sim.world;
    w.createUnit('sweeper', 'player', 46, 31, 'script');
    const mine = r.units('sweeper', 'player')[0];
    expect(r.sim.issue({ type: 'sweep', units: [mine.id], x: 34, y: 31 }).ok).toBe(true);
    r.until(() => r.count('mineCleared') === 2, 40, 'a clean lawn');
    expect(r.count('mineFound')).toBe(2);
    expect(r.count('mineBlown')).toBe(0);
    expect(r.units('sweeper', 'player')).toHaveLength(1);
  });

  it('refuse to be laid in walls or on top of each other, and run out', () => {
    const r = both({ units: [{ unit: 'sweeper', x: 30, y: 30 }] });
    const s = r.units('sweeper')[0];
    const lay = (x: number, y: number) => r.sim.issue({ type: 'placeMine', units: [s.id], x, y, queue: true });
    expect(lay(-4, 3).ok).toBe(false);
    for (let i = 0; i < 4; i++) expect(lay(32 + i * 2, 30).ok).toBe(true);
    expect(lay(44, 30).ok).toBe(false);
    r.until(() => r.count('minePlaced') === 4, 30, 'four mines');
    expect(lay(32.3, 30).ok).toBe(false);
  });
});

describe('the computer commander', () => {
  const match = (level: 'easy' | 'normal' | 'hard', seed: number) => {
    const nodes = [[8, 26], [8, 38], [20, 20], [22, 44]].flatMap(([x, y]) => [{ node: 'toyRobot' as const, x, y, amount: 900 }, { node: 'toyRobot' as const, x: 80 - x, y: 64 - y, amount: 900 }]);
    return rig({
      width: 80, height: 64, seed, tan: { plastic: 400, power: 60, commander: { level } }, plastic: 400, power: 60, nodes, rules: { units: EVERYONE },
      buildings: [{ building: 'hq', tx: 12, ty: 30 }, { building: 'hq', faction: 'tan', tx: 64, ty: 30 }],
      units: [{ unit: 'worker', faction: 'tan', x: 62, y: 28, count: 4 }, { unit: 'trooper', x: 16, y: 28, count: 2 }],
    });
  };
  it('gathers, builds, trains and comes for an idle player, sooner on the harder levels', () => {
    const fall = (level: 'easy' | 'normal' | 'hard') => {
      const r = match(level, 3);
      let peak = 0;
      const t = r.until(() => {
        peak = Math.max(peak, r.sim.state.rivals[0].economy.unitCount);
        return ![...r.sim.state.buildings.values()].some((b) => b.faction === 'player');
      }, 1200, `${level} winning`);
      expect(peak).toBeGreaterThan(8);
      return t;
    };
    const easy = fall('easy'), hard = fall('hard');
    expect(hard).toBeLessThan(easy);
    expect(easy).toBeGreaterThan(240);
  });

  it('is deterministic', () => {
    const a = match('normal', 5), b = match('normal', 5);
    a.run(200);
    b.run(200);
    expect(hashState(a.sim)).toBe(hashState(b.sim));
  });
});
