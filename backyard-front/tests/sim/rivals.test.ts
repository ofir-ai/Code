import { describe, expect, it } from 'vitest';
import { HEROES, UNIT_DEFS } from '../../src/shared/catalog';
import type { CommanderDef, RivalDef } from '../../src/shared/mission';
import type { PlayerUnitType, RivalId, SideId } from '../../src/shared/types';
import { hashState } from '../../src/sim/hash';
import { FULL_ROSTER, rig, type FixtureOptions, type Rig } from './fixtures';

/** The player and up to three other armies on one map, everybody against everybody. */
const PURSE: RivalDef = { plastic: 1000, power: 500 };
const EVERYONE: PlayerUnitType[] = [...FULL_ROSTER, 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', ...HEROES];
const four = (o: FixtureOptions = {}) => rig({ tan: PURSE, blue: PURSE, red: PURSE, ...o, rules: { units: EVERYONE, ...o.rules } });

const rival = (r: Rig, id: RivalId) => r.sim.state.rivals.find((v) => v.id === id)!;
const buildings = (r: Rig, faction: SideId, type?: string) => [...r.sim.state.buildings.values()].filter((b) => b.faction === faction && (!type || b.type === type));
/** The last shot at a building, fired by this army. */
const fell = (r: Rig, id: number, by?: SideId) => {
  const b = r.sim.world.buildings.get(id)!;
  b.attacker = by ? r.units(undefined, by)[0].id : 0;
  r.sim.world.killBuilding(b);
};

describe('four armies on one map', () => {
  it('shoot at each other and never at their own', () => {
    const r = four({ units: [{ unit: 'trooper', faction: 'blue', x: 30, y: 30, count: 5 }, { unit: 'trooper', faction: 'red', x: 36, y: 30, count: 2 }, { unit: 'worker', x: 6, y: 6 }] });
    r.run(25);
    expect(r.units('trooper', 'red')).toHaveLength(0);
    expect(r.units('trooper', 'blue').length).toBeGreaterThan(2);
    expect([rival(r, 'red').stats.unitsLost, rival(r, 'tan').stats.unitsLost, r.sim.state.stats.unitsLost]).toEqual([2, 0, 0]);
  });

  it('have a purse, a base and orders each', () => {
    const r = four({ buildings: [{ building: 'hq', tx: 4, ty: 4 }, { building: 'hq', faction: 'tan', tx: 50, ty: 4 }, { building: 'hq', faction: 'blue', tx: 50, ty: 50 }, { building: 'hq', faction: 'red', tx: 4, ty: 50 }] });
    expect(r.sim.state.rivals.map((v) => v.id)).toEqual(['tan', 'blue', 'red']);
    const train = (post: SideId, by: SideId) => r.sim.issue({ type: 'train', building: buildings(r, post, 'hq')[0].id, unit: 'worker' }, by).ok;
    for (const other of ['player', 'tan', 'red'] as const) expect(train('blue', other)).toBe(false);
    expect(train('blue', 'blue')).toBe(true);
    expect([r.sim.state, ...r.sim.state.rivals].map((v) => v.economy.plastic)).toEqual([1000, 1000, 1000 - UNIT_DEFS.worker.cost.plastic, 1000]);
    r.run(UNIT_DEFS.worker.buildTime + 1);
    expect(r.units('worker').map((u) => u.faction)).toEqual(['blue']);
  });

  it('see with their own eyes only, unless a shot gives somebody away', () => {
    const sight = (unit: PlayerUnitType) => {
      const r = four({ dark: true, units: [{ unit, faction: 'red', x: 30, y: 30 }, { unit: 'scout', faction: 'blue', x: 35, y: 30 }, { unit: 'trooper', faction: 'tan', x: 58, y: 58 }, { unit: 'trooper', x: 6, y: 6 }] });
      r.run(0.5);
      const [red] = r.units(unit, 'red');
      return (['blue', 'tan', 'player', 'red'] as const).map((by) => r.sim.issue({ type: 'attack', units: [r.units(undefined, by)[0].id], target: red.id }, by).ok);
    };
    expect(sight('worker')).toEqual([true, false, false, false]);
    expect(sight('gunner')).toEqual([true, true, true, false]);
  });

  it('leave a mark each in the fingerprint of a game', () => {
    const [a, b] = [four(), four()];
    expect(hashState(a.sim)).toBe(hashState(b.sim));
    b.sim.world.side('red')!.economy.plastic += 1;
    expect(hashState(a.sim)).not.toBe(hashState(b.sim));
  });
});

describe('ground between several armies', () => {
  const zones = [{ id: 'hill', label: 'Hill', x: 30, y: 30, radius: 5, capturable: true, captureTime: 4, supply: { plastic: 10, every: 2 } }];
  const owners = (r: Rig) => r.of('zoneCaptured').map((e) => e.owner);

  it('has to be nobody\'s before the next one can have it', () => {
    const r = four({ zones, units: [{ unit: 'trooper', faction: 'red', x: 30, y: 30 }] });
    const owner = () => r.sim.state.zones.get('hill')!.owner;
    r.until(() => owner() === 'red', 10, 'Red taking the hill');
    const [red] = r.units('trooper', 'red');
    r.sim.issue({ type: 'move', units: [red.id], x: 58, y: 58 }, 'red');
    r.run(14);
    expect(owner()).toBe('red');
    r.sim.world.createUnit('trooper', 'blue', 30, 30, 'script');
    r.until(() => owner() === 'blue', 20, 'Blue taking the hill');
    expect(owners(r)).toEqual(['red', 'neutral', 'blue']);
    expect(rival(r, 'red').economy.plastic).toBeGreaterThan(1000);
    expect(rival(r, 'tan').economy.plastic).toBe(1000);
  });

  it('is nobody\'s while two of them stand on it', () => {
    const r = four({ zones, units: [{ unit: 'tank', faction: 'red', x: 28, y: 30 }, { unit: 'tank', faction: 'tan', x: 32, y: 30 }] });
    r.run(1);
    expect(r.sim.state.zones.get('hill')!.contested).toBe(true);
    expect(owners(r)).toEqual([]);
  });
});

describe('mines between several armies', () => {
  it('are found by one army for itself, and go off under any other', () => {
    const r = four({ mines: [{ x: 30, y: 30, faction: 'red' }], units: [{ unit: 'sweeper', faction: 'blue', x: 33, y: 30 }, { unit: 'trooper', faction: 'tan', x: 44, y: 30 }, { unit: 'worker', x: 6, y: 6 }] });
    r.until(() => r.count('mineFound') === 1, 5, 'Blue finding the mine');
    expect(r.of('mineFound')[0].by).toBe('blue');
    const mine = [...r.sim.state.mines.values()][0];
    expect(mine.known, 'the player was not told').toBe(false);
    const go = (by: SideId, x: number, y: number) => r.sim.issue({ type: 'move', units: r.units(undefined, by).map((u) => u.id), x, y }, by);
    go('blue', 30, 50);
    r.run(6);
    go('tan', 30, 30);
    r.until(() => r.count('mineBlown') === 1, 20, 'the bang');
    expect(r.of('mineBlown')[0]).toMatchObject({ faction: 'red', by: 'tan' });
  });
});

describe('an army without a Command Post', () => {
  const camp = (extra: FixtureOptions = {}) =>
    four({
      ...extra,
      buildings: [
        { building: 'hq', tx: 4, ty: 4 }, { building: 'hq', faction: 'tan', tx: 50, ty: 4 }, { building: 'hq', faction: 'red', tx: 4, ty: 50 },
        { building: 'hq', faction: 'blue', tx: 44, ty: 44 }, { building: 'depot', faction: 'blue', tx: 50, ty: 45 }, { building: 'gunnest', faction: 'blue', tx: 24, ty: 44 },
        ...(extra.buildings ?? []),
      ],
      units: [{ unit: 'trooper', faction: 'blue', x: 42, y: 50, count: 3 }, { unit: 'worker', faction: 'blue', x: 48, y: 52 }, { unit: 'trooper', faction: 'red', x: 10, y: 60 }, { unit: 'trooper', x: 12, y: 6 }],
      mines: [{ x: 40, y: 40, faction: 'blue' }, { x: 20, y: 60, faction: 'red' }],
      zones: [{ id: 'hill', label: 'Hill', x: 30, y: 12, radius: 4, capturable: true, captureTime: 4, owner: 'blue' }],
    });

  it('is out: its base falls apart from there, its men and mines go, its ground is free', () => {
    const r = camp();
    const post = buildings(r, 'blue', 'hq')[0];
    r.run(1);
    fell(r, post.id, 'red');
    r.run(0.1);
    expect(r.of('armyOut')).toEqual([{ type: 'armyOut', army: 'blue', by: 'red', x: post.x, y: post.y }]);
    expect(rival(r, 'blue').out).toEqual({ time: 1, by: 'red' });
    expect(r.sim.state.zones.get('hill')!.owner).toBe('neutral');
    // The depot next to it goes before the nest at the far end.
    r.until(() => !buildings(r, 'blue', 'depot').length, 3, 'the depot falling');
    expect(buildings(r, 'blue', 'gunnest')).toHaveLength(1);
    r.run(4);
    expect(buildings(r, 'blue')).toHaveLength(0);
    expect(r.units(undefined, 'blue')).toHaveLength(0);
    expect([...r.sim.state.mines.values()].map((m) => m.faction)).toEqual(['red']);
    // Nobody shot them, and nobody else is touched by it.
    expect(rival(r, 'blue').stats.unitsLost).toBe(0);
    expect([...r.sim.state.buildings.values()].map((b) => b.faction).sort()).toEqual(['player', 'red', 'tan']);
    expect([rival(r, 'tan').out, rival(r, 'red').out]).toEqual([null, null]);
    expect(r.count('armyOut')).toBe(1);
  });

  it('stays in while a second one stands, but a building site does not save it', () => {
    const r = camp({ buildings: [{ building: 'hq', faction: 'blue', tx: 34, ty: 54 }, { building: 'hq', faction: 'red', tx: 14, ty: 34 }] });
    const [first, second] = buildings(r, 'blue', 'hq');
    fell(r, first.id);
    r.run(1);
    expect(r.count('armyOut')).toBe(0);
    expect(r.units(undefined, 'blue')).toHaveLength(4);
    r.sim.world.buildings.get(buildings(r, 'red', 'hq')[1].id)!.complete = false;
    fell(r, buildings(r, 'red', 'hq')[0].id, 'player');
    fell(r, second.id);
    r.run(6);
    expect(r.of('armyOut').map((e) => [e.army, e.by])).toEqual([['red', 'player'], ['blue', null]]);
    expect(buildings(r, 'red')).toHaveLength(0);
  });

  it('fights on where there is only one army against the player, as it always did', () => {
    const r = rig({ tan: PURSE, buildings: [{ building: 'hq', tx: 4, ty: 4 }, { building: 'hq', faction: 'tan', tx: 44, ty: 44 }, { building: 'depot', faction: 'tan', tx: 50, ty: 45 }], units: [{ unit: 'trooper', faction: 'tan', x: 42, y: 50 }] });
    fell(r, buildings(r, 'tan', 'hq')[0].id);
    r.run(8);
    expect(r.count('armyOut')).toBe(0);
    expect(rival(r, 'tan').out).toBeNull();
    expect([buildings(r, 'tan').length, r.units('trooper', 'tan').length]).toEqual([1, 1]);
  });
});

describe('commanders between several armies', () => {
  /** A finished little base in each of three corners; the player has the fourth. */
  const corners: Record<SideId, [number, number]> = { player: [6, 62], tan: [6, 6], blue: [86, 62], red: [86, 6] };
  const war = (seed: number, commander: CommanderDef = {}, men = 12) => {
    const sides: SideId[] = ['player', 'tan', 'blue', 'red'];
    const lead: RivalDef = { plastic: 600, power: 200, commander: { firstAttack: 20, interval: 30, size: 6, growth: 1, ...commander } };
    return rig({
      width: 96, height: 72, seed, tan: lead, blue: lead, red: lead, rules: { units: EVERYONE }, unitCap: 40,
      buildings: sides.flatMap((s) => [{ building: 'hq' as const, faction: s, tx: corners[s][0], ty: corners[s][1] }, { building: 'barracks' as const, faction: s, tx: corners[s][0] - 4 < 2 ? corners[s][0] + 5 : corners[s][0] - 5, ty: corners[s][1] }]),
      units: sides.slice(1).map((s) => ({ unit: 'trooper' as const, faction: s, x: corners[s][0] + (corners[s][0] < 40 ? 10 : -7), y: corners[s][1] + 2, count: men })),
    });
  };
  const far = (r: Rig, s: RivalId) => r.units(undefined, s).filter((u) => Math.hypot(u.x - corners[s][0] - 2, u.y - corners[s][1] - 2) > 24).length;

  it('do not all go for the player: they fight each other as well', () => {
    let between = 0, atPlayer = 0;
    for (const seed of [1, 2, 3]) {
      const r = war(seed);
      r.run(150);
      const home = r.sim.world.buildings;
      between += r.sim.state.rivals.reduce((n, v) => n + v.stats.unitsLost, 0);
      atPlayer += [...home.values()].filter((b) => b.faction === 'player' && b.hp < b.maxHp).length + r.sim.state.stats.buildingsLost;
    }
    expect(between).toBeGreaterThan(10);
    expect(atPlayer).toBeGreaterThan(0);
  });

  it('keep the rest at home when they are measured', () => {
    const most = (measured: boolean) => {
      const r = war(4, { measured, maxSize: 6, growth: 0 }, 24);
      let top = 0;
      r.run(70, () => (top = Math.max(top, far(r, 'tan'))));
      return top;
    };
    const few = most(true), many = most(false);
    expect(few).toBeGreaterThan(2);
    expect(few).toBeLessThanOrEqual(8);
    expect(many).toBeGreaterThan(14);
  });

  it('turn to somebody else once an army is out, and stop giving orders when it is their own', () => {
    const r = war(5);
    r.run(2);
    for (const id of ['blue', 'red'] as const) fell(r, buildings(r, id, 'hq')[0].id, 'tan');
    r.run(10);
    expect(r.sim.state.rivals.map((v) => [v.id, v.out?.by ?? null, v.economy.unitCount])).toEqual([['tan', null, expect.any(Number)], ['blue', 'tan', 0], ['red', 'tan', 0]]);
    // The only one left to go for is the player.
    r.until(() => r.sim.state.stats.buildingsLost > 0 || buildings(r, 'player').some((b) => b.hp < b.maxHp), 240, 'Tan at the gates of the player');
  });

  it('train by weights when they are given some', () => {
    const trained = (mix: CommanderDef['mix']) => {
      const r = war(6, { mix }, 2);
      r.sim.world.side('red')!.economy.plastic = 20_000;
      r.run(200);
      const names = r.of('unitSpawned').filter((e) => e.faction === 'red' && e.source === 'trained').map((e) => e.unit);
      return ['trooper', 'medic', 'scout'].map((t) => names.filter((u) => u === t).length);
    };
    const [a, b] = [trained({ trooper: 6, medic: 1 }), trained({ trooper: 1, medic: 6 })];
    expect(a[0]).toBeGreaterThan(a[1] * 2);
    expect(b[1]).toBeGreaterThan(b[0] * 2);
    expect([a[2], b[2]]).toEqual([0, 0]);
  });

  it('are deterministic', () => {
    const [a, b] = [war(7), war(7)];
    a.run(120);
    b.run(120);
    expect(hashState(a.sim)).toBe(hashState(b.sim));
  });
});
