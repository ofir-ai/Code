import { describe, expect, it } from 'vitest';
import { createMissionRuntime } from '../../src/campaign/runtime';
import type { GameEvent } from '../../src/shared/events';
import type { FailDef, MissionDef, ObjectiveDef, TipDef, TriggerAction, TriggerCondition, ZoneDef } from '../../src/shared/mission';
import { FOG_VISIBLE } from '../../src/shared/types';
import { FakeSim, testMission } from './fakeSim';

const zone = (id: string, x: number, y: number, capturable = false, radius = 4): ZoneDef => ({ id, label: id, x, y, radius, capturable });
const never: ObjectiveDef = { id: 'never', kind: 'script', text: 'Never' };

function play(patch: Partial<MissionDef>) {
  const world = new FakeSim(testMission({ objectives: [never], ...patch }));
  const runtime = createMissionRuntime(world.mission, world.sim);
  const log: GameEvent[] = [];
  const run = (seconds = 0.05) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) log.push(...runtime.update(world.tick()));
  };
  const view = (id: string) => runtime.objectives.find((o) => o.id === id)!;
  return { world, runtime, log, run, view };
}

describe('objectives', () => {
  it('collect counts deliveries, and only those at the given zone or depot tag', () => {
    const { world, run, view } = play({
      zones: [zone('far', 30, 30, false, 6)],
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'hq', tx: 2, ty: 2 }, { building: 'depot', tx: 28, ty: 28, tag: 'second' }] },
      objectives: [
        { id: 'any', kind: 'collect', resource: 'plastic', amount: 100, text: 'a' },
        { id: 'zone', kind: 'collect', resource: 'plastic', amount: 50, zone: 'far', text: 'b' },
        { id: 'tag', kind: 'collect', resource: 'power', amount: 10, zone: 'second', text: 'c' },
      ],
    });
    const [hq, depot] = [...world.buildings.values()];
    world.deliver(hq, 60);
    run();
    expect(view('any').progress).toEqual({ current: 60, target: 100, unit: 'plastic' });
    expect(view('zone').progress!.current).toBe(0);
    world.deliver(depot, 50);
    world.deliver(depot, 10, 'power');
    run();
    expect([view('any').status, view('zone').status, view('tag').status]).toEqual(['complete', 'complete', 'complete']);
  });

  it('build counts finished player buildings in the zone, not the ones placed by the mission', () => {
    const { world, run, view } = play({
      zones: [zone('ridge', 30, 30, false, 5)],
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'depot', tx: 2, ty: 2 }] },
      triggers: [{ id: 't', when: { kind: 'time', at: 0 }, do: [{ kind: 'spawnBuildings', buildings: [{ building: 'depot', tx: 10, ty: 2 }] }] }],
      objectives: [
        { id: 'any', kind: 'build', building: 'depot', count: 2, text: 'a' },
        { id: 'ridge', kind: 'build', building: 'depot', count: 1, zone: 'ridge', text: 'b' },
      ],
    });
    run(0.1);
    expect(view('any').progress!.current).toBe(0);
    const first = world.playerBuilds({ building: 'depot', tx: 5, ty: 20 });
    run();
    expect(view('any').progress!.current).toBe(1);
    world.raze(first);
    run();
    expect(view('any').progress!.current).toBe(0);
    world.playerBuilds({ building: 'depot', tx: 28, ty: 28 });
    world.playerBuilds({ building: 'depot', tx: 5, ty: 28 });
    run();
    expect([view('any').status, view('ridge').status]).toEqual(['complete', 'complete']);
  });

  it('train counts trained units by type or all combat units', () => {
    const { world, run, view } = play({
      objectives: [
        { id: 'tank', kind: 'train', unit: 'tank', count: 1, text: 'a' },
        { id: 'army', kind: 'train', unit: 'combat', count: 3, text: 'b' },
      ],
    });
    world.unit({ unit: 'tank', x: 1, y: 1 }); // a gift is not training
    world.trains('worker');
    world.trains('trooper');
    world.trains('medic');
    run();
    expect(view('tank').progress!.current).toBe(0);
    expect(view('army').progress!.current).toBe(2);
    world.trains('tank');
    run();
    expect([view('tank').status, view('army').status]).toEqual(['complete', 'complete']);
  });

  it('destroy counts tagged buildings and marks only discovered ones', () => {
    const { world, run, view } = play({
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'burrow', tx: 5, ty: 5, tag: 'gate' }, { building: 'burrow', tx: 30, ty: 30, tag: 'gate' }] },
      objectives: [{ id: 'close', kind: 'destroy', tag: 'gate', count: 2, text: 'a' }],
    });
    const [a, b] = [...world.buildings.values()];
    world.hide(b.x, b.y);
    run(0.5);
    expect(view('close').markers).toEqual([{ x: a.x, y: a.y }]);
    world.fog.fill(FOG_VISIBLE);
    world.raze(a);
    run(0.5);
    expect(view('close').markers).toEqual([{ x: b.x, y: b.y }]);
    world.raze(b);
    run();
    expect(view('close').status).toBe('complete');
    expect(view('close').markers).toEqual([]);
  });

  it('defeatWaves accepts beaten waves and waves whose entrance was closed first', () => {
    const wave = { label: 'w', from: { x: 1, y: 1 }, units: {}, target: 'hq' as const };
    const { world, run, view } = play({
      ants: { waves: [{ id: 'one', ...wave }, { id: 'two', ...wave, requiresTag: 'gate' }] },
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'burrow', tx: 5, ty: 5, tag: 'gate' }] },
      objectives: [{ id: 'waves', kind: 'defeatWaves', waves: ['one', 'two'], text: 'a' }],
    });
    world.events.push({ type: 'waveDefeated', wave: 'one' });
    run();
    expect(view('waves').progress).toEqual({ current: 1, target: 2, unit: 'count' });
    world.raze([...world.buildings.values()][0]);
    run();
    expect(view('waves').status).toBe('complete');
  });

  it('survive runs from the moment the objective appears', () => {
    const { run, view, runtime } = play({
      objectives: [
        { id: 'first', kind: 'survive', seconds: 2, text: 'a' },
        { id: 'then', kind: 'survive', seconds: 3, after: ['first'], text: 'b' },
      ],
    });
    run(1.9);
    expect(view('first').status).toBe('active');
    expect(view('then').status).toBe('hidden');
    run(0.2);
    expect(view('first').status).toBe('complete');
    expect(view('then').status).toBe('active');
    run(2.7);
    expect(runtime.outcome).toBe('playing');
    run(0.3);
    expect(runtime.outcome).toBe('victory');
  });

  it('reach needs enough matching units inside at once', () => {
    const { world, run, view } = play({
      zones: [zone('hill', 20, 20)],
      objectives: [{ id: 'go', kind: 'reach', zone: 'hill', unit: 'combat', count: 2, text: 'a' }],
    });
    world.unit({ unit: 'worker', x: 20, y: 20 });
    const [a, b] = world.unit({ unit: 'trooper', x: 20, y: 20, count: 2 });
    b.x = 5;
    run();
    expect(view('go').progress!.current).toBe(1);
    a.x = 5;
    b.x = 20;
    run();
    expect(view('go').progress!.current).toBe(1);
    a.x = 21;
    run();
    expect(view('go').status).toBe('complete');
  });

  it('reach with a tag counts each arrival once and fails when too few are left', () => {
    const def: Partial<MissionDef> = {
      zones: [zone('home', 20, 20)],
      objectives: [{ id: 'home', kind: 'reach', zone: 'home', tag: 'lost', count: 2, text: 'Bring them home' }],
    };
    const good = play(def);
    const [a, b, c] = good.world.unit({ unit: 'worker', x: 5, y: 5, count: 3, tag: 'lost' });
    good.run();
    a.x = a.y = 20;
    good.run();
    a.x = 5;
    good.world.kill(c);
    good.run();
    expect(good.view('home').progress!.current).toBe(1);
    expect(good.runtime.outcome).toBe('playing');
    b.x = b.y = 20;
    good.run();
    expect(good.runtime.outcome).toBe('victory');

    const bad = play(def);
    const lost = bad.world.unit({ unit: 'worker', x: 5, y: 5, count: 2, tag: 'lost' });
    bad.run();
    bad.world.kill(lost[0]);
    bad.run();
    expect(bad.view('home').status).toBe('failed');
    expect(bad.runtime.outcome).toBe('defeat');
    expect(bad.runtime.reason).toContain('Bring them home');
  });

  it('escort counts arrivals, follows the trucks, and uses the matching defeat text', () => {
    const { world, run, view, runtime } = play({
      objectives: [{ id: 'convoy', kind: 'escort', tag: 'convoy', count: 2, text: 'a' }],
      fail: [{ kind: 'tagLost', tag: 'convoy', minAlive: 2, reason: 'The convoy is gone.' }],
    });
    const trucks = world.unit({ unit: 'truck', x: 5, y: 5, count: 3, tag: 'convoy', faction: 'ally' });
    trucks[2].x = 30;
    run(0.5);
    expect(view('convoy').markers).toHaveLength(2);
    trucks[0].x = trucks[1].x = 9;
    run(0.5);
    expect(view('convoy').markers[0].x).toBeCloseTo(9);
    // The simulation may take an arrived truck off the map; it stays counted.
    world.events.push({ type: 'convoyArrived', id: trucks[0].id, tag: 'convoy' });
    world.units.delete(trucks[0].id);
    run();
    world.kill(trucks[1]);
    run();
    expect(runtime.outcome).toBe('playing');
    world.kill(trucks[2]);
    run();
    expect(runtime.outcome).toBe('defeat');
    expect(runtime.reason).toBe('The convoy is gone.');
  });

  it('rescue shows the search hint first and real positions once discovered', () => {
    const { world, run, view } = play({
      objectives: [{ id: 'find', kind: 'rescue', tag: 'lost', count: 2, text: 'a', markers: [{ x: 33, y: 30 }] }],
    });
    const lost = world.unit({ unit: 'trooper', x: 30, y: 30, count: 2, tag: 'lost', stranded: true });
    world.hide(30, 30);
    run(0.5);
    expect(view('find').markers).toEqual([{ x: 33, y: 30 }]);
    world.fog.fill(FOG_VISIBLE);
    run(0.5);
    expect(view('find').markers).toEqual([{ x: 30, y: 30 }]);
    world.rescue(lost[0]);
    for (const u of lost) if (u.faction === 'player') u.x = u.y = 5;
    run(0.5);
    expect(view('find').markers).toEqual([{ x: 30, y: 30 }]); // the hint stays gone
    world.rescue(lost[1]);
    run();
    expect(view('find').status).toBe('complete');
  });

  it('hold adds up across interruptions, or restarts when strict', () => {
    const { world, run, view } = play({
      zones: [zone('a', 10, 10, true), zone('b', 30, 30, true)],
      objectives: [
        { id: 'sum', kind: 'hold', zones: ['a', 'b'], seconds: 4, text: 'a' },
        { id: 'strict', kind: 'hold', zones: ['a', 'b'], seconds: 4, strict: true, text: 'b' },
      ],
    });
    const own = (id: string, owner: 'player' | 'ants') => (world.zones.get(id)!.owner = owner);
    own('a', 'player');
    run(1);
    expect(view('sum').progress!.current).toBe(0);
    own('b', 'player');
    run(3);
    own('b', 'ants');
    run(1);
    own('b', 'player');
    run(1.1);
    expect(view('sum').status).toBe('complete');
    expect(view('strict').status).toBe('active');
    run(3);
    expect(view('strict').status).toBe('complete');
  });

  it('hold on a plain zone needs player units and no ants inside', () => {
    const { world, run, view } = play({
      zones: [zone('a', 10, 10)],
      objectives: [{ id: 'h', kind: 'hold', zones: ['a'], seconds: 2, text: 'a' }],
    });
    world.unit({ unit: 'trooper', x: 10, y: 10 });
    const [ant] = world.unit({ unit: 'antSoldier', x: 11, y: 10 });
    run(1);
    expect(view('h').progress!.current).toBe(0);
    world.kill(ant);
    run(2.1);
    expect(view('h').status).toBe('complete');
  });

  it('capture needs every zone at once and marks the open ones', () => {
    const { world, run, view } = play({
      zones: [zone('a', 10, 10, true), zone('b', 30, 30, true)],
      objectives: [{ id: 'c', kind: 'capture', zones: ['a', 'b'], text: 'a' }],
    });
    world.zones.get('a')!.owner = 'player';
    run(0.5);
    expect(view('c').progress!.current).toBe(1);
    expect(view('c').markers).toEqual([{ x: 30, y: 30 }]);
    world.zones.get('b')!.owner = 'player';
    run();
    expect(view('c').status).toBe('complete');
  });

  it('script objectives complete through an action, and optional ones do not block victory', () => {
    const { run, runtime, view, log } = play({
      objectives: [
        { id: 's', kind: 'script', text: 'a' },
        { id: 'extra', kind: 'survive', seconds: 999, optional: true, text: 'b' },
      ],
      triggers: [{ id: 't', when: { kind: 'time', at: 1 }, do: [{ kind: 'completeObjective', id: 's' }] }],
    });
    run(0.9);
    expect(runtime.outcome).toBe('playing');
    run(0.2);
    expect(view('s').status).toBe('complete');
    expect(view('extra').status).toBe('active');
    expect(runtime.outcome).toBe('victory');
    expect(log.filter((e) => e.type === 'outcome')).toHaveLength(1);
  });

  it('a failed optional objective does not lose the mission', () => {
    const { world, run, runtime, log } = play({
      objectives: [never, { id: 'o', kind: 'rescue', tag: 'x', count: 1, optional: true, text: 'a' }],
    });
    const [u] = world.unit({ unit: 'trooper', x: 3, y: 3, tag: 'x', stranded: true });
    run();
    world.kill(u);
    run();
    expect(log).toContainEqual({ type: 'objectiveFailed', id: 'o' });
    expect(runtime.outcome).toBe('playing');
  });

  it('upgrade counts what the player fitted, not what the mission placed', () => {
    const { world, run, view } = play({
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'hq', tx: 2, ty: 2, upgrades: ['annex'] }, { building: 'zapper', tx: 10, ty: 2 }] },
      objectives: [never, { id: 'a', kind: 'upgrade', upgrade: 'annex', count: 1, text: 'a' }, { id: 'sky', kind: 'upgrade', upgrade: 'skyZapper', count: 1, text: 'b' }],
    });
    run();
    expect(view('a').progress!.current).toBe(0);
    world.fits([...world.buildings.values()][1], 'skyZapper');
    run();
    expect(view('sky').status).toBe('complete');
    expect(view('a').status).toBe('active');
  });

  it('protect counts crumbs the neutral Foragers bring home and fails when too few are left', () => {
    const set = {
      start: { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [{ unit: 'antWorker' as const, x: 9, y: 9, count: 3, faction: 'neutral' as const, tag: 'amber', vulnerable: true }], nodes: [], buildings: [{ building: 'burrow' as const, faction: 'neutral' as const, tx: 2, ty: 2 }] },
      objectives: [never, { id: 'p', kind: 'protect', tag: 'amber', food: 9, minAlive: 2, optional: true, text: 'a' }] as ObjectiveDef[],
      triggers: [{ id: 't', when: { kind: 'objectiveFailed' as const, id: 'p' }, do: [{ kind: 'message' as const, speaker: 'scout' as const, text: 'Lost.' }] }],
    };
    const bring = (g: ReturnType<typeof play>, amount: number) => {
      const nest = [...g.world.buildings.values()][0], [ant] = [...g.world.units.values()];
      g.world.events.push({ type: 'resourceDelivered', worker: ant.id, faction: 'ants', depot: nest.id, resource: 'food', amount, x: 0, y: 0 });
      g.run();
    };
    const won = play(set);
    bring(won, 6);
    expect(won.view('p').progress).toEqual({ current: 6, target: 9, unit: 'count' });
    expect(won.view('p').markers).toHaveLength(1);
    bring(won, 6);
    expect(won.view('p').status).toBe('complete');
    const lost = play(set);
    lost.world.kill([...lost.world.units.values()][0]);
    lost.run();
    expect(lost.view('p').status).toBe('active');
    lost.world.kill([...lost.world.units.values()][0]);
    lost.run();
    expect(lost.view('p').status).toBe('failed');
    expect(lost.log.filter((e) => e.type === 'message')).toHaveLength(1);
    expect(lost.runtime.outcome).toBe('playing');
  });

  it('a helicopter over the place is not a unit in the place', () => {
    const { world, run, view } = play({
      zones: [zone('far', 30, 30)],
      objectives: [never, { id: 'r', kind: 'reach', zone: 'far', count: 1, text: 'a' }, { id: 'h', kind: 'hold', zones: ['far'], seconds: 1, text: 'b' }],
    });
    world.unit({ unit: 'helicopter', x: 30, y: 30 });
    run(2);
    expect([view('r').status, view('h').status]).toEqual(['active', 'active']);
    world.unit({ unit: 'trooper', x: 30, y: 30 });
    run(2);
    expect([view('r').status, view('h').status]).toEqual(['complete', 'complete']);
  });

  it('reports progress events for counted goals but not for every second of a timer', () => {
    const { world, run, log } = play({
      objectives: [
        { id: 'n', kind: 'train', unit: 'trooper', count: 3, text: 'a' },
        { id: 't', kind: 'survive', seconds: 60, text: 'b' },
      ],
    });
    run(3);
    world.trains('trooper');
    run(1);
    expect(log.filter((e) => e.type === 'objectiveProgress')).toEqual([{ type: 'objectiveProgress', id: 'n' }]);
  });
});

