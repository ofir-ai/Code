import { describe, expect, it } from 'vitest';
import { BUILDING_DEFS, TUNNEL_GROUP, UNIT_DEFS, UPGRADE_DEFS, buildingName } from '../../src/shared/catalog';
import type { BuildingState, UnitState } from '../../src/shared/types';
import { hashState } from '../../src/sim/hash';
import { FULL_ROSTER, overlaps, rig, wall, type FixtureOptions, type Rig } from './fixtures';

const full = (o: FixtureOptions = {}): Rig => rig({ ...o, rules: { units: FULL_ROSTER, ...o.rules } });
const building = (r: Rig, type: string): BuildingState => [...r.sim.state.buildings.values()].find((b) => b.type === type)!;
const one = (r: Rig, type: UnitState['type']): UnitState => r.units(type)[0];
const gone = (r: Rig, id: number): boolean => !r.sim.state.units.has(id);

describe('stats of the original roster', () => {
  it('are unchanged on normal difficulty', () => {
    const line = (t: keyof typeof UNIT_DEFS) => {
      const d = UNIT_DEFS[t];
      return [d.cost.plastic, d.cost.power, d.buildTime, d.hp, d.armor, d.speed, d.vision, d.weapon?.damage ?? 0, d.weapon?.cooldown ?? 0, d.weapon?.range ?? 0];
    };
    expect(line('worker')).toEqual([50, 0, 10, 50, 0, 2.7, 7, 4, 1, 0.9]);
    expect(line('trooper')).toEqual([60, 0, 9, 80, 0, 2.7, 9, 9, 0.8, 6.5]);
    expect(line('scout')).toEqual([45, 0, 7, 50, 0, 4.8, 14, 6, 0.7, 5.5]);
    expect(line('medic')).toEqual([80, 0, 12, 65, 0, 2.8, 8, 0, 0, 0]);
    expect(line('lobber')).toEqual([110, 0, 14, 65, 0, 2.3, 9, 30, 2.6, 9.5]);
    expect(line('sprayer')).toEqual([110, 25, 14, 115, 1, 2.4, 8, 9, 0.4, 3.4]);
    expect(line('tank')).toEqual([220, 60, 24, 440, 3, 2.1, 9, 48, 1.8, 7.5]);
    expect(line('truck')).toEqual([0, 0, 0, 420, 1, 1.9, 7, 0, 0, 0]);
    expect(line('antWorker').slice(3)).toEqual([32, 0, 2.4, 6, 3, 1, 0.8]);
    expect(line('antScout').slice(3)).toEqual([38, 0, 4.2, 9, 5, 0.8, 0.8]);
    expect(line('antSoldier').slice(3)).toEqual([78, 0, 3, 8, 10, 0.9, 0.9]);
    expect(line('antSpitter').slice(3)).toEqual([52, 0, 2.4, 9, 12, 1.7, 6]);
    expect(line('antMajor').slice(3)).toEqual([340, 3, 1.9, 8, 30, 1.5, 1.1]);
    const site = (t: keyof typeof BUILDING_DEFS) => {
      const d = BUILDING_DEFS[t];
      return [d.cost.plastic, d.cost.power, d.buildTime, d.hp, d.armor, d.size];
    };
    expect(site('hq')).toEqual([300, 0, 35, 2400, 2, 4]);
    expect(site('depot')).toEqual([100, 0, 14, 700, 1, 3]);
    expect(site('barracks')).toEqual([150, 0, 20, 950, 1, 3]);
    expect(site('power')).toEqual([120, 0, 16, 500, 0, 2]);
    expect(site('workshop')).toEqual([220, 40, 28, 1200, 1, 4]);
    expect(site('barricade')).toEqual([15, 0, 3.5, 300, 2, 1]);
    expect(site('gunnest')).toEqual([120, 0, 14, 480, 1, 2]);
    expect(site('zapper')).toEqual([160, 60, 18, 440, 1, 2]);
    expect(site('lightpost')).toEqual([40, 5, 5, 180, 0, 1]);
  });
});

