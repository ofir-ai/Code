import type { Command } from './commands';
import type { CommanderLevel, Difficulty, GameSession, UiEvent } from './mission';
import type { BuildingType, EntityId, Faction, SideId } from './types';

/** How much both armies start a battle with. */
export type BattleStock = 'lean' | 'standard' | 'rich';
/** Ant colonies that live on the battlefield and care for neither army. */
export type WildAnts = 'none' | 'few' | 'many';

/** Everything two machines have to agree on to fight the same battle. */
export interface BattleSetup {
  field: string;
  /** Skill of the computer. Means nothing against a person. */
  level: CommanderLevel;
  stock: BattleStock;
  ants: WildAnts;
}

/** A battle that waits for a second player. */
export interface OpenGame {
  id: number;
  name: string;
  setup: BattleSetup;
}

/** What the screen for two players shows. */
export type Lobby =
  /** Opened from a file: there is nobody to talk to. */
  | { step: 'offline' }
  | { step: 'connecting' }
  /** `addresses` is where the other player finds this game; empty if only this computer can get in. */
  | { step: 'open'; games: OpenGame[]; addresses: string[]; note: string }
  | { step: 'waiting'; setup: BattleSetup; addresses: string[] }
  | { step: 'lost' };

/** Implemented in src/campaign/battles/store.ts. */
export interface BattleStore {
  /** Shown to the other player. */
  readonly name: string;
  rename(name: string): void;
  /** The choices made last time. */
  readonly last: BattleSetup;
  remember(setup: BattleSetup): void;
  /** Best time in seconds against a commander on a field, if it was ever won. */
  best(field: string, level: CommanderLevel): number | null;
  /** True for a new best time. */
  recordVictory(setup: Pick<BattleSetup, 'field' | 'level'>, time: number): boolean;
}

/** What is being played, and all that is needed to set it up again. */
export type Play =
  | { kind: 'campaign'; mission: number }
  | { kind: 'battle'; setup: BattleSetup }
  /** The one stage against three armies at once. */
  | { kind: 'million' }
  /** Against a person on another computer. `seat` is the corner of this one. */
  | { kind: 'versus'; setup: BattleSetup; seat: SideId; foe: string };

/** Things the player did, with the tick they did them on. */
export type LogEntry = [tick: number, command: Command] | [tick: number, ui: UiEvent] | [tick: number, closed: null];

/** A session that can be played back: the same seed and log give the same game. */
export interface RecordedSession extends GameSession {
  readonly seed: number;
  readonly log: readonly LogEntry[];
}

/** What the last look at a building in the fog showed. */
export interface Sighting {
  type: BuildingType;
  faction: Faction;
  x: number;
  y: number;
  tx: number;
  ty: number;
  size: number;
  damage: number;
}

/** The part of the presentation that is worth keeping with a saved game. */
export interface ViewState {
  x: number;
  y: number;
  span: number;
  groups: EntityId[][];
}

export interface SaveInfo {
  id: string;
  /** Written by the game itself, not by the player. */
  auto: boolean;
  /** Milliseconds since 1970. */
  savedAt: number;
  play: Exclude<Play, { kind: 'versus' }>;
  difficulty: Difficulty;
  /** Seconds played. */
  time: number;
}

/**
 * A saved game holds what the player did, not what the world looks like: it is
 * played back from the first tick and the result is checked against `hash`.
 */
export interface SavedGame extends SaveInfo {
  seed: number;
  tick: number;
  hash: string;
  log: LogEntry[];
  view: ViewState;
}

/** Games the player can keep, next to the one the game keeps by itself. */
export const MAX_SAVES = 12;

/** Implemented in src/app/saves.ts. */
export interface SaveStore {
  /** Newest first. */
  list(): SaveInfo[];
  read(id: string): SavedGame | null;
  /** False when the browser has no room for it. */
  write(game: SavedGame): boolean;
  remove(id: string): void;
}