describe('defeat rules', () => {
  const base = (fail: FailDef, extra: Partial<MissionDef> = {}) => play({ fail: [fail], ...extra });
  const hqStart = { plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [], buildings: [{ building: 'hq' as const, tx: 2, ty: 2, tag: 'main' }] };

  it('noHq fires when the last Command Post falls, but not before `after`', () => {
    const now = base({ kind: 'noHq', reason: 'HQ lost.' }, { start: hqStart });
    now.run(1);
    expect(now.runtime.outcome).toBe('playing');
    now.world.raze([...now.world.buildings.values()][0]);
    now.run();
    expect([now.runtime.outcome, now.runtime.reason]).toEqual(['defeat', 'HQ lost.']);

    const later = base({ kind: 'noHq', after: 5, reason: 'x' }, { start: hqStart });
    later.world.raze([...later.world.buildings.values()][0]);
    later.run(4);
    expect(later.runtime.outcome).toBe('playing');
    later.run(1.1);
    expect(later.runtime.outcome).toBe('defeat');
  });

  it('noHq never fires in a mission that has no Command Post', () => {
    const g = base({ kind: 'noHq', reason: 'x' });
    g.run(2);
    expect(g.runtime.outcome).toBe('playing');
  });

  it('tagLost fires when too few are alive, and waits until they exist', () => {
    const g = base({ kind: 'tagLost', tag: 'vip', minAlive: 2, reason: 'x' });
    g.run(1);
    expect(g.runtime.outcome).toBe('playing');
    const vips = g.world.unit({ unit: 'trooper', x: 1, y: 1, count: 3, tag: 'vip' });
    g.run();
    g.world.kill(vips[0]);
    g.run();
    expect(g.runtime.outcome).toBe('playing');
    g.world.kill(vips[1]);
    g.run();
    expect(g.runtime.outcome).toBe('defeat');
  });

  it('tagLost no longer applies once the units were delivered', () => {
    const g = play({
      zones: [zone('home', 20, 20)],
      objectives: [never, { id: 'home', kind: 'reach', zone: 'home', tag: 'vip', count: 2, text: 'a' }],
      fail: [{ kind: 'tagLost', tag: 'vip', minAlive: 2, reason: 'x' }],
    });
    const [a, b] = g.world.unit({ unit: 'worker', x: 20, y: 20, count: 2, tag: 'vip' });
    g.run();
    expect(g.view('home').status).toBe('complete');
    g.world.kill(a);
    g.world.kill(b);
    g.run(1);
    expect(g.runtime.outcome).toBe('playing');
  });

  it('noUnits fires with an empty field, unless recruits are on the way', () => {
    const g = base({ kind: 'noUnits', reason: 'x' }, { start: hqStart });
    const [u] = g.world.unit({ unit: 'trooper', x: 1, y: 1 });
    g.run();
    const hq = [...g.world.buildings.values()][0];
    hq.queue.push({ unit: 'worker', progress: 0.5, blocked: false });
    g.world.kill(u);
    g.run();
    expect(g.runtime.outcome).toBe('playing');
    hq.queue.length = 0;
    g.run();
    expect(g.runtime.outcome).toBe('defeat');
  });

  it('buildingLost and timeout', () => {
    const lost = base({ kind: 'buildingLost', tag: 'main', reason: 'x' }, { start: hqStart });
    lost.world.raze([...lost.world.buildings.values()][0]);
    lost.run();
    expect(lost.runtime.outcome).toBe('defeat');
    const late = base({ kind: 'timeout', seconds: 2, reason: 'x' });
    late.run(1.9);
    expect(late.runtime.outcome).toBe('playing');
    late.run(0.2);
    expect(late.runtime.outcome).toBe('defeat');
  });

  it('zoneLost needs one zone in ant hands for the whole time without a break', () => {
    const g = base({ kind: 'zoneLost', zones: ['a', 'b'], seconds: 3, reason: 'x' }, { zones: [zone('a', 9, 9, true), zone('b', 20, 20, true)] });
    const a = g.world.zones.get('a')!;
    g.run(4);
    a.owner = 'ants';
    g.run(2);
    a.owner = 'player';
    g.run(0.5);
    a.owner = 'ants';
    g.run(2);
    expect(g.runtime.outcome).toBe('playing');
    g.run(1.2);
    expect(g.runtime.outcome).toBe('defeat');
  });

  it('victory wins a tie, and nothing after the end changes it', () => {
    const g = play({
      start: hqStart,
      objectives: [{ id: 's', kind: 'survive', seconds: 1, text: 'a' }],
      fail: [{ kind: 'noHq', reason: 'x' }],
    });
    g.run(0.95);
    g.world.raze([...g.world.buildings.values()][0]);
    g.run(0.05);
    expect(g.runtime.outcome).toBe('victory');
    const events = g.log.length;
    g.run(3);
    expect(g.runtime.outcome).toBe('victory');
    expect(g.log).toHaveLength(events);
  });
});