describe('upgrades', () => {
  const base = (): Rig =>
    full({
      plastic: 5000,
      power: 2000,
      buildings: [
        { building: 'hq', tx: 10, ty: 10 },
        { building: 'barracks', tx: 20, ty: 10 },
        { building: 'power', tx: 28, ty: 10 },
        { building: 'workshop', tx: 34, ty: 10 },
        { building: 'zapper', tx: 42, ty: 10 },
        { building: 'zapper', tx: 48, ty: 10 },
      ],
      units: [{ unit: 'worker', x: 16, y: 18 }],
    });

  it('the first Command Post upgrade opens the bunker and the Workshop refit', () => {
    const r = base();
    const hq = building(r, 'hq'), shop = building(r, 'workshop');
    expect(r.sim.buildBlocker('bunker')?.message).toMatch(/Toolbox Annex/);
    expect(r.sim.upgradeBlocker(shop.id, 'gearworks')?.message).toMatch(/Toolbox Annex/);
    expect(r.sim.trainBlocker(shop.id, 'tank')).toBeNull();
    const before = r.sim.state.economy.plastic;
    expect(r.sim.issue({ type: 'upgrade', building: hq.id, upgrade: 'annex' }).ok).toBe(true);
    expect(r.sim.state.economy.plastic).toBe(before - UPGRADE_DEFS.annex.cost.plastic);
    // The Command Post keeps working meanwhile.
    expect(r.sim.issue({ type: 'train', building: hq.id, unit: 'worker' }).ok).toBe(true);
    expect(r.sim.upgradeBlocker(hq.id, 'mast')).not.toBeNull();
    r.run(UPGRADE_DEFS.annex.time + 0.5);
    expect(hq.upgrades).toEqual(['annex']);
    expect(hq.maxHp).toBe(2800);
    expect(r.units('worker')).toHaveLength(2);
    expect(r.sim.buildBlocker('bunker')).toBeNull();
    expect(r.sim.upgradeBlocker(shop.id, 'gearworks')).toBeNull();
    expect(r.sim.upgradeBlocker(building(r, 'zapper').id, 'skyZapper')?.message).toMatch(/Signal Mast/);
    expect(r.sim.supportBlocker('flare')?.message).toMatch(/Signal Mast/);
  });

  it('cancelling an upgrade returns the full cost', () => {
    const r = base();
    const hq = building(r, 'hq');
    const before = r.sim.state.economy.plastic;
    r.sim.issue({ type: 'upgrade', building: hq.id, upgrade: 'annex' });
    r.run(5);
    expect(hq.upgrading?.progress).toBeGreaterThan(0.1);
    expect(r.sim.issue({ type: 'cancelUpgrade', building: hq.id }).ok).toBe(true);
    expect(r.sim.state.economy.plastic).toBe(before);
    expect(hq.upgrading).toBeNull();
    expect(hq.upgrades).toEqual([]);
  });

  it('one Barracks with a Specialist Locker is enough for specialists', () => {
    const r = base();
    r.sim.script.spawnBuildings([{ building: 'depot', tx: 10, ty: 20 }]);
    const b = building(r, 'barracks');
    expect(r.sim.trainBlocker(b.id, 'trooper')).toBeNull();
    expect(r.sim.trainBlocker(b.id, 'lobber')?.message).toMatch(/Specialist Locker/);
    expect(r.sim.trainBlocker(b.id, 'sprayer')?.message).toMatch(/Specialist Locker/);
    r.sim.issue({ type: 'upgrade', building: b.id, upgrade: 'locker' });
    r.run(UPGRADE_DEFS.locker.time + 0.5);
    expect(r.sim.trainBlocker(b.id, 'lobber')).toBeNull();
    expect(r.sim.trainBlocker(b.id, 'sprayer')).toBeNull();
  });

  it('the Gearworks unlock four vehicles, the basic ones need no refit', () => {
    const r = base();
    const hq = building(r, 'hq'), shop = building(r, 'workshop');
    for (const u of ['tank', 'buggy', 'halftrack'] as const) expect(r.sim.trainBlocker(shop.id, u)).toBeNull();
    for (const u of ['helicopter', 'stickerLayer', 'popbot', 'mortar'] as const) expect(r.sim.trainBlocker(shop.id, u)?.message).toMatch(/Gearworks/);
    r.sim.issue({ type: 'upgrade', building: hq.id, upgrade: 'annex' });
    r.run(UPGRADE_DEFS.annex.time + 0.5);
    r.sim.issue({ type: 'upgrade', building: shop.id, upgrade: 'gearworks' });
    r.run(UPGRADE_DEFS.gearworks.time + 0.5);
    for (const u of ['helicopter', 'stickerLayer', 'popbot', 'mortar'] as const) expect(r.sim.trainBlocker(shop.id, u)).toBeNull();
  });

  it('a Zapper becomes either an Arc Coil or a Sky Zapper, never both', () => {
    const r = base();
    const hq = building(r, 'hq');
    for (const u of ['annex', 'mast'] as const) {
      expect(r.sim.issue({ type: 'upgrade', building: hq.id, upgrade: u }).ok).toBe(true);
      r.run(UPGRADE_DEFS[u].time + 0.5);
    }
    const [a, b] = [...r.sim.state.buildings.values()].filter((x) => x.type === 'zapper');
    expect(r.sim.issue({ type: 'upgrade', building: a.id, upgrade: 'skyZapper' }).ok).toBe(true);
    expect(r.sim.upgradeBlocker(a.id, 'arcCoil')).not.toBeNull();
    expect(r.sim.issue({ type: 'upgrade', building: b.id, upgrade: 'arcCoil' }).ok).toBe(true);
    r.run(13);
    expect(buildingName(a)).toBe('Sky Zapper');
    expect(buildingName(b)).toBe('Arc Coil Zapper');
    expect(r.sim.upgradeBlocker(a.id, 'arcCoil')?.message).toMatch(/Sky Zapper/);
    expect(r.sim.upgradeBlocker(b.id, 'skyZapper')?.message).toMatch(/Arc Coil/);
    // The choice matters: one covers the ground, the other the sky.
    r.sim.script.spawnUnits([{ unit: 'antSoldier', x: 45.5, y: 15 }, { unit: 'antWinged', x: 45.5, y: 6 }]);
    const ground = one(r, 'antSoldier').id, air = one(r, 'antWinged').id;
    const shots = new Map<number, Set<number | null>>([[a.id, new Set()], [b.id, new Set()]]);
    r.run(6);
    for (const s of r.of('shot')) shots.get(s.source)?.add(s.target);
    expect([...shots.get(a.id)!]).toEqual([air]);
    expect([...shots.get(b.id)!]).toEqual([ground]);
  });

  it('support calls need the mast, cost power and take time to recharge', () => {
    const r = full({ dark: true, power: 300, plastic: 0, buildings: [{ building: 'hq', tx: 10, ty: 10, upgrades: ['annex', 'mast'] }] });
    expect(building(r, 'hq').maxHp).toBe(3200);
    expect(r.sim.issue({ type: 'support', support: 'airmail', x: 0, y: 0 }).ok).toBe(true);
    expect(r.sim.state.economy.power).toBe(230);
    expect(r.sim.supportBlocker('airmail')?.message).toMatch(/Ready again/);
    expect(r.sim.state.economy.plastic).toBe(0);
    r.run(6);
    expect(r.sim.state.economy.plastic).toBe(160);
    const k = 50 * 64 + 50;
    expect(r.sim.state.fog[k]).toBe(0);
    expect(r.sim.issue({ type: 'support', support: 'flare', x: 50.5, y: 50.5 }).ok).toBe(true);
    r.run(3);
    expect(r.sim.state.fog[k]).toBe(2);
    r.run(30);
    expect(r.sim.state.fog[k]).toBe(1);
    r.run(90);
    expect(r.sim.supportBlocker('airmail')).toBeNull();
  });
});

