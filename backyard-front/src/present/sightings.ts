import type { GameSession } from '../shared/mission';
import type { Sighting } from '../shared/play';
import { FOG_HIDDEN, FOG_VISIBLE, type EntityId, type SimState } from '../shared/types';

export function fogAt(state: SimState, width: number, x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const height = state.fog.length / width;
  if (i < 0 || j < 0 || i >= width || j >= height) return 0;
  return state.fog[j * width + i];
}

/** Best view of any corner or the middle of a building. */
export function buildingFog(s: Pick<GameSession, 'state' | 'terrain'>, b: { tx: number; ty: number; size: number }): number {
  let best = FOG_HIDDEN;
  for (const [i, j] of [[0, 0], [b.size - 1, 0], [0, b.size - 1], [b.size - 1, b.size - 1], [b.size >> 1, b.size >> 1]]) best = Math.max(best, fogAt(s.state, s.terrain.width, b.tx + i, b.ty + j));
  return best;
}

/**
 * Buildings of others stay on the map the way they were last seen. The view
 * keeps track of that by drawing; this does the same for a game that is being
 * played back unseen.
 */
export function noteSightings(session: GameSession, known: Map<EntityId, Sighting>): void {
  const { buildings } = session.state;
  for (const id of known.keys()) if (!buildings.has(id)) known.delete(id);
  for (const b of buildings.values()) {
    if (b.faction === 'player' || b.faction === 'ally' || buildingFog(session, b) !== FOG_VISIBLE) continue;
    known.set(b.id, { type: b.type, faction: b.faction, x: b.x, y: b.y, tx: b.tx, ty: b.ty, size: b.size, damage: 1 - b.hp / b.maxHp });
  }
}