describe('triggers', () => {
  const zones = [zone('z', 20, 20, true)];
  const start = {
    plastic: 0, power: 0, camera: { x: 0, y: 0 }, units: [], nodes: [],
    buildings: [{ building: 'mound' as const, tx: 30, ty: 30, tag: 'plug' }, { building: 'mound' as const, tx: 30, ty: 5, tag: 'plug' }],
  };
  const fired = (g: ReturnType<typeof play>) => g.log.filter((e) => e.type === 'message').length;
  const watch = (when: TriggerCondition, extra: Partial<MissionDef> = {}) =>
    play({ zones, start, triggers: [{ id: 't', when, do: [{ kind: 'message', speaker: 'scout', text: 'Hi.' }] }], ...extra });

  it('time', () => {
    const g = watch({ kind: 'time', at: 2 });
    g.run(1.9);
    expect(fired(g)).toBe(0);
    g.run(3);
    expect(fired(g)).toBe(1); // once only
    expect(g.log).toContainEqual({ type: 'message', speaker: 'Corporal Dash', text: 'Hi.', tone: 'info' });
  });

  it('objective with delay', () => {
    const g = watch({ kind: 'objective', id: 'o', delay: 2 }, { objectives: [never, { id: 'o', kind: 'survive', seconds: 1, text: 'a' }] });
    g.run(2.8);
    expect(fired(g)).toBe(0);
    g.run(0.4);
    expect(fired(g)).toBe(1);
  });

  it('zoneEntered by side and tag', () => {
    const g = watch({ kind: 'zoneEntered', zone: 'z', by: 'ally', tag: 'relief' });
    g.world.unit({ unit: 'trooper', x: 20, y: 20 });
    g.world.unit({ unit: 'trooper', x: 20, y: 20, faction: 'ally' });
    g.run(0.2);
    expect(fired(g)).toBe(0);
    g.world.unit({ unit: 'trooper', x: 20, y: 20, faction: 'ally', tag: 'relief' });
    g.run(0.2);
    expect(fired(g)).toBe(1);
  });

  it('zoneOwner', () => {
    const g = watch({ kind: 'zoneOwner', zone: 'z', owner: 'player' });
    g.run(0.2);
    expect(fired(g)).toBe(0);
    g.world.zones.get('z')!.owner = 'player';
    g.run(0.2);
    expect(fired(g)).toBe(1);
  });

  it('destroyed waits for everything with the tag', () => {
    const g = watch({ kind: 'destroyed', tag: 'plug' });
    const [a, b] = [...g.world.buildings.values()];
    g.world.raze(a);
    g.run(0.2);
    expect(fired(g)).toBe(0);
    g.world.raze(b);
    g.run(0.2);
    expect(fired(g)).toBe(1);
  });

  it('waveDefeated, rescued and plasticDelivered', () => {
    const wave = { id: 'w', label: 'w', from: { x: 1, y: 1 }, units: {}, target: 'hq' as const };
    const a = watch({ kind: 'waveDefeated', wave: 'w' }, { ants: { waves: [wave] } });
    a.world.events.push({ type: 'waveDefeated', wave: 'w' });
    a.run();
    expect(fired(a)).toBe(1);
    const b = watch({ kind: 'rescued', tag: 'r' });
    const [u] = b.world.unit({ unit: 'worker', x: 1, y: 1, tag: 'r', stranded: true });
    b.run();
    expect(fired(b)).toBe(0);
    b.world.rescue(u);
    b.run();
    expect(fired(b)).toBe(1);
    const c = watch({ kind: 'plasticDelivered', amount: 50 });
    c.world.state.economy.plasticDelivered = 49;
    c.run();
    expect(fired(c)).toBe(0);
    c.world.state.economy.plasticDelivered = 50;
    c.run();
    expect(fired(c)).toBe(1);
  });

  it('all remembers what already happened; any needs one part', () => {
    const parts: TriggerCondition[] = [{ kind: 'zoneEntered', zone: 'z' }, { kind: 'time', at: 2 }];
    const all = watch({ kind: 'all', of: parts });
    const [u] = all.world.unit({ unit: 'trooper', x: 20, y: 20 });
    all.run(0.2);
    u.x = 1;
    all.run(1);
    expect(fired(all)).toBe(0);
    all.run(1);
    expect(fired(all)).toBe(1);
    const any = watch({ kind: 'any', of: parts });
    any.run(1.9);
    expect(fired(any)).toBe(0);
    any.run(0.2);
    expect(fired(any)).toBe(1);
  });

  it('performs every action', () => {
    const actions: TriggerAction[] = [
      { kind: 'message', speaker: 'command', text: 'Hold.', tone: 'warning' },
      { kind: 'spawnUnits', units: [{ unit: 'trooper', x: 3, y: 3, count: 2, tag: 'relief', faction: 'ally' }] },
      { kind: 'spawnBuildings', buildings: [{ building: 'depot', tx: 5, ty: 5 }] },
      { kind: 'startWave', wave: 'w' },
      { kind: 'grant', plastic: 100 },
      { kind: 'reveal', x: 1, y: 2, radius: 3, seconds: 4 },
      { kind: 'ping', x: 1, y: 2, tone: 'warning', moveCamera: true },
      { kind: 'water', level: -0.2, seconds: 60 },
      { kind: 'convertTag', tag: 'relief', faction: 'player' },
      { kind: 'zoneVisible', zone: 'z', visible: false },
      { kind: 'completeObjective', id: 'never' },
    ];
    const g = play({ zones, triggers: [{ id: 't', when: { kind: 'time', at: 0 }, do: actions }] });
    g.run();
    expect(g.world.calls.map(([name]) => name)).toEqual(['spawnUnits', 'spawnBuildings', 'startWave', 'grant', 'reveal', 'setWater', 'convertTag', 'setZoneVisible']);
    expect(g.world.calls).toContainEqual(['grant', 100, 0]);
    expect(g.world.calls).toContainEqual(['setWater', -0.2, 60]);
    expect([...g.world.units.values()].map((u) => u.faction)).toEqual(['player', 'player']);
    expect(g.log).toContainEqual({ type: 'message', speaker: 'Colonel Resin', text: 'Hold.', tone: 'warning' });
    expect(g.log).toContainEqual({ type: 'ping', x: 1, y: 2, tone: 'warning', moveCamera: true });
    expect(g.runtime.outcome).toBe('victory');
  });
});

