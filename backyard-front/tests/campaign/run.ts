import { createSession } from '../../src/app/session';
import { MISSIONS } from '../../src/campaign/missions';
import type { GameEvent } from '../../src/shared/events';
import type { Difficulty } from '../../src/shared/mission';
import { createBot } from './bots';
import type { PlayStyle } from './bots/autoplayer';

export interface RunResult {
  outcome: string;
  reason: string;
  time: number;
  lost: number;
  killed: number;
  trained: number;
  /** Lowest share of hit points any Command Post had. */
  lowestHq: number;
  objectives: string;
}

/** Plays a mission at full speed, with the bot or with nobody at the controls. */
export function playMission(
  id: number,
  options: { seed?: number; difficulty?: Difficulty; bot?: boolean; style?: PlayStyle; limit?: number; watch?: (e: GameEvent, time: number) => void; each?: (session: ReturnType<typeof createSession>) => void } = {},
): RunResult {
  const mission = MISSIONS.find((m) => m.id === id)!;
  const session = createSession(mission, { seed: options.seed ?? 1, difficulty: options.difficulty });
  const bot = options.bot === false ? null : createBot(session, options.style);
  const limit = (options.limit ?? 1500) * 20;
  let lowestHq = 1;
  for (let i = 0; i < limit && session.runtime.outcome === 'playing'; i++) {
    bot?.update();
    options.each?.(session);
    for (const e of session.tick()) options.watch?.(e, session.state.time);
    if (i % 20 === 0) for (const b of session.state.buildings.values()) if (b.type === 'hq' && b.faction === 'player' && b.complete) lowestHq = Math.min(lowestHq, b.hp / b.maxHp);
  }
  const { state, runtime } = session;
  return {
    outcome: runtime.outcome,
    reason: runtime.reason,
    time: Math.round(state.time),
    lost: state.stats.unitsLost,
    killed: state.stats.antsKilled,
    trained: state.stats.unitsTrained,
    lowestHq: Math.round(lowestHq * 100) / 100,
    objectives: runtime.objectives.map((o) => `${o.id}:${o.status === 'complete' ? 'done' : o.progress ? `${Math.floor(o.progress.current)}/${o.progress.target}` : o.status}`).join(' '),
  };
}
