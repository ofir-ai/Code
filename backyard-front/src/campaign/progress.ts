import { DEFAULT_SETTINGS, type ProgressStore, type SaveData, type Settings } from '../shared/save';

/** Placeholder in-memory store; replaced by the campaign workstream. */
export function createProgressStore(): ProgressStore {
  const data: SaveData = { version: 1, unlocked: 1, missions: {}, campaignComplete: false, settings: { ...DEFAULT_SETTINGS } };
  return {
    data,
    isUnlocked: (m) => m <= data.unlocked,
    recordAttempt: () => {},
    recordVictory: () => ({ medals: 1, unlocked: null }),
    updateSettings: (p: Partial<Settings>) => Object.assign(data.settings, p),
    reset: () => {},
  };
}
