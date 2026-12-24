import type { Difficulty } from './mission';

export const MISSION_COUNT = 15;
export const SAVE_KEY = 'backyard-front.save.v1';

export interface MissionRecord {
  completed: boolean;
  /** Best victory time in seconds. */
  bestTime: number | null;
  /** 1 = won, +1 par time, +1 low losses (rules live in src/campaign). */
  medals: number;
  attempts: number;
}

export interface Settings {
  difficulty: Difficulty;
  masterVolume: number; // 0..1
  effectsVolume: number;
  ambienceVolume: number;
  edgeScroll: boolean;
  /** Tiles per second multiplier, 0.5..2 */
  cameraSpeed: number;
  showTips: boolean;
  quality: 'low' | 'high';
  /** Always show health bars, or only for hurt/selected units. */
  healthBars: 'always' | 'damaged';
}

export interface SaveData {
  version: 1;
  /** Highest unlocked mission id, 1..15. */
  unlocked: number;
  missions: Record<number, MissionRecord>;
  campaignComplete: boolean;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'normal',
  masterVolume: 0.8,
  effectsVolume: 0.8,
  ambienceVolume: 0.5,
  edgeScroll: true,
  cameraSpeed: 1,
  showTips: true,
  quality: 'high',
  healthBars: 'damaged',
};

/** Implemented in src/campaign/progress.ts. */
export interface ProgressStore {
  readonly data: SaveData;
  isUnlocked(mission: number): boolean;
  recordAttempt(mission: number): void;
  /** Returns the medals earned and the mission id unlocked by this win, if any. */
  recordVictory(mission: number, result: { time: number; par: number; unitsLost: number }): { medals: number; unlocked: number | null };
  updateSettings(patch: Partial<Settings>): void;
  reset(): void;
}