describe('tips', () => {
  const tips: TipDef[] = [
    { id: 'pan', text: 'Pan', keys: ['W'], until: { kind: 'uiEvent', event: 'cameraPanned' } },
    { id: 'zoom', text: 'Zoom', until: { kind: 'uiEvent', event: 'cameraZoomed' } },
    { id: 'wait', text: 'Wait', until: { kind: 'seconds', seconds: 2 } },
    { id: 'late', text: 'Late', when: { kind: 'time', at: 10 }, until: { kind: 'plasticDelivered', amount: 5 } },
  ];

  it('shows one at a time, skips lessons already done, and waits for conditions', () => {
    const g = play({ tips });
    g.run();
    expect(g.runtime.tip).toEqual({ id: 'pan', text: 'Pan', keys: ['W'] });
    g.runtime.uiEvent('cameraZoomed'); // done before it was asked
    g.runtime.uiEvent('cameraPanned');
    g.run();
    expect(g.runtime.tip).toBeNull();
    g.run(1);
    expect(g.runtime.tip?.id).toBe('wait');
    g.run(2);
    expect(g.runtime.tip).toBeNull();
    g.run(8);
    expect(g.runtime.tip?.id).toBe('late');
    g.world.state.economy.plasticDelivered = 5;
    g.run();
    expect(g.runtime.tip).toBeNull();
  });

  it('can be dismissed for good', () => {
    const g = play({ tips: tips.slice(0, 1) });
    g.run();
    g.runtime.dismissTip();
    g.run(3);
    expect(g.runtime.tip).toBeNull();
  });
});

