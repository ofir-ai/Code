import { createMissionRuntime } from '../campaign/runtime';
import type { Command } from '../shared/commands';
import type { GameEvent } from '../shared/events';
import type { Difficulty, GameSession, MissionDef } from '../shared/mission';
import { createSimulation } from '../sim';

/**
 * Couples the simulation with the mission runtime. The browser app, the unit
 * tests and the scripted playthrough bots all drive the game through this.
 */
export function createSession(mission: MissionDef, opts: { seed?: number; difficulty?: Difficulty } = {}): GameSession {
  const difficulty = opts.difficulty ?? 'normal';
  const sim = createSimulation(mission, { seed: opts.seed ?? 1000 + mission.id, difficulty });
  const runtime = createMissionRuntime(mission, sim);
  return {
    mission,
    sim,
    runtime,
    state: sim.state,
    terrain: sim.terrain,
    difficulty,
    issue: (command: Command) => sim.issue(command),
    tick(): GameEvent[] {
      sim.step();
      const simEvents = sim.drainEvents();
      return [...simEvents, ...runtime.update(simEvents)];
    },
  };
}
