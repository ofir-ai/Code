import type { GameSession } from '../../../src/shared/mission';
import { AutoPlayer } from './autoplayer';
import { PLANS } from './plans';

/**
 * A scripted player for one mission. Call update() once per simulation tick.
 * `pace` is the time between two looks at the screen, in seconds.
 */
export function createBot(session: GameSession, pace?: number): { update(): void } {
  const player = new AutoPlayer(session, pace);
  const plan = PLANS[session.mission.id];
  if (!plan) throw new Error(`No plan for mission ${session.mission.id}`);
  const step = plan(player);
  return {
    update() {
      if (player.awake()) step();
    },
  };
}
