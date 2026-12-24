import type { GameSession, MissionDef, ObjectiveView, UiEvent } from './mission';
import type { GameEvent } from './events';
import type { ProgressStore, Settings } from './save';
import type { MissionStats } from './types';

/** In-game 3D view + input + HUD. Implemented in src/present. */
export interface GameView {
  /**
   * Render one frame. `alpha` (0..1) blends prevX/prevY -> x/y. `events` holds
   * everything emitted since the previous frame (possibly several ticks).
   * While paused, dt still advances but the sim does not.
   */
  frame(realDt: number, alpha: number, events: readonly GameEvent[], paused: boolean): void;
  applySettings(settings: Settings): void;
  /** Removes DOM, listeners, GL resources and audio nodes. */
  dispose(): void;
}

export interface GameViewOptions {
  settings: Settings;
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
  showPause(mission: MissionDef, objectives: readonly ObjectiveView[]): void;
  showResult(result: MissionResult): void;
  showCampaignComplete(): void;
  /** Hide all screens (gameplay is visible). */
  hide(): void;
  readonly visible: boolean;
}

export interface ScreenHandlers {
  openMission(id: number): void; // -> briefing
  startMission(id: number): void; // -> gameplay
  resume(): void;
  restart(): void;
  quitToMissions(): void;
  quitToMenu(): void;
  settingsChanged(settings: Settings): void;
}

export type CreateScreens = (
  host: HTMLElement,
  missions: readonly MissionDef[],
  progress: ProgressStore,
  handlers: ScreenHandlers,
) => Screens;
