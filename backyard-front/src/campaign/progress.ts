import {
  DEFAULT_SETTINGS,
  SAVE_KEY,
  type MissionRecord,
  type ProgressStore,
  type SaveData,
  type Settings,
} from '../shared/save';
import { CAMPAIGNS, campaignInfo, campaignOf, lastMission, missionNumber, type CampaignId } from '../shared/campaign';

/** The part of `Storage` the campaign needs; tests pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Losing at most this many units earns the "careful" medal. */
export const carefulLimit = (mission: number): number =>
  campaignOf(mission)?.id === 'tan' ? 8 + 2 * missionNumber(mission) : 4 + mission;

export interface MedalSet {
  won: boolean;
  swift: boolean;
  careful: boolean;
}

/** One medal for the win, one for beating par time, one for low losses. */
export function medalsFor(mission: number, result: { time: number; par: number; unitsLost: number }): MedalSet {
  return { won: true, swift: result.time <= result.par, careful: result.unitsLost <= carefulLimit(mission) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  isFiniteNumber(v) ? Math.max(min, Math.min(max, Math.floor(v))) : fallback;

/** Copies the settings the game knows; anything else in an older save is dropped. */
function readSettings(raw: unknown): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  if (!isObject(raw)) return s;
  const oneOf = <T extends string>(v: unknown, options: readonly T[], d: T) => (options.includes(v as T) ? (v as T) : d);
  s.difficulty = oneOf(raw.difficulty, ['easy', 'normal', 'hard'], s.difficulty);
  if (isFiniteNumber(raw.cameraSpeed)) s.cameraSpeed = Math.max(0.5, Math.min(2, raw.cameraSpeed));
  if (typeof raw.edgeScroll === 'boolean') s.edgeScroll = raw.edgeScroll;
  if (typeof raw.showTips === 'boolean') s.showTips = raw.showTips;
  if (typeof raw.muted === 'boolean') s.muted = raw.muted;
  if (typeof raw.fullscreen === 'boolean') s.fullscreen = raw.fullscreen;
  for (const key of ['masterVolume', 'musicVolume', 'voiceVolume', 'effectVolume', 'ambientVolume'] as const) {
    if (isFiniteNumber(raw[key])) s[key] = Math.max(0, Math.min(1, raw[key]));
  }
  s.quality = oneOf(raw.quality, ['low', 'high'], s.quality);
  s.healthBars = oneOf(raw.healthBars, ['always', 'damaged'], s.healthBars);
  return s;
}

function readMission(raw: unknown): MissionRecord | null {
  if (!isObject(raw)) return null;
  const completed = raw.completed === true;
  return {
    completed,
    bestTime: completed && isFiniteNumber(raw.bestTime) && raw.bestTime > 0 ? raw.bestTime : null,
    medals: completed ? clampInt(raw.medals, 1, 3, 1) : 0,
    attempts: clampInt(raw.attempts, 0, 1e6, 0),
  };
}

const freshData = (settings: Settings = { ...DEFAULT_SETTINGS }): SaveData => ({
  version: 1,
  campaign: 'tan',
  unlocked: campaignInfo('ants').first,
  campaignComplete: false,
  tanUnlocked: campaignInfo('tan').first,
  tanComplete: false,
  missions: {},
  settings,
});

/** The two fields in which a campaign keeps its place. */
const PLACE = {
  ants: { unlocked: 'unlocked', complete: 'campaignComplete' },
  tan: { unlocked: 'tanUnlocked', complete: 'tanComplete' },
} as const satisfies Record<CampaignId, { unlocked: keyof SaveData; complete: keyof SaveData }>;

/** Turns whatever was stored into a valid save; unusable parts fall back to defaults. */
export function parseSave(text: string | null): SaveData {
  if (!text) return freshData();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return freshData();
  }
  if (!isObject(raw) || raw.version !== 1) return freshData(isObject(raw) ? readSettings(raw.settings) : undefined);
  const data = freshData(readSettings(raw.settings));
  if (raw.campaign === 'ants') data.campaign = 'ants';
  for (const c of CAMPAIGNS) {
    const { unlocked, complete } = PLACE[c.id];
    const last = lastMission(c);
    data[unlocked] = clampInt(raw[unlocked], c.first, last, c.first);
    for (let id = c.first; id <= last && isObject(raw.missions); id++) {
      const record = readMission(raw.missions[id]);
      if (!record) continue;
      data.missions[id] = record;
      if (record.completed) data[unlocked] = Math.max(data[unlocked], Math.min(last, id + 1));
    }
    data[complete] = data.missions[last]?.completed === true;
  }
  return data;
}

/** Null where the browser keeps nothing for this page. */
export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // blocked by privacy settings
  }
}

/**
 * Campaign progress and settings. Saved on every change; when storage is
 * unavailable the campaign still works, it just lasts for this visit.
 * `first` changes the settings of somebody who plays for the first time.
 */
export function createProgressStore(storage: KeyValueStorage | null = browserStorage(), first: Partial<Settings> = {}): ProgressStore {
  let stored: string | null = null;
  try {
    stored = storage?.getItem(SAVE_KEY) ?? null;
  } catch {
    stored = null;
  }
  const data = parseSave(stored);
  if (!stored) Object.assign(data.settings, first);

  const save = () => {
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Full or blocked: keep going in memory.
    }
  };
  const record = (id: number): MissionRecord =>
    (data.missions[id] ??= { completed: false, bestTime: null, medals: 0, attempts: 0 });
  const unlockedIn = (campaign: CampaignId) => data[PLACE[campaign].unlocked];
  const isUnlocked = (id: number) => {
    const c = campaignOf(id);
    return Number.isInteger(id) && !!c && id <= unlockedIn(c.id);
  };

  return {
    data,
    isUnlocked,
    unlockedIn,
    isComplete: (campaign) => data[PLACE[campaign].complete],
    choose(campaign) {
      if (data.campaign === campaign) return;
      data.campaign = campaign;
      save();
    },
    recordAttempt(id) {
      if (!isUnlocked(id)) return;
      record(id).attempts++;
      save();
    },
    recordVictory(id, result) {
      if (!isUnlocked(id)) return { medals: 0, unlocked: null };
      const earned = medalsFor(id, result);
      const medals = 1 + Number(earned.swift) + Number(earned.careful);
      const r = record(id);
      r.completed = true;
      r.medals = Math.max(r.medals, medals);
      r.bestTime = r.bestTime === null ? result.time : Math.min(r.bestTime, result.time);
      const c = campaignOf(id)!;
      const place = PLACE[c.id];
      let unlocked: number | null = null;
      if (id === lastMission(c)) data[place.complete] = true;
      else if (id === data[place.unlocked]) unlocked = data[place.unlocked] = id + 1;
      save();
      return { medals, unlocked };
    },
    updateSettings(patch) {
      Object.assign(data.settings, readSettings({ ...data.settings, ...patch }));
      save();
    },
    /** Clears both campaigns; settings are kept. */
    reset() {
      Object.assign(data, freshData(data.settings));
      save();
    },
  };
}
