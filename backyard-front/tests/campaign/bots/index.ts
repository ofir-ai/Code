import type { GameSession } from '../../../src/shared/mission';
import { AutoPlayer } from './autoplayer';
import { PLANS } from './plans';

/** A scripted player for one mission. Call update() once per simulation tick. */
export function createBot(session: GameSession): { update(): void } {
  const player = new AutoPlayer(session);
  const plan = PLANS[session.mission.id];
  if (!plan) throw new Error(`No plan for mission ${session.mission.id}`);
  const step = plan(player);
  return {
    update() {
      if (player.awake()) step();
    },
  };
}
