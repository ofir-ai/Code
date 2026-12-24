import type { MissionDef, MissionRuntime, Simulation } from '../shared/mission';

/** Placeholder runtime; replaced by the campaign workstream. */
export function createMissionRuntime(mission: MissionDef, sim: Simulation): MissionRuntime {
  void sim;
  return {
    objectives: mission.objectives.map((o) => ({ id: o.id, text: o.text, hint: o.hint ?? null, optional: !!o.optional, status: 'active' as const, progress: null, markers: o.markers ?? [] })),
    tip: null, outcome: 'playing', reason: '',
    update: () => [], uiEvent: () => {}, dismissTip: () => {},
  };
}
