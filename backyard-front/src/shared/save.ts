import type { CampaignId } from './campaign';
import type { Difficulty } from './mission';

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
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  voiceVolume: number;
  effectVolume: number;
  ambientVolume: number;
  difficulty: Difficulty;
  edgeScroll: boolean;
  /** Tiles per second multiplier, 0.5..2 */
  cameraSpeed: number;
  showTips: boolean;
  quality: 'low' | 'high';
  /** Always show health bars, or only for hurt/selected units. */
  healthBars: 'always' | 'damaged';
  /** Phones and tablets: hide the browser's bars while playing. */
  fullscreen: boolean;
}

export interface SaveData {
  version: 1;
  /** The campaign the menu goes on with. */
  campaign: CampaignId;
  /** Highest unlocked mission id of the ant campaign, and whether it is finished. */
  unlocked: number;
  campaignComplete: boolean;
  /** The same for the campaign against the Tan army. */
  tanUnlocked: number;
  tanComplete: boolean;
  /** Of both campaigns, by mission id. */
  missions: Record<number, MissionRecord>;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  muted: false,
  masterVolume: 0.8,
  musicVolume: 0.56,
  voiceVolume: 0.9,
  effectVolume: 0.8,
  ambientVolume: 0.55,
  difficulty: 'normal',
  edgeScroll: true,
  cameraSpeed: 1,
  showTips: true,
  quality: 'high',
  healthBars: 'damaged',
  fullscreen: true,
};

/** Implemented in src/campaign/progress.ts. */
export interface ProgressStore {
  readonly data: SaveData;
  isUnlocked(mission: number): boolean;
  /** Highest unlocked mission id of a campaign. */
  unlockedIn(campaign: CampaignId): number;
  isComplete(campaign: CampaignId): boolean;
  /** Remembers which campaign the menu goes on with. */
  choose(campaign: CampaignId): void;
  recordAttempt(mission: number): void;
  /** Returns the medals earned and the mission id unlocked by this win, if any. */
  recordVictory(mission: number, result: { time: number; par: number; unitsLost: number }): { medals: number; unlocked: number | null };
  updateSettings(patch: Partial<Settings>): void;
  reset(): void;
}