describe('Scrap Hauler', () => {
  it('collects plastic and electricity, unloads at the Depot and goes on by itself', () => {
    const r = full({
      plastic: 0,
      power: 0,
      buildings: [{ building: 'hq', tx: 6, ty: 30 }, { building: 'depot', tx: 30, ty: 20 }],
      nodes: [{ node: 'toyTruck', x: 38, y: 16, amount: 90 }, { node: 'batteryPack', x: 38, y: 28, amount: 60 }],
      units: [{ unit: 'scrapHauler', x: 28, y: 26, count: 2 }],
    });
    const [a, b] = r.units('scrapHauler');
    const [toy, pack] = [...r.sim.state.nodes.values()];
    expect(r.sim.issue({ type: 'gather', units: [a.id], node: toy.id }).ok).toBe(true);
    expect(r.sim.issue({ type: 'gather', units: [b.id], node: pack.id }).ok).toBe(true);
    let most = 0;
    r.run(75, () => (most = Math.max(most, a.carrying?.amount ?? 0)));
    expect(most).toBe(30);
    expect(r.sim.state.economy.plastic).toBe(90);
    expect(r.sim.state.economy.power).toBe(60);
    // Both deposits are finite.
    expect(r.sim.state.nodes.size).toBe(0);
    expect(r.count('nodeDepleted')).toBe(2);
    expect(overlaps(r.sim)).toEqual([]);
  });

  it('moves on to the next pile when one runs out', () => {
    const r = full({
      plastic: 0,
      buildings: [{ building: 'hq', tx: 20, ty: 20 }],
      nodes: [{ node: 'toyTruck', x: 32, y: 18, amount: 30 }, { node: 'toyRobot', x: 32, y: 27, amount: 60 }],
      units: [{ unit: 'scrapHauler', x: 27, y: 26 }],
    });
    r.sim.issue({ type: 'gather', units: [one(r, 'scrapHauler').id], node: [...r.sim.state.nodes.keys()][0] });
    r.until(() => r.sim.state.economy.plastic === 90, 80, 'both piles');
  });

  it('is unarmed and cannot build', () => {
    const r = full({ buildings: [{ building: 'hq', tx: 10, ty: 10 }], units: [{ unit: 'scrapHauler', x: 20, y: 20 }] });
    const id = one(r, 'scrapHauler').id;
    expect(r.sim.issue({ type: 'build', units: [id], building: 'depot', tx: 24, ty: 24 }).ok).toBe(false);
    expect(UNIT_DEFS.scrapHauler.weapon).toBeNull();
  });
});

