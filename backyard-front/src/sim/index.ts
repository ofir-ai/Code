import type { MissionDef, SimOptions, Simulation } from '../shared/mission';
import { GameSimulation } from './simulation';

/** Entry point of the RTS simulation. */
export function createSimulation(mission: MissionDef, options: SimOptions): Simulation {
  return new GameSimulation(mission, options);
}

export { hashState } from './hash';
