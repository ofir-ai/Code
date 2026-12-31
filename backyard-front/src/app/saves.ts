import { battleMission, readSetup } from '../campaign/battles';
import { millionBattle } from '../campaign/battles/million';
import { MISSIONS } from '../campaign/missions';
import { browserStorage, type KeyValueStorage } from '../campaign/progress';
import { noteSightings } from '../present/sightings';
import type { MissionDef } from '../shared/mission';
import type { LogEntry, Play, RecordedSession, SaveInfo, SaveStore, SavedGame, Sighting, ViewState } from '../shared/play';
import { TICK_SECONDS, type EntityId } from '../shared/types';
import { hashState } from '../sim';
import { createSession } from './session';

const PREFIX = 'backyard-front.game.';
const INDEX = 'backyard-front.games.v1';
export const AUTOSAVE = 'auto';

/** What to play. Null when it no longer exists. */
export function missionOf(play: Play): MissionDef | null {
  if (play.kind === 'campaign') return MISSIONS.find((m) => m.id === play.mission) ?? null;
  if (play.kind === 'battle') return battleMission(play.setup);
  if (play.kind === 'million') return millionBattle;
  return battleMission(play.setup, 'person', play.seat);
}

export function capture(id: string, play: SaveInfo['play'], session: RecordedSession, view: ViewState, now: number): SavedGame {
  const { state, difficulty, seed, log } = session;
  return { id, auto: id === AUTOSAVE, savedAt: now, play, difficulty, time: state.time, seed, tick: state.tick, hash: hashState(session.sim), log: [...log], view };
}

/**
 * Plays a saved game back from its first tick, a slice at a time so that the
 * page stays alive. The rules are deterministic, so the world at the end is
 * the world that was saved.
 */
export class Playback {
  readonly session: RecordedSession;
  /** Enemy buildings that were seen on the way. */
  readonly sightings = new Map<EntityId, Sighting>();
  private next = 0;

  constructor(private readonly game: SavedGame, mission: MissionDef) {
    this.session = createSession(mission, { seed: game.seed, difficulty: game.difficulty });
  }

  get progress(): number {
    return this.game.tick ? Math.min(1, this.session.state.tick / this.game.tick) : 1;
  }

  /** Returns true once the saved moment is reached. */
  advance(milliseconds: number): boolean {
    const until = performance.now() + milliseconds;
    const { session, game } = this;
    for (;;) {
      this.repeat();
      if (session.state.tick >= game.tick) break;
      session.tick();
      if (session.state.tick % 10 === 0) noteSightings(session, this.sightings);
      if (performance.now() > until) return false;
    }
    noteSightings(session, this.sightings);
    return true;
  }

  /** False when the rules have changed since the game was saved. */
  matches(): boolean {
    return hashState(this.session.sim) === this.game.hash;
  }

  private repeat(): void {
    const { session, game } = this;
    for (; this.next < game.log.length && game.log[this.next][0] <= session.state.tick; this.next++) {
      const what = game.log[this.next][1];
      if (what === null) session.runtime.dismissTip();
      else if (typeof what === 'string') session.runtime.uiEvent(what);
      else session.issue(what);
    }
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readPlay(raw: unknown): SaveInfo['play'] | null {
  if (!isObject(raw)) return null;
  if (raw.kind === 'campaign' && isNumber(raw.mission) && MISSIONS.some((m) => m.id === raw.mission)) return { kind: 'campaign', mission: raw.mission };
  if (raw.kind === 'battle') return { kind: 'battle', setup: readSetup(raw.setup) };
  if (raw.kind === 'million') return { kind: 'million' };
  return null;
}

function readInfo(raw: unknown): SaveInfo | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !isNumber(raw.savedAt) || !isNumber(raw.time)) return null;
  const play = readPlay(raw.play);
  if (!play || (raw.difficulty !== 'easy' && raw.difficulty !== 'normal' && raw.difficulty !== 'hard')) return null;
  return { id: raw.id, auto: raw.id === AUTOSAVE, savedAt: raw.savedAt, play, difficulty: raw.difficulty, time: raw.time };
}

function readGame(raw: unknown): SavedGame | null {
  const info = readInfo(raw);
  if (!info || !isObject(raw) || !isNumber(raw.seed) || !isNumber(raw.tick) || typeof raw.hash !== 'string' || !Array.isArray(raw.log)) return null;
  const v = isObject(raw.view) ? raw.view : {};
  const groups = Array.isArray(v.groups) ? v.groups.map((g) => (Array.isArray(g) ? g.filter(isNumber) : [])) : [];
  return {
    ...info, seed: raw.seed, tick: raw.tick, hash: raw.hash, log: raw.log as LogEntry[], time: raw.tick * TICK_SECONDS,
    view: { x: isNumber(v.x) ? v.x : 0, y: isNumber(v.y) ? v.y : 0, span: isNumber(v.span) ? v.span : 0, groups },
  };
}

/** Saved games in the browser's own storage: a short list, and one entry per game. */
export function createSaveStore(storage: KeyValueStorage | null = browserStorage()): SaveStore {
  const parse = (key: string): unknown => {
    try {
      return JSON.parse(storage?.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  const list = (): SaveInfo[] => {
    const raw = parse(INDEX);
    return (Array.isArray(raw) ? raw : []).map(readInfo).filter((i): i is SaveInfo => !!i).sort((a, b) => b.savedAt - a.savedAt);
  };
  return {
    list,
    read: (id) => readGame(parse(PREFIX + id)),
    write(game) {
      if (!storage) return false;
      const { id, auto, savedAt, play, difficulty, time } = game;
      const info: SaveInfo = { id, auto, savedAt, play, difficulty, time };
      try {
        const key = PREFIX + id;
        const previous = storage.getItem(key);
        const index = JSON.stringify([info, ...list().filter((i) => i.id !== id)]);
        storage.setItem(key, JSON.stringify(game));
        try {
          storage.setItem(INDEX, index);
        } catch {
          // The game fit but its index did not. Keep the last successful save.
          if (previous === null) storage.removeItem(key);
          else storage.setItem(key, previous);
          return false;
        }
        return true;
      } catch {
        return false; // full or blocked
      }
    },
    remove(id) {
      try {
        storage?.setItem(INDEX, JSON.stringify(list().filter((i) => i.id !== id)));
        storage?.removeItem(PREFIX + id);
      } catch {
        // Blocked: nothing was kept in the first place.
      }
    },
  };
}