describe('Toy Dozer', () => {
  it('drives to a site and builds more than twice as fast as a Hauler', () => {
    const time = (unit: 'worker' | 'dozer') => {
      const r = full({ buildings: [{ building: 'hq', tx: 10, ty: 10 }], units: [{ unit, x: 20, y: 20 }] });
      const res = r.sim.issue({ type: 'build', units: [one(r, unit).id], building: 'barracks', tx: 22, ty: 22 });
      expect(res.ok).toBe(true);
      return r.until(() => building(r, 'barracks').complete, 40, 'barracks');
    };
    const dozer = time('dozer'), worker = time('worker');
    expect(dozer).toBeLessThan(worker * 0.6);
  });

  it('clears Dirt Mounds so that everybody can pass', () => {
    const r = full({
      map: { props: wall(30, 64, 28, 6) },
      buildings: [{ building: 'mound', tx: 29, ty: 28, tag: 'plug' }, { building: 'mound', tx: 29, ty: 31, tag: 'plug' }],
      units: [{ unit: 'dozer', x: 22, y: 31 }, { unit: 'tank', x: 18, y: 31 }],
    });
    const tank = one(r, 'tank');
    r.sim.issue({ type: 'move', units: [tank.id], x: 40, y: 31 });
    r.run(3);
    expect(tank.x).toBeLessThan(29);
    const mound = building(r, 'mound');
    expect(r.sim.issue({ type: 'clear', units: [tank.id], target: mound.id }).ok).toBe(false);
    expect(r.sim.issue({ type: 'clear', units: [one(r, 'dozer').id], target: mound.id }).ok).toBe(true);
    // The second one next to it follows without another order.
    r.until(() => r.of('buildingDestroyed').length === 2, 60, 'both mounds');
    r.sim.issue({ type: 'move', units: [tank.id], x: 40, y: 31 });
    r.until(() => tank.x > 39, 30, 'the tank on the other side');
  });
});

describe('Patch-Up Buggy', () => {
  it('repairs vehicles and structures for free and heals soldiers around it', () => {
    const r = full({
      plastic: 100,
      buildings: [{ building: 'gunnest', tx: 26, ty: 20, hpFraction: 0.5 }],
      units: [
        { unit: 'buggy', x: 22, y: 21 },
        { unit: 'tank', x: 24, y: 25, hpFraction: 0.6 },
        { unit: 'trooper', x: 21, y: 24, count: 2, hpFraction: 0.4 },
      ],
    });
    r.run(45);
    expect(one(r, 'tank').hp).toBe(440);
    expect(building(r, 'gunnest').hp).toBe(480);
    for (const t of r.units('trooper')) expect(t.hp).toBe(80);
    expect(r.sim.state.economy.plastic).toBe(100);
  });

  it('can be told what to repair, but does not build', () => {
    const r = full({ buildings: [{ building: 'hq', tx: 10, ty: 10 }, { building: 'depot', tx: 40, ty: 40, hpFraction: 0.5 }], units: [{ unit: 'buggy', x: 20, y: 20 }] });
    const depot = building(r, 'depot');
    expect(r.sim.issue({ type: 'repair', units: [one(r, 'buggy').id], target: depot.id }).ok).toBe(true);
    r.until(() => depot.hp === depot.maxHp, 60, 'the depot');
    expect(r.sim.issue({ type: 'build', units: [one(r, 'buggy').id], building: 'depot', tx: 24, ty: 24 }).ok).toBe(false);
  });
});

