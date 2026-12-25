import { MISSIONS } from '../campaign/missions';
import { createProgressStore } from '../campaign/progress';
import { createGameView, createMenuBackdrop } from '../present';
import { createScreens } from '../screens';
import type { GameEvent } from '../shared/events';
import type { GameSession, MissionDef } from '../shared/mission';
import type { ProgressStore, Settings } from '../shared/save';
import { TICK_SECONDS, type MissionStats } from '../shared/types';
import type { GameView, MenuBackdrop, Screens } from '../shared/ui';
import { createSession } from './session';

/** Seconds between the outcome and the result screen, so the ending is seen. */
const OUTCOME_DELAY = 2.6;
/** Never simulate more than this much backlog in one frame. */
const MAX_CATCH_UP = 0.25;

/**
 * Top-level state machine: menus <-> briefing -> gameplay -> result. Owns the
 * frame loop and the fixed-step accumulator; contains no gameplay rules.
 */
export class App {
  readonly progress: ProgressStore = createProgressStore();
  readonly screens: Screens;
  session: GameSession | null = null;
  view: GameView | null = null;
  paused = false;
  /** Simulation speed multiplier. Tests raise it; the game leaves it at 1. */
  speed = 1;

  private backdrop: MenuBackdrop | null = null;
  private readonly stage: HTMLElement;
  private last = 0;
  private accumulator = 0;
  private outcomeTimer = 0;
  private resultShown = false;
  /** Time and stats at the moment the outcome was decided. */
  private final: { time: number; stats: MissionStats } | null = null;

  constructor(root: HTMLElement) {
    this.stage = document.createElement('div');
    this.stage.id = 'stage';
    const overlay = document.createElement('div');
    overlay.id = 'screens';
    root.append(this.stage, overlay);
    this.screens = createScreens(overlay, MISSIONS, this.progress, {
      openMission: (id) => this.openBriefing(id),
      startMission: (id) => this.startMission(id),
      resume: () => this.setPaused(false),
      restart: () => this.session && this.startMission(this.session.mission.id),
      quitToMissions: () => {
        this.endMission();
        this.screens.showMissionSelect();
      },
      quitToMenu: () => {
        this.endMission();
        this.screens.showMainMenu();
      },
      settingsChanged: (s: Settings) => this.view?.applySettings(s),
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.session && !this.resultShown) this.setPaused(true);
    });
  }

  start(): void {
    this.showBackdrop();
    this.screens.showMainMenu();
    this.last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  mission(id: number): MissionDef {
    const m = MISSIONS.find((x) => x.id === id);
    if (!m) throw new Error(`Unknown mission ${id}`);
    return m;
  }

  private openBriefing(id: number): void {
    if (!this.progress.isUnlocked(id)) return;
    this.endMission();
    this.screens.showBriefing(this.mission(id));
  }

  startMission(id: number): void {
    if (!this.progress.isUnlocked(id)) return;
    this.endMission();
    this.hideBackdrop();
    this.progress.recordAttempt(id);
    const settings = this.progress.data.settings;
    const session = createSession(this.mission(id), { difficulty: settings.difficulty });
    this.session = session;
    this.view = createGameView(this.stage, session, {
      settings,
      onPauseRequested: () => this.setPaused(true),
      onUiEvent: (e) => session.runtime.uiEvent(e),
    });
    this.screens.hide();
  }

  setPaused(paused: boolean): void {
    if (!this.session || this.resultShown) return;
    this.paused = paused;
    if (paused) this.screens.showPause(this.session.mission, this.session.runtime.objectives);
    else this.screens.hide();
  }

  private endMission(): void {
    this.view?.dispose();
    this.view = null;
    this.session = null;
    this.paused = false;
    this.accumulator = 0;
    this.outcomeTimer = 0;
    this.resultShown = false;
    this.final = null;
    this.showBackdrop();
  }

  private showBackdrop(): void {
    this.backdrop ??= createMenuBackdrop(this.stage, this.progress.data.settings);
  }

  private hideBackdrop(): void {
    this.backdrop?.dispose();
    this.backdrop = null;
  }

  private frame(dt: number): void {
    const { session, view } = this;
    if (!session || !view) {
      this.backdrop?.frame(dt);
      return;
    }
    const events: GameEvent[] = [];
    if (!this.paused && !this.resultShown) {
      this.accumulator += dt * this.speed;
      const budget = performance.now() + 60;
      let backlog = Math.max(MAX_CATCH_UP, MAX_CATCH_UP * this.speed);
      while (this.accumulator >= TICK_SECONDS && backlog > 0) {
        // The world keeps moving for a moment after the outcome is decided.
        for (const e of session.tick()) events.push(e);
        this.accumulator -= TICK_SECONDS;
        backlog -= TICK_SECONDS;
        if (!this.final && session.runtime.outcome !== 'playing') {
          this.final = { time: session.state.time, stats: { ...session.state.stats } };
        }
        if (performance.now() > budget) break;
      }
      this.accumulator = Math.min(this.accumulator, TICK_SECONDS * Math.max(1, this.speed));
      if (session.runtime.outcome !== 'playing') {
        this.outcomeTimer += dt;
        if (this.outcomeTimer >= OUTCOME_DELAY) this.finish();
      }
    }
    view.frame(dt, Math.min(1, this.accumulator / TICK_SECONDS), events, this.paused || this.resultShown);
  }

  private finish(): void {
    const session = this.session!;
    this.resultShown = true;
    const { mission, runtime } = session;
    const { time, stats } = this.final!;
    const base = {
      mission,
      reason: runtime.reason,
      time,
      stats,
      objectives: runtime.objectives,
    };
    if (runtime.outcome === 'victory') {
      const before = this.progress.data.missions[mission.id]?.bestTime ?? null;
      const { medals, unlocked } = this.progress.recordVictory(mission.id, {
        time,
        par: mission.parTime,
        unitsLost: stats.unitsLost,
      });
      this.screens.showResult({
        ...base,
        outcome: 'victory',
        medals,
        unlocked,
        newBest: before === null || time < before,
      });
    } else {
      this.screens.showResult({ ...base, outcome: 'defeat', medals: 0, unlocked: null, newBest: false });
    }
  }
}
