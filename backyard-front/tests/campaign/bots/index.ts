import type { GameSession } from '../../../src/shared/mission';
import { AutoPlayer, type PlayStyle } from './autoplayer';
import { PLANS } from './plans';

/** Late to start, slow to react and short of Haulers: a relaxed evening game. */
export const RELAXED: PlayStyle = { pace: 4, start: 30, haulers: 6 };

/** A scripted player for one mission. Call update() once per simulation tick. */
export function createBot(session: GameSession, style?: PlayStyle): { player: AutoPlayer; update(): void } {
  const player = new AutoPlayer(session, style);
  const plan = PLANS[session.mission.id];
  if (!plan) throw new Error(`No plan for mission ${session.mission.id}`);
  const step = plan(player);
  return {
    player,
    update() {
      if (player.awake()) step();
    },
  };
}