describe('flying units', () => {
  it('ignore walls; the helicopter sees over them but never takes a zone', () => {
    const r = full({
      dark: true,
      map: { props: wall(30, 64, 0, 0) },
      zones: [{ id: 'z', label: 'Z', x: 45, y: 30, radius: 6, capturable: true, captureTime: 2 }],
      units: [{ unit: 'helicopter', x: 20, y: 30 }, { unit: 'trooper', x: 22, y: 30 }],
    });
    const heli = one(r, 'helicopter');
    expect(r.sim.issue({ type: 'move', units: [heli.id], x: 45, y: 30 }).ok).toBe(true);
    expect(r.sim.issue({ type: 'move', units: [one(r, 'trooper').id], x: 45, y: 30 }).ok).toBe(false);
    r.until(() => heli.x > 44, 8, 'crossing');
    r.run(6);
    expect(r.sim.state.zones.get('z')!.owner).toBe('neutral');
    expect(r.sim.state.fog[30 * 64 + 57]).toBe(2);
  });

  it('Biters cannot reach a helicopter, and a tank cannot hit a Winged Raider', () => {
    const r = full({ units: [{ unit: 'helicopter', x: 20, y: 20 }, { unit: 'antSoldier', x: 23, y: 20, count: 3 }] });
    const heli = one(r, 'helicopter');
    r.run(15);
    expect(heli.hp).toBe(heli.maxHp);
    expect(r.units('antSoldier').length).toBeLessThan(3);
    const q = full({ units: [{ unit: 'tank', x: 20, y: 20 }, { unit: 'antWinged', x: 24, y: 20 }] });
    const raider = one(q, 'antWinged');
    expect(q.sim.issue({ type: 'attack', units: [one(q, 'tank').id], target: raider.id }).ok).toBe(false);
    q.run(8);
    expect(q.of('shot').some((s) => s.shot === 'cannon')).toBe(false);
    expect(one(q, 'tank').hp).toBeLessThan(440);
  });

  it('Winged Raiders cross a barricade line and go for the Haulers', () => {
    const r = full({
      map: { props: wall(30, 64, 28, 6) },
      buildings: [{ building: 'hq', tx: 6, ty: 28 }, ...[28, 29, 30, 31, 32, 33].map((ty) => ({ building: 'barricade' as const, tx: 30, ty }))],
      units: [{ unit: 'worker', x: 18, y: 30, count: 2 }, { unit: 'scrapHauler', x: 16, y: 36 }],
      ants: { waves: [{ id: 'w', label: 'Wings', at: 1, warning: 1, from: { x: 55, y: 30 }, units: { antWinged: 3 }, target: 'gatherers' }] },
    });
    r.until(() => r.of('unitDied').some((e) => e.unit === 'worker'), 40, 'a lost Hauler');
    expect(r.of('buildingDestroyed')).toEqual([]);
    expect([...r.sim.state.buildings.values()].filter((b) => b.type === 'barricade').every((b) => b.hp === b.maxHp)).toBe(true);
  });

  it('a Half-Track or a Sky Zapper beats raiders that overrun riflemen', () => {
    const left = (units: FixtureOptions['units'], buildings: FixtureOptions['buildings'] = []) => {
      const r = full({ units: [...units!, { unit: 'antWinged', x: 30, y: 20, count: 5 }], buildings });
      r.run(25);
      return { raiders: r.units('antWinged').length, lost: r.of('unitDied').filter((e) => e.faction === 'player').length };
    };
    const track = left([{ unit: 'halftrack', x: 20, y: 20 }]);
    expect(track.raiders).toBe(0);
    expect(track.lost).toBe(0);
    const coil = left([{ unit: 'worker', x: 20, y: 20 }], [{ building: 'zapper', tx: 21, ty: 19, upgrades: ['skyZapper'] }]);
    expect(coil.raiders).toBe(0);
    const rifles = left([{ unit: 'trooper', x: 20, y: 20, count: 2 }]);
    expect(rifles.raiders).toBeGreaterThan(0);
  });

  it('anti-air Spitters show a windup and drive the helicopter back to the Workshop', () => {
    const r = full({
      buildings: [{ building: 'workshop', tx: 8, ty: 28 }],
      units: [{ unit: 'helicopter', x: 24, y: 30 }, { unit: 'antSpitter', x: 40, y: 30, count: 6, guard: { radius: 6 } }],
    });
    const heli = one(r, 'helicopter');
    const aa = r.units('antSpitter').filter((u) => u.skyward);
    expect(aa).toHaveLength(3);
    r.sim.issue({ type: 'attackMove', units: [heli.id], x: 38, y: 30 });
    let sawWindup = false, firstShot = 0;
    r.until(() => {
      sawWindup ||= aa.some((u) => u.windup > 0.5);
      if (!firstShot && r.of('shot').some((s) => s.shot === 'spitUp')) firstShot = sawWindup ? 1 : -1;
      return r.count('unitRetreating') > 0;
    }, 40, 'the retreat');
    expect(firstShot).toBe(1);
    expect(heli.activity).toBe('retreating');
    expect(heli.hp).toBeLessThan(heli.maxHp * 0.35);
    r.until(() => heli.hp === heli.maxHp, 30, 'repairs at the Workshop');
    expect(Math.hypot(heli.x - 10, heli.y - 30)).toBeLessThan(5);
  });

  it('skyward Spitters only appear where the player can fly', () => {
    const r = rig({ units: [{ unit: 'antSpitter', x: 40, y: 30, count: 6 }] });
    expect(r.units('antSpitter').some((u) => u.skyward)).toBe(false);
  });
});

describe('Sticker-Layer', () => {
  it('lays a limited number of pads that slow ground ants for a while', () => {
    const r = full({ units: [{ unit: 'stickerLayer', x: 20, y: 30 }] });
    const layer = one(r, 'stickerLayer');
    for (let k = 0; k < 4; k++) expect(r.sim.issue({ type: 'placePad', units: [layer.id], x: 24 + k * 4, y: 30, queue: k > 0 }).ok).toBe(true);
    expect(r.sim.issue({ type: 'placePad', units: [layer.id], x: 44, y: 30, queue: true })).toMatchObject({ ok: false, code: 'noCharges' });
    r.until(() => r.sim.state.pads.size === 4, 25, 'four pads');
    expect(layer.charges!.left).toBe(0);
    r.sim.issue({ type: 'move', units: [layer.id], x: 20, y: 50 });
    r.run(30);
    expect(layer.charges!.left).toBe(1);
  });

  it('a pad catches each ant once and is used up in the end', () => {
    const cross = (pad: boolean) => {
      const r = full({ units: [{ unit: 'stickerLayer', x: 28, y: 30 }], ants: { waves: [{ id: 'w', label: 'W', from: { x: 45, y: 30 }, units: { antSoldier: 1, antWinged: 1 }, target: { x: 10, y: 30 }, warning: 1 }] } });
      const layer = one(r, 'stickerLayer');
      if (pad) {
        r.sim.issue({ type: 'placePad', units: [layer.id], x: 30, y: 30 });
        r.until(() => r.sim.state.pads.size === 1, 10);
      }
      r.sim.issue({ type: 'move', units: [layer.id], x: 30, y: 55 });
      r.run(9);
      r.sim.script.startWave('w');
      r.until(() => r.units('antSoldier').length > 0 && r.units('antWinged').length > 0, 5);
      const ant = one(r, 'antSoldier'), wing = one(r, 'antWinged');
      let wingSlowed = false;
      const t = r.until(() => {
        wingSlowed ||= wing.slowed;
        return ant.x < 20;
      }, 40, 'the crossing');
      expect(wingSlowed).toBe(false);
      return { t, left: [...r.sim.state.pads.values()][0]?.left };
    };
    const free = cross(false), stuck = cross(true);
    expect(stuck.t).toBeGreaterThan(free.t + 1.2);
    expect(stuck.left).toBe(11);
  });
});

