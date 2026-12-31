import { millionBattle } from '../campaign/battles/million';
import { createBattleStore } from '../campaign/battles/store';
import { MISSIONS } from '../campaign/missions';
import { campaignOf } from '../shared/campaign';
import { createProgressStore } from '../campaign/progress';
import { createGameView, createMenuBackdrop } from '../present';
import { createScreens } from '../screens';
import { device } from '../shared/device';
import type { GameEvent } from '../shared/events';
import { readSetup } from '../campaign/battles';
import { Link, canMeet, type Match } from '../net/link';
import { Lockstep } from '../net/lockstep';
import type { MissionDef } from '../shared/mission';
import type { BattleSetup, BattleStore, Lobby, OpenGame, Play, RecordedSession, SaveInfo, SaveStore, SavedGame } from '../shared/play';
import type { ProgressStore, Settings } from '../shared/save';
import { TICK_SECONDS } from '../shared/types';
import type { GameView, GameViewOptions, MenuBackdrop, MissionResult, Screens } from '../shared/ui';
import { AUTOSAVE, Playback, capture, createSaveStore, missionOf } from './saves';
import { Handheld } from './handheld';
import { createSession } from './session';
import { installAudio, mixer } from '../audio/mixer';

/** Seconds between the outcome and the result screen, so the ending is seen. */
const OUTCOME_DELAY = 2.6;
/** Never simulate more than this much backlog in one frame. */
const MAX_CATCH_UP = 0.25;
/** Seconds of play between two automatic saves. */
const AUTOSAVE_EVERY = 120;
/** A game shorter than this is not worth keeping. */
const AUTOSAVE_FROM = 20;
/** Seconds without news from the other player before the game says so. */
const PATIENCE = 1.5;
/** Milliseconds per frame spent on playing a saved game back. */
const PLAYBACK_SLICE = 45;

const anySeed = () => Math.floor(Math.random() * 0x7fffffff);

/**
 * Top-level state machine: menus <-> briefing -> gameplay -> result. Owns the
 * frame loop and the fixed-step accumulator; contains no gameplay rules.
 */
export class App {
  readonly progress: ProgressStore = createProgressStore(undefined, device.handheld ? { quality: 'low' } : {});
  readonly battles: BattleStore = createBattleStore();
  readonly saves: SaveStore = createSaveStore();
  readonly screens: Screens;
  /** What is being played right now. */
  play: Play | null = null;
  session: RecordedSession | null = null;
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
  private final: Pick<MissionResult, 'time' | 'stats' | 'left' | 'rivals'> | null = null;
  private savedAt = 0;
  /** Everything that happened since the view was last drawn. */
  private events: GameEvent[] = [];
  /** A battle against a person, kept in step with their computer. */
  private match: { lock: Lockstep; last: number; stalled: number; foe: string; end: 'gone' | 'lost' | null } | null = null;
  private link: Link | null = null;
  private lobby: { games: OpenGame[]; addresses: string[]; waiting: BattleSetup | null } = { games: [], addresses: [], waiting: null };
  /** The menu is open while the battle goes on. */
  private menu = false;
  private playback: { run: Playback; game: SavedGame; mission: MissionDef } | null = null;
  private readonly handheld = new Handheld(() => this.progress.data.settings, () => this.setPaused(true));

