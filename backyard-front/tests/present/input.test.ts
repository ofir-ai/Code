import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../../src/campaign/missions';
import { createSession } from '../../src/app/session';
import { BUILDING_DEFS, PLAYER_BUILD_MENU, SUPPORTS, SUPPORT_DEFS, UNIT_DEFS, UPGRADES, UPGRADE_DEFS } from '../../src/shared/catalog';
import { CAMERA_KEYS, ORDER_KEYS, atHand, buttonForKey, commandCard } from '../../src/present/input/card';
import { contextOrders, lineTiles, snapFootprint } from '../../src/present/input/orders';
import { Selection, boxSelect, capsuleDistance, idleWorkers, nextIdleWorker, normalizeBox } from '../../src/present/input/selection';
import { stillBuilding, stillUnit } from '../../src/present/still';
import type { NodeState, SimState } from '../../src/shared/types';

const world = (units = [stillUnit({ type: 'trooper', x: 1, y: 1 })], buildings = [stillBuilding('hq', 10, 10)]): SimState =>
  ({ units: new Map(units.map((u) => [u.id, u])), buildings: new Map(buildings.map((b) => [b.id, b])), nodes: new Map(), zones: new Map() }) as unknown as SimState;
const plasticNode = (): NodeState => ({ kind: 'node', id: 9001, type: 'toyTruck', resource: 'plastic', x: 5, y: 5, radius: 1, amount: 10, maxAmount: 10, tag: null });

describe('hotkeys', () => {
  const orders = Object.values(ORDER_KEYS);

  it('never claims a camera key', () => {
    const build = PLAYER_BUILD_MENU.map((b) => BUILDING_DEFS[b].hotkey!);
    const train = Object.values(UNIT_DEFS).flatMap((d) => d.hotkey ?? []);
    for (const k of [...orders, ...build, ...train]) expect(CAMERA_KEYS as readonly string[]).not.toContain(k);
  });

  it('is unambiguous inside every card', () => {
    expect(new Set(orders).size).toBe(orders.length);
    const build = PLAYER_BUILD_MENU.map((b) => BUILDING_DEFS[b].hotkey);
    expect(new Set(build).size).toBe(build.length);
    for (const b of PLAYER_BUILD_MENU) {
      const keys = BUILDING_DEFS[b].trains.map((u) => UNIT_DEFS[u].hotkey);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.every(Boolean)).toBe(true);
    }
  });

  it('gives training, upgrades and support calls of one building different keys', () => {
    for (const b of PLAYER_BUILD_MENU) {
      const taken = new Map<string, string>();
      const claim = (key: string, what: string) => {
        expect(taken.get(key) ?? what, `${BUILDING_DEFS[b].name}: ${key}`).toBe(what);
        taken.set(key, what);
      };
      for (const u of BUILDING_DEFS[b].trains) claim(UNIT_DEFS[u].hotkey!, u);
      // Stages of one building may share a key, because only one of them is on offer at a time.
      for (const id of UPGRADES) if (UPGRADE_DEFS[id].building === b) claim(UPGRADE_DEFS[id].hotkey, UPGRADE_DEFS[id].requiresUpgrade && UPGRADE_DEFS[UPGRADE_DEFS[id].requiresUpgrade!].building === b ? UPGRADE_DEFS[id].requiresUpgrade! : id);
      if (b === 'hq') for (const s of SUPPORTS) claim(SUPPORT_DEFS[s].hotkey, s);
      expect(taken.has(ORDER_KEYS.demolish)).toBe(false);
    }
  });
});

