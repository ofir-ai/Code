import { cos, hypot, sin, sq } from '../shared/dmath';
import { HEADLIGHT_RADIUS, LIGHT_RADIUS } from '../shared/catalog';
import type { Lighting } from '../shared/types';
import { isToySide } from './entities';
import { TERRAIN_EARTH, type World } from './world';

/** Where light falls, and what solid earth hides. */

const DARK: ReadonlySet<Lighting> = new Set<Lighting>(['night', 'shed', 'burrow', 'mist', 'tv']);
export const isDark = (l: Lighting): boolean => DARK.has(l);

const within = (ax: number, ay: number, bx: number, by: number, r: number): boolean => sq(ax - bx) + sq(ay - by) <= r * r;

/** By day everything is lit. In the dark only lamps, Light Posts and Flare Kites help. */
export function isLit(w: World, x: number, y: number): boolean {
  if (!w.dark) return true;
  for (const l of w.lamps) if (within(l.x, l.y, x, y, LIGHT_RADIUS)) return true;
  for (const b of w.buildingList) if (b.type === 'lightpost' && b.complete && !b.dead && !b.flooded && isToySide(b.faction) && within(b.x, b.y, x, y, LIGHT_RADIUS)) return true;
  // A machine that is being walked home has its headlight on.
  for (const h of w.hazards) if (h.escorted && (h.phase === 'running' || h.phase === 'halted') && within(h.x + cos(h.facing) * 5, h.y + sin(h.facing) * 5, x, y, HEADLIGHT_RADIUS)) return true;
  for (const r of w.reveals) if (r.light && r.until > w.tick && within(r.x, r.y, x, y, r.radius)) return true;
  return false;
}

/** Straight line that no solid earth cuts. Everything else is low enough to look over. */
export function openLine(w: World, ax: number, ay: number, bx: number, by: number): boolean {
  if (!w.walled) return true;
  const { surface, width } = w.terrain;
  const n = Math.ceil(hypot(bx - ax, by - ay) * 2.5);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (surface[Math.floor(ay + (by - ay) * t) * width + Math.floor(ax + (bx - ax) * t)] === TERRAIN_EARTH) return false;
  }
  return true;
}
