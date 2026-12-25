import type { CommanderLevel } from '../../shared/mission';
import type { BattleSetup, BattleStore } from '../../shared/play';
import { browserStorage, type KeyValueStorage } from '../progress';
import { FIELDS } from './fields';
import { readSetup } from './index';

const KEY = 'backyard-front.battles.v1';
const NAME_LENGTH = 16;
const LEVELS: CommanderLevel[] = ['easy', 'normal', 'hard'];

/** Remembers the last choice and the best times. Battles never touch the campaign. */
export function createBattleStore(storage: KeyValueStorage | null = browserStorage()): BattleStore {
  let last = readSetup(null);
  let name = '';
  const times: Record<string, number> = {};
  const slot = (field: string, level: CommanderLevel) => `${field}/${level}`;
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? 'null') as { last?: unknown; name?: unknown; times?: Record<string, unknown> } | null;
    last = readSetup(raw?.last);
    if (typeof raw?.name === 'string') name = raw.name.slice(0, NAME_LENGTH);
    for (const f of FIELDS)
      for (const level of LEVELS) {
        const t = raw?.times?.[slot(f.id, level)];
        if (typeof t === 'number' && t > 0 && Number.isFinite(t)) times[slot(f.id, level)] = t;
      }
  } catch {
    // Unreadable: start over.
  }
  const save = () => {
    try {
      storage?.setItem(KEY, JSON.stringify({ last, name, times }));
    } catch {
      // Full or blocked: keep going in memory.
    }
  };
  return {
    get last() {
      return last;
    },
    get name() {
      return name;
    },
    rename(to) {
      name = to.trim().slice(0, NAME_LENGTH);
      save();
    },
    remember(setup) {
      last = readSetup(setup);
      save();
    },
    best: (field, level) => times[slot(field, level)] ?? null,
    recordVictory(setup, time) {
      const key = slot(setup.field, setup.level);
      if (times[key] !== undefined && times[key] <= time) return false;
      times[key] = time;
      save();
      return true;
    },
  };
}