describe('command card on every mission', () => {
  it.each(MISSIONS.map((m) => [m.id, m] as const))('mission %i offers exactly what its rules allow', (_id, mission) => {
    const session = createSession(mission);
    const selection = new Selection();
    const worker = [...session.state.units.values()].find((u) => u.type === 'worker' && u.faction === 'player');
    if (worker) {
      selection.set([worker.id]);
      const build = commandCard(session, selection, 'build').filter((b) => b.cmd.startsWith('build:'));
      expect(build.map((b) => b.cmd.slice(6)).sort()).toEqual(PLAYER_BUILD_MENU.filter((b) => mission.rules.buildings.includes(b)).sort());
      for (const b of build) expect(b.enabled || !!b.reason).toBe(true);
    }
    const hq = [...session.state.buildings.values()].find((b) => b.type === 'hq' && b.faction === 'player');
    if (hq) {
      selection.set([hq.id]);
      const card = commandCard(session, selection, 'main');
      expect(card.some((b) => b.cmd === 'train:worker')).toBe(mission.rules.units.includes('worker'));
      expect(card.at(-1)!.cmd).toBe('demolish');
    }
  });

  it('shows upgrades one stage at a time and refits as a choice', () => {
    const session = createSession(MISSIONS[19]);
    const { sim, state } = session;
    const selection = new Selection();
    const offers = (id: number) => {
      selection.set([id]);
      return commandCard(session, selection, 'main').filter((b) => b.cmd.startsWith('upgrade:')).map((b) => b.cmd.slice(8));
    };
    const hq = [...state.buildings.values()].find((b) => b.type === 'hq')!;
    expect(offers(hq.id)).toEqual(['annex']);
    const [fitted, zapper, chosen] = sim.script.spawnBuildings([
      { building: 'hq', tx: 6, ty: 40, upgrades: ['annex'] },
      { building: 'zapper', tx: 14, ty: 40 },
      { building: 'zapper', tx: 18, ty: 40, upgrades: ['skyZapper'] },
    ]);
    expect(offers(fitted)).toEqual(['mast']);
    expect(offers(zapper).sort()).toEqual(['arcCoil', 'skyZapper']);
    expect(offers(chosen)).toEqual([]);
  });

  it('shows a phone the few buttons that matter, and leaves the others to More', () => {
    const session = createSession(MISSIONS[19]);
    const { sim, state } = session;
    const selection = new Selection();
    const near = (...units: ('trooper' | 'worker' | 'medic' | 'dozer' | 'stickerLayer' | 'popbot')[]) => {
      selection.set(sim.script.spawnUnits(units.map((unit, i) => ({ unit, x: 18 + i, y: 60 }))));
      return atHand(commandCard(session, selection, 'main')).map((b) => b.cmd);
    };
    expect(near('trooper')).toEqual(['attackMove', 'stop']);
    expect(near('trooper', 'medic')).toEqual(['attackMove', 'stop']);
    expect(near('medic')).toEqual(['stop']);
    expect(near('worker')).toEqual(['build', 'stop']);
    expect(near('dozer')).toContain('clear');
    expect(near('stickerLayer', 'trooper')).toEqual(['placePad', 'attackMove', 'stop']);
    expect(near('popbot')).toContain('burst');
    // A building offers what it makes. Taking it apart is never one slip away while there is anything else.
    for (const b of state.buildings.values()) {
      if (b.faction !== 'player') continue;
      selection.set([b.id]);
      const card = commandCard(session, selection, 'main');
      const shown = atHand(card);
      expect(shown.length).toBeLessThanOrEqual(4);
      if (card.length > 1) expect(shown.some((c) => c.cmd === 'demolish')).toBe(false);
      else expect(shown).toEqual(card);
    }
    expect(atHand([])).toEqual([]);
  });

  it('gives work vehicles their own orders', () => {
    const session = createSession(MISSIONS[19]);
    const selection = new Selection();
    const orders = (unit: 'dozer' | 'stickerLayer' | 'popbot' | 'trooper') => {
      selection.set(session.sim.script.spawnUnits([{ unit, x: 18, y: 60 }]));
      return commandCard(session, selection, 'main');
    };
    expect(orders('dozer').map((b) => b.cmd)).toEqual(expect.arrayContaining(['build', 'clear']));
    expect(orders('stickerLayer').find((b) => b.cmd === 'placePad')).toMatchObject({ enabled: true, badge: `${UNIT_DEFS.stickerLayer.pads!.max}` });
    expect(orders('popbot').some((b) => b.cmd === 'burst')).toBe(true);
    expect(orders('trooper').some((b) => ['build', 'clear', 'placePad', 'burst'].includes(b.cmd))).toBe(false);
  });

  it('maps key codes to buttons', () => {
    const session = createSession(MISSIONS[0]);
    const selection = new Selection();
    selection.set([[...session.state.units.values()].find((u) => u.type === 'trooper')!.id]);
    const card = commandCard(session, selection, 'main');
    expect(buttonForKey(card, 'KeyF')?.cmd).toBe('attackMove');
    expect(buttonForKey(card, 'KeyX')?.cmd).toBe('stop');
    expect(buttonForKey(card, 'KeyB')).toBeNull(); // soldiers cannot build
    expect(buttonForKey(card, 'KeyW')).toBeNull();
  });
});

