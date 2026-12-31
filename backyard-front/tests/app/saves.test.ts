import { describe, expect, it } from 'vitest';
import { AUTOSAVE, Playback, capture, createSaveStore, missionOf } from '../../src/app/saves';
import { createSession } from '../../src/app/session';
import { readSetup } from '../../src/campaign/battles';
import { createBattleStore } from '../../src/campaign/battles/store';
import { MISSIONS } from '../../src/campaign/missions';
import type { KeyValueStorage } from '../../src/campaign/progress';
import type { Play, SaveInfo, SavedGame } from '../../src/shared/play';
import { hashState } from '../../src/sim';
import { createBot } from '../campaign/bots';

class FakeStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  room = Infinity;
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (v.length > this.room) throw new Error('quota');
    this.items.set(k, v);
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}

const view = { x: 12, y: 34, span: 22, groups: [[], [3, 4], []] };

/** Lets a bot play for a while, then saves through the store and plays the result back. */
function roundTrip(play: SaveInfo['play'], minutes: number, difficulty: 'easy' | 'normal' | 'hard' = 'normal') {
  const session = createSession(missionOf(play)!, { seed: 77, difficulty });
  const bot = play.kind === 'battle' ? null : createBot(session);
  const act = (k: number) => {
    if (bot) bot.update();
    else if (k % 40 === 0) {
      const men = [...session.state.units.values()].filter((u) => u.faction === 'player');
      const spot = { x: 20 + ((k * 7) % 50), y: 20 + ((k * 3) % 40) };
      session.issue({ type: 'attackMove', units: men.filter((u) => u.type !== 'worker').map((u) => u.id), ...spot });
      const hq = [...session.state.buildings.values()].find((b) => b.type === 'hq' && b.faction === 'player')!;
      session.issue({ type: 'train', building: hq.id, unit: 'worker' });
    }
    if (k % 500 === 9) session.runtime.dismissTip();
    if (k % 300 === 5) session.runtime.uiEvent('cameraPanned');
  };
  const run = (from: number, to: number) => {
    for (let k = from; k < to && session.runtime.outcome === 'playing'; k++) {
      act(k);
      session.tick();
    }
  };
  run(0, minutes * 1200);
  // Orders given after the last tick belong to the save too.
  const someone = [...session.state.units.values()].find((u) => u.faction === 'player')!;
  session.issue({ type: 'move', units: [someone.id], x: someone.x + 2, y: someone.y });
  const store = createSaveStore(new FakeStorage());
  expect(store.write(capture('one', play, session, view, 1000))).toBe(true);
  const game = store.read('one')!;
  const back = new Playback(game, missionOf(game.play)!);
  while (!back.advance(50)) expect(back.progress).toBeLessThanOrEqual(1);
  return { session, game, back };
}

