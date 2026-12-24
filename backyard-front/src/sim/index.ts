import type { Simulation, SimOptions, MissionDef } from '../shared/mission';
import { StubSimulation } from './stub';

/** Entry point of the RTS simulation. */
export function createSimulation(mission: MissionDef, options: SimOptions): Simulation {
  return new StubSimulation(mission, options);
}