describe('selection', () => {
  it('box select prefers units over buildings and ignores ants', () => {
    const t = stillUnit({ type: 'trooper', x: 1, y: 1 });
    const a = stillUnit({ type: 'antSoldier', x: 1.2, y: 1 });
    const hq = stillBuilding('hq', 0, 0);
    const state = world([t, a], [hq]);
    const project = (e: { x: number; y: number }) => ({ x: e.x * 10, y: e.y * 10 });
    expect(boxSelect(state, normalizeBox(40, 40, 0, 0), project)).toEqual([t.id]);
    expect(boxSelect(state, normalizeBox(15, 15, 40, 40), project)).toEqual([hq.id]);
    expect(boxSelect(state, normalizeBox(100, 100, 140, 140), project)).toEqual([]);
  });

  it('Shift adds, then removes; foreign entities replace the selection', () => {
    const [a, b] = [stillUnit({ type: 'trooper', x: 0, y: 0 }), stillUnit({ type: 'medic', x: 1, y: 0 })];
    const enemy = stillUnit({ type: 'antScout', x: 2, y: 0 });
    const state = world([a, b, enemy]);
    const s = new Selection();
    s.add(state, [a.id]);
    s.add(state, [b.id]);
    expect(s.ids).toEqual([a.id, b.id]);
    s.add(state, [a.id]);
    expect(s.ids).toEqual([b.id]);
    s.add(state, [enemy.id]);
    expect(s.ids).toEqual([enemy.id]);
  });

  it('prunes the dead from the selection and from groups', () => {
    const [a, b] = [stillUnit({ type: 'trooper', x: 0, y: 0 }), stillUnit({ type: 'trooper', x: 1, y: 0 })];
    const state = world([a, b]);
    const s = new Selection();
    s.set([a.id, b.id]);
    s.assign(3);
    (state.units as Map<number, unknown>).delete(a.id);
    s.prune(state);
    expect(s.ids).toEqual([b.id]);
    expect(s.groups[3]).toEqual([b.id]);
    expect(s.groupOf(b.id)).toBe(3);
  });

  it('cycles idle workers and wraps around', () => {
    const w = [0, 1, 2].map((x) => stillUnit({ type: 'worker', x, y: 0 }));
    w[1].activity = 'gathering';
    const state = world(w);
    expect(idleWorkers(state).map((u) => u.id)).toEqual([w[0].id, w[2].id]);
    expect(nextIdleWorker(state, null)?.id).toBe(w[0].id);
    expect(nextIdleWorker(state, w[0].id)?.id).toBe(w[2].id);
    expect(nextIdleWorker(state, w[2].id)?.id).toBe(w[0].id);
  });

  it('measures clicks against an upright figure', () => {
    const foot = { x: 0, y: 100 };
    const head = { x: 0, y: 60 };
    expect(capsuleDistance(5, 80, foot, head)).toBe(5);
    expect(capsuleDistance(0, 50, foot, head)).toBe(10);
  });
});