describe('Pop-Up Bot', () => {
  it('ignores a lone Forager, pops in a swarm, and is not counted as a loss', () => {
    const r = full({ units: [{ unit: 'popbot', x: 20, y: 20 }, { unit: 'antWorker', x: 24, y: 20, guard: { radius: 3 } }] });
    const bot = one(r, 'popbot');
    r.run(5);
    expect(gone(r, bot.id)).toBe(false);
    r.sim.script.spawnUnits([{ unit: 'antSoldier', x: 26, y: 22, count: 6 }]);
    r.until(() => gone(r, bot.id), 10, 'the burst');
    const foam = r.of('impact').find((e) => e.shot === 'foam')!;
    expect(foam.splash).toBe(3);
    const hurtAnts = r.units('antSoldier').filter((u) => u.hp < u.maxHp);
    expect(hurtAnts.length + r.of('unitDied').length).toBeGreaterThanOrEqual(3);
    expect(r.sim.state.stats.unitsLost).toBe(0);
  });

  it('can be set off by hand', () => {
    const r = full({ units: [{ unit: 'popbot', x: 20, y: 20 }, { unit: 'trooper', x: 21, y: 20 }] });
    const bot = one(r, 'popbot');
    expect(r.sim.issue({ type: 'burst', units: [bot.id] }).ok).toBe(true);
    r.run(0.1);
    expect(gone(r, bot.id)).toBe(true);
    expect(one(r, 'trooper').hp).toBe(80);
  });
});

describe('Nest Guard and Foam Mortar Cart', () => {
  const duel = (shooters: FixtureOptions['units']) => {
    const r = full({ units: [{ unit: 'antGuard', x: 40, y: 30, facing: Math.PI, guard: { radius: 3 } }, ...shooters!] });
    const guard = one(r, 'antGuard');
    const mine = r.sim.state.units;
    const ids = [...mine.values()].filter((u) => u.faction === 'player').map((u) => u.id);
    r.sim.issue({ type: 'attack', units: ids, target: guard.id });
    r.run(10);
    return { lost: guard.maxHp - Math.max(0, guard.hp), dead: gone(r, guard.id), moved: Math.hypot(guard.x - 40, guard.y - 30), deflected: r.count('deflected') };
  };

  it('shrugs off fire from the front and suffers from a pincer', () => {
    const front = duel([{ unit: 'trooper', x: 34, y: 30, count: 6 }]);
    const pincer = duel([{ unit: 'trooper', x: 34, y: 30, count: 3 }, { unit: 'trooper', x: 46, y: 30, count: 3 }]);
    expect(front.deflected).toBeGreaterThan(5);
    expect(front.lost).toBeLessThan(120);
    expect(pincer.lost).toBeGreaterThan(front.lost * 1.7);
    expect(front.moved).toBeLessThan(4);
  });

  it('indirect fire goes over the shield', () => {
    const tank = duel([{ unit: 'tank', x: 33, y: 30 }]);
    const mortar = duel([{ unit: 'mortar', x: 30, y: 30 }]);
    expect(mortar.deflected).toBe(0);
    expect(mortar.lost).toBeGreaterThan(tank.lost * 1.4);
  });

  it('the mortar cannot hit what is too close', () => {
    const r = full({ units: [{ unit: 'mortar', x: 20, y: 20 }, { unit: 'antSoldier', x: 21.6, y: 20 }] });
    r.sim.issue({ type: 'hold', units: [one(r, 'mortar').id] });
    r.run(6);
    expect(r.of('shot').some((s) => s.shot === 'foam')).toBe(false);
    expect(one(r, 'mortar').hp).toBeLessThan(170);
  });
});

describe('new defences', () => {
  it('a tower closes a row of barricades and sees farther than any other structure', () => {
    const r = full({
      map: { props: wall(30, 64, 28, 6) },
      buildings: [28, 29, 30, 32, 33].map((ty) => ({ building: 'barricade' as const, tx: 30, ty })),
      units: [{ unit: 'worker', x: 26, y: 31 }, { unit: 'antScout', x: 50, y: 31, patrol: [{ x: 10, y: 31 }] }],
    });
    r.sim.script.spawnBuildings([{ building: 'barracks', tx: 8, ty: 8 }]);
    expect(r.sim.issue({ type: 'build', units: [one(r, 'worker').id], building: 'tower', tx: 30, ty: 31 }).ok).toBe(true);
    r.until(() => building(r, 'tower').complete, 30, 'tower');
    expect(BUILDING_DEFS.tower.vision).toBeGreaterThan(Math.max(...Object.entries(BUILDING_DEFS).filter(([k]) => k !== 'tower').map(([, d]) => d.vision)));
    // No gap left on either side of it.
    const { nav } = r.sim.world;
    for (let y = 28; y < 34; y++) expect(nav.solid[y * nav.w + 30]).toBe(1);
  });

  it('a bunker holds a narrow passage against a swarm that overruns a Cap Gun Nest', () => {
    const hold = (type: 'bunker' | 'gunnest') => {
      const r = full({
        map: { props: wall(30, 64, 29, 5) },
        buildings: [{ building: type, tx: 28, ty: 30 }],
        ants: { waves: [{ id: 'w', label: 'Swarm', at: 1, warning: 1, from: { x: 55, y: 31 }, units: { antSoldier: 14 }, target: { x: 10, y: 31 } }] },
      });
      r.run(60);
      return { stands: r.of('buildingDestroyed').length === 0, killed: r.sim.state.stats.antsKilled, wide: new Set(r.of('shot').filter((s) => s.shot === 'mg').map((s) => s.target)).size };
    };
    const bunker = hold('bunker');
    expect(bunker.stands).toBe(true);
    expect(bunker.killed).toBe(14);
    expect(hold('gunnest').stands).toBe(false);
  });
});

