import { describe, expect, it } from 'vitest';
import { carefulLimit, createProgressStore, parseSave, type KeyValueStorage } from '../../src/campaign/progress';
import { CAMPAIGNS, campaignInfo, campaignOf, missionNumber } from '../../src/shared/campaign';
import { DEFAULT_SETTINGS, SAVE_KEY } from '../../src/shared/save';

const MISSION_COUNT = campaignInfo('ants').count;

class FakeStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, v);
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}

const win = { time: 300, par: 400, unitsLost: 2 };

describe('campaign progress', () => {
  it('starts with only mission 1 unlocked', () => {
    const p = createProgressStore(new FakeStorage());
    expect(Array.from({ length: MISSION_COUNT }, (_, i) => p.isUnlocked(i + 1))).toEqual([true, ...Array(MISSION_COUNT - 1).fill(false)]);
    expect(p.isUnlocked(0)).toBe(false);
    expect(p.isUnlocked(1.5)).toBe(false);
  });

  it('winning mission N unlocks N+1 and only N+1, for every mission', () => {
    const p = createProgressStore(new FakeStorage());
    for (let n = 1; n <= MISSION_COUNT; n++) {
      expect(p.isUnlocked(n)).toBe(true);
      if (n < MISSION_COUNT) expect(p.isUnlocked(n + 1)).toBe(false);
      const { unlocked } = p.recordVictory(n, win);
      expect(unlocked).toBe(n < MISSION_COUNT ? n + 1 : null);
      for (let k = 1; k <= MISSION_COUNT; k++) expect(p.isUnlocked(k)).toBe(k <= Math.min(MISSION_COUNT, n + 1));
      expect(p.data.campaignComplete).toBe(n === MISSION_COUNT);
    }
  });

  it('keeps the two campaigns apart', () => {
    const storage = new FakeStorage();
    const p = createProgressStore(storage);
    expect(p.data.campaign).toBe('tan');
    const [tan, ants] = CAMPAIGNS;
    expect([p.isUnlocked(tan.first), p.isUnlocked(tan.first + 1), p.isUnlocked(ants.first)]).toEqual([true, false, true]);
    for (let n = tan.first; n < tan.first + tan.count; n++) {
      expect(p.recordVictory(n, win).unlocked).toBe(n < tan.first + tan.count - 1 ? n + 1 : null);
      expect(p.isComplete('tan')).toBe(n === tan.first + tan.count - 1);
    }
    expect([p.unlockedIn('tan'), p.unlockedIn('ants'), p.isComplete('ants')]).toEqual([tan.first + tan.count - 1, ants.first, false]);
    // No mission lies between or behind them.
    for (const id of [ants.count + 1, tan.first - 1, tan.first + tan.count]) expect(p.isUnlocked(id)).toBe(false);
    p.choose('ants');
    const q = createProgressStore(storage);
    expect(q.data).toEqual(p.data);
    expect([q.data.campaign, q.isComplete('tan')]).toEqual(['ants', true]);
    q.reset();
    expect([q.unlockedIn('tan'), q.isComplete('tan')]).toEqual([tan.first, false]);
  });

  it('numbers the missions of each campaign from 1', () => {
    expect([1, 25, 31, 42].map((id) => [campaignOf(id)?.id, missionNumber(id)])).toEqual([['ants', 1], ['ants', 25], ['tan', 1], ['tan', 12]]);
    expect([0, 26, 30, 43].map(campaignOf)).toEqual([null, null, null, null]);
  });

  it('an attempt or a defeat unlocks nothing', () => {
    const p = createProgressStore(new FakeStorage());
    p.recordAttempt(1);
    p.recordAttempt(1);
    expect(p.data.unlocked).toBe(1);
    expect(p.data.missions[1]).toEqual({ completed: false, bestTime: null, medals: 0, attempts: 2 });
  });

  it('replaying an old mission neither re-locks nor skips', () => {
    const p = createProgressStore(new FakeStorage());
    for (let n = 1; n <= 5; n++) p.recordVictory(n, win);
    expect(p.recordVictory(2, win).unlocked).toBeNull();
    expect(p.data.unlocked).toBe(6);
  });

  it('ignores a win reported for a locked mission', () => {
    const p = createProgressStore(new FakeStorage());
    expect(p.recordVictory(9, win)).toEqual({ medals: 0, unlocked: null });
    expect(p.data.unlocked).toBe(1);
    expect(p.data.missions[9]).toBeUndefined();
  });

  it('awards medals and keeps the best result of all runs', () => {
    const p = createProgressStore(new FakeStorage());
    const limit = carefulLimit(1);
    expect(p.recordVictory(1, { time: 500, par: 400, unitsLost: limit + 1 }).medals).toBe(1);
    expect(p.recordVictory(1, { time: 400, par: 400, unitsLost: limit + 1 }).medals).toBe(2);
    expect(p.recordVictory(1, { time: 390, par: 400, unitsLost: limit }).medals).toBe(3);
    expect(p.recordVictory(1, { time: 900, par: 400, unitsLost: 99 }).medals).toBe(1);
    expect(p.data.missions[1]).toMatchObject({ medals: 3, bestTime: 390 });
  });

  it('loads old volume defaults and keeps saved audio levels in range', () => {
    const storage = new FakeStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, settings: { difficulty: 'easy' } }));
    const a = createProgressStore(storage);
    expect(a.data.settings).toMatchObject({ ...DEFAULT_SETTINGS, difficulty: 'easy' });
    a.updateSettings({ muted: true, masterVolume: 3, musicVolume: -1, voiceVolume: 0.31, ambientVolume: 0, effectVolume: 0.8 });
    expect(createProgressStore(storage).data.settings).toMatchObject({
      muted: true, masterVolume: 1, musicVolume: 0, voiceVolume: 0.31, ambientVolume: 0, effectVolume: 0.8,
    });
  });

  it('survives a reload', () => {
    const storage = new FakeStorage();
    const a = createProgressStore(storage);
    a.recordAttempt(1);
    a.recordVictory(1, win);
    a.recordAttempt(2);
    a.updateSettings({ difficulty: 'hard', cameraSpeed: 1.5 });
    const b = createProgressStore(storage);
    expect(b.data).toEqual(a.data);
    expect(b.isUnlocked(2)).toBe(true);
    expect(b.isUnlocked(3)).toBe(false);
    expect(b.data.settings).toMatchObject({ difficulty: 'hard', cameraSpeed: 1.5 });
  });

  it('reset clears progress, keeps settings, and is saved', () => {
    const storage = new FakeStorage();
    const p = createProgressStore(storage);
    p.updateSettings({ showTips: false });
    p.recordVictory(1, win);
    p.reset();
    for (const q of [p, createProgressStore(storage)]) {
      expect(q.data.unlocked).toBe(1);
      expect(q.data.missions).toEqual({});
      expect(q.data.settings.showTips).toBe(false);
    }
  });

  it.each(['', 'not json', '[]', 'null', '42', '{"version":2}', '{"version":1,"unlocked":"many","missions":[1,2]}'])(
    'falls back to a fresh campaign for a damaged save: %j',
    (text) => {
      const storage = new FakeStorage();
      storage.setItem(SAVE_KEY, text);
      const p = createProgressStore(storage);
      expect(p.data.unlocked).toBe(1);
      expect(p.data.settings).toEqual(DEFAULT_SETTINGS);
      expect(p.recordVictory(1, win).unlocked).toBe(2);
    },
  );

  it('repairs invalid fields and keeps the valid ones', () => {
    const d = parseSave(
      JSON.stringify({
        version: 1,
        unlocked: 400,
        missions: { 1: { completed: true, bestTime: -5, medals: 77, attempts: 3 }, 2: 'x', 99: { completed: true } },
        campaignComplete: true,
        settings: { difficulty: 'impossible', cameraSpeed: 'fast', edgeScroll: false },
      }),
    );
    expect(d.unlocked).toBe(MISSION_COUNT);
    expect(d.missions).toEqual({ 1: { completed: true, bestTime: null, medals: 3, attempts: 3 } });
    expect(d.campaignComplete).toBe(false);
    expect(d.settings).toEqual({ ...DEFAULT_SETTINGS, edgeScroll: false });
  });

  it('loads an older save and ignores settings that no longer exist', () => {
    const storage = new FakeStorage();
    storage.setItem(SAVE_KEY, '{"version":1,"unlocked":3,"missions":{"1":{"completed":true,"bestTime":200,"medals":2,"attempts":1}},"settings":{"showTips":false,"retiredSetting":0.5}}');
    const p = createProgressStore(storage);
    expect(p.data.unlocked).toBe(3);
    expect(p.data.settings).toEqual({ ...DEFAULT_SETTINGS, showTips: false });
    expect([p.unlockedIn('ants'), p.unlockedIn('tan')]).toEqual([3, 31]);
    p.recordAttempt(3);
    expect(storage.getItem(SAVE_KEY)).not.toContain('retiredSetting');
  });

  it('works in memory when storage throws or is missing', () => {
    const broken: KeyValueStorage = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota');
      },
      removeItem() {
        throw new Error('denied');
      },
    };
    for (const storage of [broken, null]) {
      const p = createProgressStore(storage);
      p.updateSettings({ quality: 'low' });
      expect(p.recordVictory(1, win).unlocked).toBe(2);
      expect(p.data.settings.quality).toBe('low');
    }
  });
});
