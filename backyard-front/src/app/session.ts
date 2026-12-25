import { createMissionRuntime } from '../campaign/runtime';
import type { Command } from '../shared/commands';
import type { GameEvent } from '../shared/events';
import type { Difficulty, MissionDef, UiEvent } from '../shared/mission';
import type { LogEntry, RecordedSession } from '../shared/play';
import { createSimulation } from '../sim';

/**
 * Couples the simulation with the mission runtime and writes down everything
 * the player does. The browser app, the unit tests and the scripted
 * playthrough bots all drive the game through this.
 */
export function createSession(mission: MissionDef, opts: { seed?: number; difficulty?: Difficulty } = {}): RecordedSession {
  const difficulty = opts.difficulty ?? 'normal';
  const seed = opts.seed ?? 1000 + mission.id;
  const sim = createSimulation(mission, { seed, difficulty });
  const runtime = createMissionRuntime(mission, sim);
  const log: LogEntry[] = [];

  // Tips wait for what the player does on screen, so that belongs in the log
  // as well. Only the first time counts.
  const { uiEvent, dismissTip } = runtime;
  const seen = new Set<UiEvent>();
  runtime.uiEvent = (e) => {
    if (seen.has(e)) return;
    seen.add(e);
    log.push([sim.state.tick, e]);
    uiEvent.call(runtime, e);
  };
  runtime.dismissTip = () => {
    log.push([sim.state.tick, null]);
    dismissTip.call(runtime);
  };

  return {
    mission,
    sim,
    runtime,
    state: sim.state,
    terrain: sim.terrain,
    difficulty,
    seed,
    log,
    issue: (command: Command) => {
      // A copy: whoever gave the order may go on using its list of units.
      log.push([sim.state.tick, structuredClone(command)]);
      return sim.issue(command);
    },
    tick(): GameEvent[] {
      sim.step();
      const simEvents = sim.drainEvents();
      return [...simEvents, ...runtime.update(simEvents)];
    },
  };
}