describe('night missions', () => {
  const hazard = (progress: number) => ({
    id: 'mower', kind: 'mower' as const, label: 'The mower', x: 5, y: 5, prevX: 5, prevY: 5, facing: 0, prevFacing: 0, width: 8, length: 8,
    phase: 'running' as const, eta: 0, progress, path: [{ x: 5, y: 5 }, { x: 30, y: 5 }], escorted: true,
  });
  const woke = (id: number, tag: string) => ({ type: 'antWoke' as const, id, unit: 'antSoldier' as const, tag, x: 9, y: 9 });

  it('quiet fails when a sleeper wakes early, and wins once the other goal is done', () => {
    const goals: ObjectiveDef[] = [
      { id: 'out', kind: 'reach', zone: 'door', count: 1, text: 'Out' },
      { id: 'hush', kind: 'quiet', tag: 'sleepers', until: 'out', optional: true, text: 'Hush' },
    ];
    const loud = play({ zones: [zone('door', 30, 30)], objectives: [...goals, never] });
    loud.world.events.push(woke(1, 'elsewhere'));
    loud.run();
    expect(loud.view('hush').status).toBe('active');
    loud.world.events.push(woke(2, 'sleepers'));
    loud.run();
    expect(loud.view('hush').status).toBe('failed');
    expect(loud.runtime.outcome).toBe('playing');

    const silent = play({ zones: [zone('door', 30, 30)], objectives: [...goals, never] });
    silent.world.unit({ unit: 'trooper', x: 30, y: 30 });
    silent.run(0.1);
    expect(silent.view('hush').status).toBe('complete');
    silent.world.events.push(woke(3, 'sleepers'));
    silent.run();
    expect(silent.view('hush').status).toBe('complete');
  });

  it('crush counts ants under the mower, not our own losses or rubble', () => {
    const { world, run, view } = play({ objectives: [{ id: 'mow', kind: 'crush', count: 2, text: 'a' }, never] });
    world.events.push({ type: 'crushed', unit: 'antSoldier', faction: 'ants', x: 1, y: 1 }, { type: 'crushed', unit: 'trooper', faction: 'player', x: 1, y: 1 }, { type: 'crushed', unit: null, faction: 'ants', x: 1, y: 1 });
    run();
    expect(view('mow').progress).toEqual({ current: 1, target: 2, unit: 'count' });
    world.events.push({ type: 'crushed', unit: 'antMajor', faction: 'ants', x: 1, y: 1 });
    run();
    expect(view('mow').status).toBe('complete');
  });

  it('drive shows percent and is done only when the machine arrives', () => {
    const { world, run, view } = play({
      objectives: [{ id: 'drive', kind: 'drive', hazard: 'mower', text: 'a' }, never],
      triggers: [{ id: 'half', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.5 }, do: [{ kind: 'ambient', lighting: 'dawn', seconds: 40 }] }],
    });
    world.state.hazards.push(hazard(0.36));
    run();
    expect(view('drive').progress).toEqual({ current: 36, target: 100, unit: 'percent' });
    expect(world.calls.some(([name]) => name === 'setAmbient')).toBe(false);
    world.state.hazards[0] = hazard(1);
    run();
    expect(view('drive').progress!.current).toBe(99);
    expect(world.calls.filter(([name]) => name === 'setAmbient')).toHaveLength(1);
    world.events.push({ type: 'hazardDone', hazard: 'mower', x: 30, y: 5 });
    run();
    expect(view('drive').status).toBe('complete');
  });

  it('a timeout after an objective starts counting only then', () => {
    const { world, runtime, run } = play({
      zones: [zone('lamp', 30, 30)],
      objectives: [{ id: 'lamp', kind: 'reach', zone: 'lamp', count: 1, text: 'a' }, never],
      fail: [{ kind: 'timeout', seconds: 3, after: 'lamp', reason: 'Too late.' }],
    });
    run(6);
    expect(runtime.outcome).toBe('playing');
    world.unit({ unit: 'trooper', x: 30, y: 30 });
    run(2);
    expect(runtime.outcome).toBe('playing');
    run(1.5);
    expect(runtime.outcome).toBe('defeat');
  });
});
