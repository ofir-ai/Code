import { engage, pickTarget } from './combat';
import type { SimUnit } from './entities';
import { goPoint, halt } from './movement';
import type { World } from './world';

/** First cut: every ant guards its spawn point. */
export function updateAnt(w: World, u: SimUnit): void {
  const t = pickTarget(w, u, u.def.vision, true);
  if (t) {
    engage(w, u, t, true);
    return;
  }
  u.target = null;
  const a = u.ant!;
  if (Math.hypot(a.homeX - u.x, a.homeY - u.y) > 2) {
    goPoint(w, u, a.homeX, a.homeY);
    u.activity = 'moving';
  } else {
    halt(u);
    u.activity = 'idle';
  }
}