describe('Tunneler', () => {
  const line = (o: FixtureOptions = {}) =>
    full({
      map: { props: wall(30, 64, 28, 6) },
      buildings: [{ building: 'hq', tx: 6, ty: 28 }, ...[28, 29, 30, 31, 32, 33].map((ty) => ({ building: 'barricade' as const, tx: 30, ty }))],
      ants: { waves: [{ id: 'dig', label: 'Diggers', at: 1, warning: 1, from: { x: 55, y: 30 }, units: { antTunneler: 1, antSoldier: 9 }, target: 'hq', tunnel: { dig: { x: 38, y: 31 }, exits: [{ x: 20, y: 31 }] } }] },
      ...o,
    });

  it('disturbs the soil first, then lets a small group out behind the line', () => {
    const r = line();
    r.until(() => r.count('soilDisturbed') > 0, 25, 'moving soil');
    const { eta } = r.of('soilDisturbed')[0];
    expect(eta).toBeGreaterThanOrEqual(6);
    expect(r.sim.state.digs).toHaveLength(1);
    expect(r.units().filter((u) => u.faction === 'ants')).toHaveLength(0);
    r.run(eta - 1);
    expect(r.count('tunnelOpened')).toBe(0);
    r.until(() => r.count('tunnelOpened') > 0, 3, 'the exit');
    r.run(9);
    const out = r.units().filter((u) => u.faction === 'ants');
    expect(out.length).toBe(TUNNEL_GROUP);
    expect(out.every((u) => u.x < 30)).toBe(true);
    // It falls in by itself soon after.
    r.until(() => r.count('tunnelClosed') > 0, 12, 'the collapse');
    expect(building(r, 'tunnel')).toBeUndefined();
    expect(r.of('tunnelClosed')[0].byPlayer).toBe(false);
  });

  it('closing the exit stops everybody who is still below', () => {
    const r = line({ units: [{ unit: 'dozer', x: 17, y: 36 }] });
    r.until(() => r.count('tunnelOpened') > 0, 40);
    const hole = building(r, 'tunnel');
    hole.hp = 20;
    r.sim.issue({ type: 'clear', units: [one(r, 'dozer').id], target: hole.id });
    r.until(() => r.count('tunnelClosed') > 0, 10, 'closing');
    expect(r.of('tunnelClosed')[0].byPlayer).toBe(true);
    const out = r.units().filter((u) => u.faction === 'ants').length;
    expect(out).toBeLessThan(TUNNEL_GROUP);
    for (const u of r.sim.world.unitList) if (u.faction === 'ants') r.sim.world.killUnit(u);
    r.run(1);
    expect(r.of('waveDefeated').map((e) => e.wave)).toEqual(['dig']);
  });

  it('killing the Tunneler on its way cancels the attack', () => {
    const r = line();
    r.until(() => r.units('antTunneler').length > 0, 5);
    r.sim.world.killUnit(r.sim.world.units.get(one(r, 'antTunneler').id)!);
    r.run(1);
    expect(r.count('waveDefeated')).toBe(1);
    r.run(20);
    expect(r.count('soilDisturbed')).toBe(0);
  });
});

describe('Ant Queen', () => {
  const court = () =>
    full({
      buildings: [{ building: 'nest', tx: 45, ty: 28, tag: 'nest' }],
      zones: [{ id: 'gate', label: 'Gate', x: 30, y: 30, radius: 6, capturable: true, captureTime: 3, owner: 'ants' }],
      units: [
        { unit: 'antQueen', x: 41, y: 30, auraUntilZone: 'gate' },
        { unit: 'antSoldier', x: 38, y: 30, guard: { radius: 2 } },
        { unit: 'antSoldier', x: 10, y: 10, guard: { radius: 2 } },
      ],
    });

  it('strengthens defenders near her until the gate is taken, then goes below', () => {
    const r = court();
    r.run(1);
    const [near, far] = r.units('antSoldier');
    expect(near.empowered).toBe(true);
    expect(far.empowered).toBe(false);
    near.hp = 20;
    r.run(4);
    expect(near.hp).toBeGreaterThan(28);
    r.sim.world.zones.get('gate')!.owner = 'player';
    r.sim.world.zones.get('gate')!.control = 1;
    r.run(1);
    expect(r.count('auraEnded')).toBe(1);
    expect(near.empowered).toBe(false);
    r.until(() => r.units('antQueen').length === 0, 25, 'the Queen leaving');
    expect(r.of('unitLeft').map((e) => e.unit)).toEqual(['antQueen']);
    expect(r.of('unitDied')).toEqual([]);
  });

  it('halves the punch of the attackers', () => {
    const taken = (queen: boolean) => {
      const r = full({
        units: [
          { unit: 'antSoldier', x: 30, y: 30, guard: { radius: 2 } },
          { unit: 'trooper', x: 26, y: 30 },
          ...(queen ? [{ unit: 'antQueen' as const, x: 38, y: 30 }] : []),
        ],
      });
      const t = r.sim.world.units.get(one(r, 'antSoldier').id)!;
      r.run(0.5);
      const before = t.hp;
      r.run(1.2);
      return before - t.hp;
    };
    expect(taken(true)).toBeLessThan(taken(false) * 0.8);
  });
});

