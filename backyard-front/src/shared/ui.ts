import type { GameSession, MissionDef, ObjectiveView, UiEvent } from './mission';
import type { GameEvent } from './events';
import type { BattleSetup, BattleStore, Lobby, SaveInfo, SaveStore, Sighting, ViewState } from './play';
import type { ProgressStore, Settings } from './save';
import type { Cost } from './catalog';
import type { EntityId, Knockout, MissionStats, RivalId } from './types';

/** In-game 3D view + input + HUD. Implemented in src/present. */
export interface GameView {
  /**
   * Render one frame. `alpha` (0..1) blends prevX/prevY -> x/y. `events` holds
   * everything emitted since the previous frame (possibly several ticks).
   * While paused, dt still advances but the sim does not. `covered` means that
   * a menu lies over the view, which then takes no input.
   */
  frame(realDt: number, alpha: number, events: readonly GameEvent[], paused: boolean, covered?: boolean): void;
  applySettings(settings: Settings): void;
  /** A short message at the bottom, as after an order that cannot be carried out. */
  toast(message: string): void;
  /** Camera and control groups, to keep with a saved game. */
  snapshot(): ViewState;
  /** Removes DOM, listeners, and GL resources. */
  dispose(): void;
}

export interface GameViewOptions {
  settings: Settings;
  /** Set when a saved game is picked up again. */
  resume?: { view: ViewState; sightings: Iterable<[EntityId, Sighting]> };
  /** Player pressed Esc with nothing to cancel, or clicked the menu button. */
  onPauseRequested(): void;
  onUiEvent(event: UiEvent): void;
}

export type CreateGameView = (host: HTMLElement, session: GameSession, options: GameViewOptions) => GameView;

/** Optional animated diorama behind the menus. Implemented in src/present. */
export interface MenuBackdrop {
  frame(realDt: number): void;
  dispose(): void;
}
export type CreateMenuBackdrop = (host: HTMLElement, settings: Settings) => MenuBackdrop;

export interface MissionResult {
  mission: MissionDef;
  outcome: 'victory' | 'defeat';
  reason: string;
  time: number;
  stats: MissionStats;
  /** What the player still had in stock. */
  left: Cost;
  /** The other armies, where there are any. */
  rivals: readonly { army: RivalId; stats: MissionStats; out: Knockout | null }[];
  /** Name of the other player in a battle for two. */
  foe?: string;
  objectives: readonly ObjectiveView[];
  /** Victory only. */
  medals: number;
  unlocked: number | null;
  newBest: boolean;
}

/** Everything outside live gameplay. Implemented in src/screens. */
export interface Screens {
  showMainMenu(): void;
  showMissionSelect(): void;
  showBriefing(mission: MissionDef): void;
  /** Choose a battlefield and an opponent. */
  showBattleSetup(): void;
  /** Meet another player. Called again whenever something changes there. */
  showLobby(lobby: Lobby): void;
  /** A line over the running game, e.g. while the other player is waited for. */
  setBanner(text: string | null): void;
  showPause(mission: MissionDef, objectives: readonly ObjectiveView[]): void;
  showResult(result: MissionResult): void;
  showCampaignComplete(): void;
  /** A saved game is being played back; `progress` runs from 0 to 1. */
  showLoading(title: string, progress: number): void;
  /** One sentence and a way back to the main menu. */
  showNotice(title: string, text: string): void;
  /** Hide all screens (gameplay is visible). */
  hide(): void;
  readonly visible: boolean;
}

export interface ScreenHandlers {
  openMission(id: number): void; // -> briefing
  startMission(id: number): void; // -> gameplay
  startBattle(setup: BattleSetup): void; // -> gameplay
  openMillion(): void; // -> briefing
  startMillion(): void; // -> gameplay
  openLobby(): void;
  hostBattle(setup: BattleSetup): void;
  joinBattle(game: number): void; // -> gameplay
  /** Stop waiting for a second player. */
  withdraw(): void;
  resume(): void;
  restart(): void;
  quitToMissions(): void;
  quitToBattles(): void;
  quitToMenu(): void;
  settingsChanged(settings: Settings): void;
  /** Keeps the running game, in place of `over` if given. Null when there is no room. */
  saveGame(over?: string): SaveInfo | null;
  loadGame(id: string): void; // -> gameplay
}

export type CreateScreens = (
  host: HTMLElement,
  missions: readonly MissionDef[],
  stores: { progress: ProgressStore; battles: BattleStore; saves: SaveStore },
  handlers: ScreenHandlers,
) => Screens;