describe('saved games', () => {
  const cases: [string, Play & SaveInfo['play'], number, 'easy' | 'normal' | 'hard'][] = [
    ['mission 1, with its tips', { kind: 'campaign', mission: 1 }, 2, 'easy'],
    ['mission 9', { kind: 'campaign', mission: 9 }, 5, 'hard'],
    ['mission 22, with mines and a column', { kind: 'campaign', mission: 22 }, 4, 'normal'],
    ['mission 24, with the vacuum', { kind: 'campaign', mission: 24 }, 3, 'normal'],
    ['a battle', { kind: 'battle', setup: { field: 'croquet', level: 'normal', stock: 'rich', ants: 'many' } }, 4, 'normal'],
    ['the Million Battle', { kind: 'million' }, 4, 'hard'],
  ];
  it.each(cases)('bring back %s exactly', (_name, play, minutes, difficulty) => {
    const { session, game, back } = roundTrip(play, minutes, difficulty);
    expect(back.matches()).toBe(true);
    expect(game.view).toEqual(view);
    expect(back.session.log).toEqual(session.log);
    expect(back.session.runtime.objectives).toEqual(session.runtime.objectives);
    expect(back.session.runtime.tip).toEqual(session.runtime.tip);
    // And both go on in the same way.
    for (let k = 0; k < 600; k++) {
      session.tick();
      back.session.tick();
    }
    expect(hashState(back.session.sim)).toBe(hashState(session.sim));
  }, 30_000);

  it('keep an order as it was given', () => {
    const play = { kind: 'campaign', mission: 1 } as const;
    const session = createSession(MISSIONS[0], { seed: 5 });
    const [a, b] = [...session.state.units.values()].filter((u) => u.faction === 'player');
    const units = [a.id];
    session.issue({ type: 'move', units, x: a.x + 4, y: a.y });
    units.push(b.id);
    for (let k = 0; k < 200; k++) session.tick();
    const back = new Playback(capture('one', play, session, view, 1), MISSIONS[0]);
    while (!back.advance(50));
    expect(back.matches()).toBe(true);
  });

  it('notice when the rules have changed', () => {
    const { game } = roundTrip({ kind: 'campaign', mission: 1 }, 0.5);
    const other = MISSIONS[0];
    const back = new Playback(game, { ...other, start: { ...other.start, plastic: other.start.plastic + 5 } });
    while (!back.advance(50));
    expect(back.matches()).toBe(false);
  });

  it('are listed newest first, replaced, removed, and refused when there is no room', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage);
    const session = createSession(MISSIONS[0]);
    const save = (id: string, at: number) => store.write(capture(id, { kind: 'campaign', mission: 1 }, session, view, at));
    expect(store.list()).toEqual([]);
    save('a', 1);
    save(AUTOSAVE, 3);
    save('b', 2);
    expect(store.list().map((s) => [s.id, s.auto])).toEqual([[AUTOSAVE, true], ['b', false], ['a', false]]);
    save('a', 9);
    expect(store.list().map((s) => s.id)).toEqual(['a', AUTOSAVE, 'b']);
    store.remove('b');
    expect(store.read('b')).toBeNull();
    expect(store.list()).toHaveLength(2);
    storage.room = 10;
    expect(save('c', 10)).toBe(false);
    expect(store.list()).toHaveLength(2);
  });

  it('roll back both new and overwritten saves if only the index exceeds quota', () => {
    const storage = new FakeStorage();
    const store = createSaveStore(storage);
    const session = createSession(MISSIONS[0]);
    const save = (id: string, at: number) => store.write(capture(id, { kind: 'campaign', mission: 1 }, session, view, at));
    expect(save('a', 1)).toBe(true);
    const write = storage.setItem.bind(storage);
    storage.setItem = (key, value) => {
      if (key === 'backyard-front.games.v1') throw new Error('quota');
      write(key, value);
    };
    expect(save('a', 2)).toBe(false);
    expect(store.read('a')?.savedAt).toBe(1);
    expect(save('b', 3)).toBe(false);
    expect(store.read('b')).toBeNull();
    expect(store.list().map(s => s.id)).toEqual(['a']);
  });

  it('survive nonsense in the storage and no storage at all', () => {
    const storage = new FakeStorage();
    storage.items.set('backyard-front.games.v1', '[{"id":"x"},{"id":"y","savedAt":1,"time":2,"difficulty":"normal","play":{"kind":"campaign","mission":999}},7]');
    storage.items.set('backyard-front.game.x', '{"id":');
    const store = createSaveStore(storage);
    expect(store.list()).toEqual([]);
    expect(store.read('x')).toBeNull();
    const none = createSaveStore(null);
    expect(none.list()).toEqual([]);
    expect(none.write({} as SavedGame)).toBe(false);
    none.remove('x');
  });
});

describe('battle records', () => {
  it('keep the last choice and the best time for each field and commander', () => {
    const storage = new FakeStorage();
    const a = createBattleStore(storage);
    const setup = { field: 'kitchen', level: 'hard', stock: 'lean', ants: 'few' } as const;
    a.remember(setup);
    expect(a.recordVictory(setup, 700)).toBe(true);
    expect(a.recordVictory(setup, 800)).toBe(false);
    const b = createBattleStore(storage);
    expect(b.last).toEqual(setup);
    expect(b.best('kitchen', 'hard')).toBe(700);
    expect(b.best('kitchen', 'easy')).toBeNull();
    storage.items.set('backyard-front.battles.v1', '{"last":{"field":"moon"},"times":{"kitchen/hard":"fast"}}');
    const c = createBattleStore(storage);
    expect(c.last.field).toBe('croquet');
    expect(c.best('kitchen', 'hard')).toBeNull();
  });

  it('have a place for the Million Battle, on every difficulty', () => {
    const storage = new FakeStorage();
    const a = createBattleStore(storage);
    const before = a.last;
    expect(a.recordVictory({ field: 'million', level: 'normal' }, 900)).toBe(true);
    expect(a.recordVictory({ field: 'million', level: 'easy' }, 950)).toBe(true);
    expect(a.recordVictory({ field: 'million', level: 'normal' }, 901)).toBe(false);
    const b = createBattleStore(storage);
    expect((['easy', 'normal', 'hard'] as const).map((level) => b.best('million', level))).toEqual([950, 900, null]);
    // It is not one of the fields of the battle menu.
    expect(b.last).toEqual(before);
    expect(readSetup({ field: 'million' }).field).toBe('croquet');
  });
});