describe('neutral colony', () => {
  it('neutral Foragers bring crumbs to their own nest, and hostile ants hunt them', () => {
    const r = full({
      buildings: [{ building: 'burrow', faction: 'neutral', tx: 28, ty: 28, tag: 'amber-nest' }],
      nodes: [{ node: 'crumbs', x: 38, y: 30, amount: 200 }],
      units: [{ unit: 'antWorker', faction: 'neutral', tag: 'amber', vulnerable: true, x: 32, y: 33, count: 4 }, { unit: 'trooper', x: 33, y: 26 }],
    });
    r.run(25);
    const amber = r.units('antWorker', 'neutral');
    expect(amber).toHaveLength(4);
    expect(r.of('resourceDelivered').filter((e) => e.resource === 'food').length).toBeGreaterThan(3);
    // Our own soldiers leave them alone.
    expect(r.count('shot')).toBe(0);
    expect(r.sim.issue({ type: 'attack', units: [one(r, 'trooper').id], target: amber[0].id }).ok).toBe(false);
    r.sim.script.spawnUnits([{ unit: 'antSoldier', x: 40, y: 34, count: 8 }]);
    r.until(() => r.units('antWorker', 'neutral').length < 4, 30, 'an attack on the Foragers');
  });

  it('allied ants patrol, fight hostile ants and go home in time', () => {
    const r = full({
      units: [
        { unit: 'antSoldier', faction: 'ally', x: 15, y: 30, count: 4, tag: 'help', patrol: [{ x: 25, y: 30 }, { x: 25, y: 40 }], leaveAfter: 30 },
        { unit: 'antScout', x: 30, y: 32, guard: { radius: 3 } },
      ],
    });
    r.until(() => r.of('unitDied').some((e) => e.unit === 'antScout'), 25, 'a victory of the helpers');
    r.until(() => r.of('unitLeft').length + r.of('unitDied').filter((e) => e.faction === 'ally').length === 4, 60, 'the way home');
    expect(r.of('unitLeft').length).toBeGreaterThan(0);
    expect(r.units('antSoldier')).toHaveLength(0);
  });
});

describe('determinism with the whole roster', () => {
  it('equal seeds give equal worlds', () => {
    const play = () => {
      const r = full({
        plastic: 4000,
        power: 1000,
        buildings: [
          { building: 'hq', tx: 6, ty: 28, upgrades: ['annex', 'mast'] },
          { building: 'power', tx: 12, ty: 20 },
          { building: 'workshop', tx: 8, ty: 38, upgrades: ['gearworks'] },
          { building: 'zapper', tx: 16, ty: 30, upgrades: ['skyZapper'] },
          { building: 'bunker', tx: 20, ty: 34 },
          { building: 'nest', tx: 54, ty: 28 },
        ],
        nodes: [{ node: 'toyCastle', x: 18, y: 14, amount: 600 }],
        units: [...FULL_ROSTER.map((unit, k) => ({ unit, x: 14 + (k % 5) * 2, y: 44 + Math.floor(k / 5) * 2.5 })), { unit: 'antQueen' as const, x: 51, y: 30 }],
        ants: {
          garrison: { antGuard: 1, antSpitter: 3 },
          waves: [
            { id: 'a', label: 'A', at: 4, from: { x: 52, y: 26 }, units: { antWinged: 5 }, target: 'gatherers' },
            { id: 'b', label: 'B', at: 6, from: { x: 52, y: 34 }, units: { antTunneler: 1, antSoldier: 5 }, target: 'hq', tunnel: { dig: { x: 40, y: 32 }, exits: [{ x: 16, y: 40 }, { x: 24, y: 20 }] } },
          ],
        },
      });
      const all = r.units(undefined, 'player').map((u) => u.id);
      r.sim.issue({ type: 'gather', units: all, node: [...r.sim.state.nodes.keys()][0] });
      r.run(12);
      r.sim.issue({ type: 'attackMove', units: r.units(undefined, 'player').map((u) => u.id), x: 44, y: 32 });
      r.run(40);
      expect(overlaps(r.sim)).toEqual([]);
      return hashState(r.sim);
    };
    expect(play()).toBe(play());
  });
});
