import { hypot } from '../shared/dmath';
import type { ShotKind } from '../shared/events';
import { isToySide, type SimUnit } from './entities';
import type { World } from './world';

/** Sleeping ants and soldiers: what wakes them, and how one wakes the next. */

/** How far a shot is heard where it is fired. Water makes no noise worth waking up for. */
const LOUD: Partial<Record<ShotKind, number>> = { rifle: 7, mg: 8, lob: 4, cannon: 11, zap: 7, foam: 4, flak: 10, bite: 1.5, snipe: 9, rocket: 7 };
/** And where it lands. */
const BANG: Partial<Record<ShotKind, number>> = { lob: 10, cannon: 9, foam: 5, rocket: 8, mine: 11 };
const STEPS_FOOT = 1.9;
const STEPS_VEHICLE = 3.6;
const NUDGE = 2.6;

const near: SimUnit[] = [];
const kin: SimUnit[] = [];

/** Wakes up a moment later; the first cause counts. */
export function startle(w: World, u: SimUnit, by: number, delay: number): void {
  if (!u.asleep || u.dead) return;
  const at = w.tick + Math.max(1, delay);
  if (u.wakeTick >= 0 && u.wakeTick <= at) return;
  u.wakeTick = at;
  if (by) u.wakeBy = by;
}

function noise(w: World, x: number, y: number, r: number, by: number): void {
  if (!w.sleepers) return;
  for (const v of w.near(x, y, r, near)) if (v.asleep) startle(w, v, by, 6 + w.rng.int(16));
}

export const shotHeard = (w: World, shot: ShotKind, x: number, y: number, by: number): void => noise(w, x, y, LOUD[shot] ?? 0, by);
export const impactHeard = (w: World, shot: ShotKind, x: number, y: number, by: number): void => noise(w, x, y, BANG[shot] ?? 0, by);

export function updateSleepers(w: World): void {
  if (!w.sleepers || w.tick % 2) return;
  let left = 0;
  for (const u of w.unitList) {
    if (u.dead || !u.asleep) continue;
    left++;
    if (u.wakeTick >= 0) {
      if (w.tick >= u.wakeTick) wake(w, u);
      continue;
    }
    if ((w.tick >> 1) % 2 !== (u.id & 1)) continue;
    // Standing still next to one is safe; walking past is not.
    for (const v of w.near(u.x, u.y, STEPS_VEHICLE, near)) {
      if (!isToySide(v.faction) || v.faction === u.faction || v.air || v.stranded || hypot(v.vx, v.vy) < 0.4) continue;
      if (!v.def.vehicle && hypot(v.x - u.x, v.y - u.y) > STEPS_FOOT) continue;
      startle(w, u, v.id, 8);
      break;
    }
  }
  w.sleepers = left;
}

function wake(w: World, u: SimUnit): void {
  u.asleep = false;
  u.wakeTick = -1;
  if (u.wakeBy) {
    u.attacker = u.wakeBy;
    u.attackerTick = w.tick;
  }
  w.emit({ type: 'antWoke', id: u.id, unit: u.type, tag: u.tag, x: u.x, y: u.y });
  for (const v of w.near(u.x, u.y, NUDGE, kin)) if (v.asleep) startle(w, v, u.wakeBy, 16 + w.rng.int(16));
}