  constructor(root: HTMLElement) {
    this.stage = document.createElement('div');
    this.stage.id = 'stage';
    const overlay = document.createElement('div');
    overlay.id = 'screens';
    root.append(this.stage, overlay);
    installAudio(root, this.progress.data.settings, () => !!this.session);
    this.screens = createScreens(overlay, MISSIONS, { progress: this.progress, battles: this.battles, saves: this.saves }, {
      openMission: (id) => this.openBriefing(id),
      startMission: (id) => this.startMission(id),
      startBattle: (setup) => this.startBattle(setup),
      openMillion: () => {
        this.endMission();
        this.screens.showBriefing(millionBattle);
      },
      startMillion: () => this.startMillion(),
      openLobby: () => this.openLobby(),
      hostBattle: (setup) => {
        this.lobby.waiting = setup;
        this.link?.host(setup, anySeed());
        this.showLobby();
      },
      joinBattle: (game) => this.link?.join(game),
      withdraw: () => {
        this.lobby.waiting = null;
        this.link?.leave();
        this.showLobby();
      },
      resume: () => this.setPaused(false),
      restart: () => this.restart(),
      quitToMissions: () => {
        this.leave();
        this.screens.showMissionSelect();
      },
      quitToBattles: () => {
        this.leave();
        this.screens.showBattleSetup();
      },
      quitToMenu: () => {
        this.leave();
        this.screens.showMainMenu();
      },
      settingsChanged: (s: Settings) => {
        mixer?.apply(s);
        this.view?.applySettings(s);
      },
      saveGame: (over) => this.saveGame(over ?? `g${Date.now().toString(36)}`),
      loadGame: (id) => this.loadGame(id),
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden || !this.session || this.match || this.resultShown) return;
      // A phone may close a page in the background without another word.
      this.autosave();
      this.setPaused(true);
    });
    addEventListener('pagehide', () => this.autosave());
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
    this.progress.choose(campaignOf(id)!.id);
    this.endMission();
    this.screens.showBriefing(this.mission(id));
  }

  startMission(id: number): void {
    if (!this.progress.isUnlocked(id)) return;
    this.progress.recordAttempt(id);
    this.begin({ kind: 'campaign', mission: id }, createSession(this.mission(id), { difficulty: this.progress.data.settings.difficulty }));
  }

  /** Every battle is dealt anew, so the computer never plays the same one twice. */
  startBattle(setup: BattleSetup, seed = anySeed()): void {
    const play: Play = { kind: 'battle', setup };
    this.begin(play, createSession(missionOf(play)!, { seed }));
  }

  /** The same goes for the Million Battle, which follows the difficulty in the settings. */
  startMillion(seed = anySeed()): void {
    this.begin({ kind: 'million' }, createSession(millionBattle, { seed, difficulty: this.progress.data.settings.difficulty }));
  }

  private restart(): void {
    if (this.play?.kind === 'campaign') this.startMission(this.play.mission);
    else if (this.play?.kind === 'battle') this.startBattle(this.play.setup);
    else if (this.play?.kind === 'million') this.startMillion();
  }

  private begin(play: Play, session: RecordedSession, resume?: GameViewOptions['resume']): void {
    this.endMission(false);
    this.hideBackdrop();
    this.play = play;
    this.session = session;
    this.savedAt = session.state.time;
    this.view = createGameView(this.stage, session, {
      settings: this.progress.data.settings,
      resume,
      onPauseRequested: () => this.setPaused(true),
      onUiEvent: (e) => session.runtime.uiEvent(e),
    });
    this.screens.hide();
    this.handheld.enter();
  }

  // --- Two players ---------------------------------------------------------

  private openLobby(): void {
    this.leave();
    if (!canMeet()) return this.screens.showLobby({ step: 'offline' });
    this.lobby = { games: [], addresses: [], waiting: null };
    this.screens.showLobby({ step: 'connecting' });
    const link = new Link(() => this.battles.name, readSetup, {
      hello: (addresses) => {
        this.lobby.addresses = addresses;
      },
      games: (games) => {
        this.lobby.games = games;
        this.showLobby();
      },
      taken: () => this.showLobby('Somebody else was faster. That battle has begun.'),
      start: (match) => this.startMatch(match),
      turn: (m) => {
        this.match?.lock.receive(m);
        // A page in the background is not drawn any more, but still gets messages.
        this.advanceMatch();
      },
      gone: () => this.foeOut('gone'),
      lost: () => (this.match ? this.foeOut('lost') : link === this.link && this.screens.showLobby({ step: 'lost' })),
    });
    this.link = link;
  }

  private showLobby(note = ''): void {
    if (this.match) return;
    const { games, addresses, waiting } = this.lobby;
    const state: Lobby = waiting ? { step: 'waiting', setup: waiting, addresses } : { step: 'open', games, addresses, note };
    this.screens.showLobby(state);
  }

  private startMatch({ seat, foe, setup, seed }: Match): void {
    const play: Play = { kind: 'versus', setup, seat, foe };
    const session = createSession(missionOf(play)!, { seed });
    const lock = new Lockstep(session, {
      seat,
      send: (m) => this.link?.send(m),
      onSplit: () => this.foeOut('split'),
      onRefused: (r) => {
        if (session.runtime.outcome !== 'playing') return;
        this.view?.toast(r.message);
        mixer?.play('cancel');
      },
    });
    const link = this.link;
    this.link = null; // it outlives the change of scene
    this.begin(play, { ...session, issue: (c) => lock.issue(c) });
    this.link = link;
    this.match = { lock, last: performance.now(), stalled: 0, foe, end: null };
    lock.start();
  }

  /** Plays as many ticks as time and the other side's orders allow. */
  private advanceMatch(): void {
    const { match, session } = this;
    if (!match || !session || this.resultShown) return;
    const now = performance.now();
    const dt = (now - match.last) / 1000;
    match.last = now;
    this.accumulator = Math.min(1, this.accumulator + dt);
    const budget = now + 60;
    while (this.accumulator >= TICK_SECONDS && performance.now() < budget) {
      if (!match.lock.ready()) {
        if (match.end) return this.endMatch(match.end);
        match.lock.wait();
        match.stalled += dt;
        this.accumulator = Math.min(this.accumulator, 0.2);
        break;
      }
      match.stalled = 0;
      this.tick();
      this.accumulator -= TICK_SECONDS;
    }
    this.screens.setBanner(match.stalled > PATIENCE ? `Waiting for ${match.foe}` : null);
  }

  /** The other side has stopped. What they still sent is played first. */
  private foeOut(how: 'gone' | 'lost' | 'split'): void {
    if (!this.match || this.session?.runtime.outcome !== 'playing') return;
    if (how === 'split') return this.endMatch('split');
    this.match.end ??= how;
    this.advanceMatch();
  }

  private endMatch(how: 'gone' | 'lost' | 'split'): void {
    const { foe } = this.match!;
    if (how === 'gone') {
      this.final = this.tally();
      return this.finish('victory', `${foe} has left the battle. The field is yours.`);
    }
    this.endMission();
    if (how === 'lost') this.screens.showNotice('Connection lost', `The battle against ${foe} cannot go on: the connection to the server broke off.`);
    else this.screens.showNotice('Out of step', 'The two devices no longer agree on what happened in this battle, so it has ended without a winner. Make sure that both have opened the same address.');
  }

  // --- Saved games ---------------------------------------------------------

  /** Null when nothing can be saved now, or the browser has no room. */
  saveGame(id: string): SaveInfo | null {
    const { play, session, view } = this;
    if (!play || play.kind === 'versus' || !session || !view || session.runtime.outcome !== 'playing') return null;
    const game = capture(id, play, session, view.snapshot(), Date.now());
    this.savedAt = session.state.time;
    return this.saves.write(game) ? game : null;
  }

  private autosave(): void {
    if (this.session && this.session.state.time >= AUTOSAVE_FROM) this.saveGame(AUTOSAVE);
  }

  loadGame(id: string): void {
    const game = this.saves.read(id);
    const mission = game && missionOf(game.play);
    this.endMission();
    if (!game || !mission) return this.screens.showNotice('Saved game not found', 'This game is no longer in the browser\'s storage, or part of it is missing.');
    this.playback = { run: new Playback(game, mission), game, mission };
    this.screens.showLoading(mission.title, 0);
  }

  private replay(): void {
    const { run, game, mission } = this.playback!;
    const done = run.advance(PLAYBACK_SLICE);
    this.screens.showLoading(mission.title, run.progress);
    if (!done) return;
    this.playback = null;
    if (!run.matches()) return this.screens.showNotice('This save does not fit any more', 'It was made with another version of the game, whose rules were a little different. It cannot be continued here.');
    this.begin(game.play, run.session, { view: game.view, sightings: run.sightings });
  }

  setPaused(paused: boolean): void {
    if (!this.session || this.resultShown) return;
    // Nobody can stop the clock of a battle between two people.
    if (this.match) this.menu = paused;
    else this.paused = paused;
    mixer?.pause(paused);
    if (paused) this.screens.showPause(this.session.mission, this.session.runtime.objectives);
    else this.screens.hide();
  }

  /** The player walks out. The game keeps where they were. */
  private leave(): void {
    if (!this.resultShown) this.autosave();
    this.endMission();
  }

  private endMission(returnToMenu = true): void {
    mixer?.pause(false);
    mixer?.clearField();
    this.view?.dispose();
    this.view = null;
    this.session = null;
    this.play = null;
    this.playback = null;
    this.match = null;
    this.link?.close();
    this.link = null;
    this.events = [];
    this.menu = false;
    this.screens.setBanner(null);
    this.paused = false;
    this.accumulator = 0;
    this.outcomeTimer = 0;
    this.resultShown = false;
    this.final = null;
    if (returnToMenu) {
      this.handheld.leave();
      this.showBackdrop();
      mixer?.music('home');
    }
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
      if (this.playback) this.replay();
      else this.backdrop?.frame(dt);
      return;
    }
    if (this.match) this.advanceMatch();
    else if (!this.paused && !this.resultShown) {
      this.accumulator += dt * this.speed;
      const budget = performance.now() + 60;
      let backlog = Math.max(MAX_CATCH_UP, MAX_CATCH_UP * this.speed);
      while (this.accumulator >= TICK_SECONDS && backlog > 0) {
        // The world keeps moving for a moment after the outcome is decided.
        this.tick();
        this.accumulator -= TICK_SECONDS;
        backlog -= TICK_SECONDS;
        if (performance.now() > budget) break;
      }
      this.accumulator = Math.min(this.accumulator, TICK_SECONDS * Math.max(1, this.speed));
      if (session.runtime.outcome === 'playing' && session.state.time - this.savedAt >= AUTOSAVE_EVERY) this.autosave();
    }
    if (this.session !== session) return; // the match has ended
    if (session.runtime.outcome !== 'playing' && !this.paused && !this.resultShown) {
      this.outcomeTimer += dt;
      if (this.outcomeTimer >= OUTCOME_DELAY) this.finish(session.runtime.outcome, session.runtime.reason);
    }
    const events = this.events;
    this.events = [];
    view.frame(dt, Math.min(1, this.accumulator / TICK_SECONDS), events, this.paused || this.resultShown, this.menu || this.paused || this.resultShown);
  }

  private tick(): void {
    const session = this.session!;
    for (const e of this.match ? this.match.lock.tick() : session.tick()) this.events.push(e);
    if (this.final || session.runtime.outcome === 'playing') return;
    this.final = this.tally();
    this.match?.lock.release();
  }

  private tally(): NonNullable<App['final']> {
    const { time, stats, economy, rivals } = this.session!.state;
    return { time, stats: { ...stats }, left: { plastic: economy.plastic, power: economy.power }, rivals: rivals.map((r) => ({ army: r.id, stats: { ...r.stats }, out: r.out })) };
  }

  private finish(outcome: 'victory' | 'defeat', reason: string): void {
    const session = this.session!;
    this.resultShown = true;
    mixer?.pause(false);
    mixer?.clearField();
    mixer?.music(null);
    mixer?.play(outcome === 'victory' ? 'win' : 'loss', 0.57, 0, 1, 0, 'music');
    mixer?.say(outcome === 'victory' ? 'won' : 'lost', 5);
    this.screens.setBanner(null);
    const { mission, runtime } = session;
    const { time, stats } = this.final!;
    const base = { mission, reason, ...this.final!, objectives: runtime.objectives };
    if (this.play?.kind === 'versus') {
      this.screens.showResult({ ...base, outcome, foe: this.play.foe, medals: 0, unlocked: null, newBest: false });
    } else if (outcome === 'victory' && (this.play?.kind === 'battle' || this.play?.kind === 'million')) {
      const newBest = this.battles.recordVictory(this.play.kind === 'battle' ? this.play.setup : { field: this.play.kind, level: session.difficulty }, time);
      this.screens.showResult({ ...base, outcome: 'victory', medals: 0, unlocked: null, newBest });
    } else if (outcome === 'victory') {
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
