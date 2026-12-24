import { FOG_EXPLORED, FOG_HIDDEN, FOG_VISIBLE } from '../shared/types';
import { isPlayerSide, type SimUnit } from './entities';
import { seconds, type World } from './world';

const SPOT_CONCEALED = 4;
const near: SimUnit[] = [];

/** What the player side sees, plus who is spotted in tall grass. */
export class Fog {
  private readonly next: Uint8Array;

  constructor(private readonly w: World) {
    this.next = new Uint8Array(w.state.fog.length);
  }

  update(): void {
    const w = this.w;
    const { fog } = w.state;
    const next = this.next;
    next.fill(0);
    const scale = w.mission.rules.visionScale ?? 1;
    for (const u of w.unitList) if (!u.dead && isPlayerSide(u.faction)) this.stamp(u.x, u.y, u.def.vision * scale);
    // Whoever attacks out of the dark gives away its position.
    for (const u of w.unitList) if (!u.dead && u.faction === 'ants' && u.lastAttackTick > w.tick - seconds(1.5)) this.stamp(u.x, u.y, 1.6);
    for (const b of w.buildingList) {
      if (b.dead || !isPlayerSide(b.faction)) continue;
      const base = b.complete ? b.def.vision : Math.min(3, b.def.vision);
      this.stamp(b.x, b.y, b.type === 'lightpost' ? base : base * scale + b.size / 2);
    }
    if (w.reveals.length) {
      w.reveals = w.reveals.filter((r) => r.until > w.tick);
      for (const r of w.reveals) this.stamp(r.x, r.y, r.radius);
    }
    let changed = false;
    for (let k = 0; k < fog.length; k++) {
      const v = next[k] ? FOG_VISIBLE : fog[k] === FOG_HIDDEN ? FOG_HIDDEN : FOG_EXPLORED;
      if (v !== fog[k]) {
        fog[k] = v;
        changed = true;
      }
    }
    if (changed) w.state.fogVersion++;
    this.spot();
  }

  private stamp(x: number, y: number, r: number): void {
    const { width: W, height: H } = this.w.terrain;
    const next = this.next;
    const y0 = Math.max(0, Math.ceil(y - r - 0.5)), y1 = Math.min(H - 1, Math.floor(y + r - 0.5));
    for (let j = y0; j <= y1; j++) {
      const dy = j + 0.5 - y;
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const x0 = Math.max(0, Math.ceil(x - half - 0.5)), x1 = Math.min(W - 1, Math.floor(x + half - 0.5));
      if (x1 >= x0) next.fill(1, j * W + x0, j * W + x1 + 1);
    }
  }

  /** Tall grass hides units until an enemy comes close or they open fire. */
  private spot(): void {
    const w = this.w;
    for (const u of w.unitList) {
      if (u.dead) continue;
      const k = w.nav.tileAt(u.x, u.y);
      let hidden = false;
      if (w.terrain.conceal[k] && !u.def.vehicle && u.lastAttackTick < w.tick - seconds(2)) {
        hidden = true;
        const ants = u.faction === 'ants';
        for (const v of w.near(u.x, u.y, SPOT_CONCEALED, near)) {
          if (ants ? isPlayerSide(v.faction) : v.faction === 'ants') {
            hidden = false;
            break;
          }
        }
      }
      u.concealed = hidden;
      if (u.faction === 'ants') u.spotted = !hidden && w.state.fog[k] === FOG_VISIBLE;
      else u.spotted = !hidden;
    }
  }
}