describe('context orders', () => {
  const trooper = stillUnit({ type: 'trooper', x: 0, y: 0 });
  const worker = stillUnit({ type: 'worker', x: 0, y: 0 });
  const medic = stillUnit({ type: 'medic', x: 0, y: 0 });
  const kinds = (o: ReturnType<typeof contextOrders>) => o.map((x) => x.command.type);

  it('moves on open ground', () => expect(kinds(contextOrders([trooper, worker], null, null, 3, 4, false))).toEqual(['move']));
  it('sends workers to gather and soldiers along', () => expect(kinds(contextOrders([trooper, worker], null, plasticNode(), 5, 5, false))).toEqual(['gather', 'move']));
  it('attacks ants; medics follow', () => {
    const ant = stillUnit({ type: 'antSoldier', x: 5, y: 5 });
    expect(kinds(contextOrders([trooper, medic], null, ant, 5, 5, false))).toEqual(['attack', 'follow']);
  });
  it('repairs damaged and continues unfinished buildings', () => {
    const b = stillBuilding('depot', 5, 5);
    b.hp -= 10;
    expect(kinds(contextOrders([worker], null, b, 6, 6, false))).toEqual(['repair']);
    b.hp = b.maxHp;
    b.complete = false;
    expect(kinds(contextOrders([worker], null, b, 6, 6, false))).toEqual(['repair']);
  });
  it('sends a Toy Dozer at dirt and soldiers at whatever hides behind it', () => {
    const dozer = stillUnit({ type: 'dozer', x: 0, y: 0 });
    const mound = stillBuilding('mound', 5, 5);
    mound.faction = 'ants';
    expect(kinds(contextOrders([dozer], null, mound, 6, 6, false))).toEqual(['clear']);
    expect(kinds(contextOrders([dozer, trooper], null, mound, 6, 6, false))).toEqual(['clear', 'attack']);
  });
  it('sends only those who can shoot that high at a flying ant', () => {
    const wing = stillUnit({ type: 'antWinged', x: 5, y: 5 });
    const mortar = stillUnit({ type: 'mortar', x: 0, y: 0 });
    const track = stillUnit({ type: 'halftrack', x: 0, y: 0 });
    const [attack, follow] = contextOrders([mortar, track], null, wing, 5, 5, false);
    expect(attack.command).toMatchObject({ type: 'attack', units: [track.id] });
    expect(follow.command).toMatchObject({ type: 'follow', units: [mortar.id] });
  });
  it('lets a Patch-Up Buggy mend vehicles and finished structures only', () => {
    const buggy = stillUnit({ type: 'buggy', x: 0, y: 0 });
    const tank = stillUnit({ type: 'tank', x: 4, y: 4 });
    tank.hp -= 30;
    expect(kinds(contextOrders([buggy], null, tank, 4, 4, false))).toEqual(['repair']);
    const site = stillBuilding('tower', 5, 5);
    site.complete = false;
    expect(kinds(contextOrders([buggy], null, site, 6, 6, false))).toEqual(['move']);
  });
  it('returns cargo to a depot', () => {
    const w = stillUnit({ type: 'worker', x: 0, y: 0 });
    w.carrying = { resource: 'plastic', amount: 6 };
    expect(kinds(contextOrders([w], null, stillBuilding('depot', 5, 5), 6, 6, false))).toEqual(['returnCargo']);
  });
  it('sets a rally point, on a resource too', () => {
    const hq = stillBuilding('hq', 5, 5);
    expect(contextOrders([], hq, plasticNode(), 1, 2, false)[0].command).toMatchObject({ type: 'setRally', target: 9001 });
  });
  it('never orders a unit to follow itself', () => expect(contextOrders([trooper], null, trooper, 0, 0, false)).toEqual([]));
});

describe('placement', () => {
  it('centres the footprint on the cursor', () => {
    expect(snapFootprint(10.5, 10.5, 1)).toEqual({ tx: 10, ty: 10 });
    expect(snapFootprint(10, 10, 4)).toEqual({ tx: 8, ty: 8 });
  });
  it('draws straight barricade lines in any direction', () => {
    expect(lineTiles(5, 5, 8, 6)).toEqual([5, 6, 7, 8].map((tx) => ({ tx, ty: 5 })));
    expect(lineTiles(5, 5, 4, 2)).toEqual([5, 4, 3, 2].map((ty) => ({ tx: 5, ty })));
    expect(lineTiles(0, 0, 500, 0, 24)).toHaveLength(24);
  });
});
