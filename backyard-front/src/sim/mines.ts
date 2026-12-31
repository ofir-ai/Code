import { hypot } from '../shared/dmath';
import { MINE } from '../shared/catalog';
import type { Faction, SideId } from '../shared/types';
import { blast, foes } from './combat';
import { eyesOf, sideOf, type SimMine, type SimUnit } from './entities';
import { impactHeard } from './sleepers';
import { seconds, type World } from './world';

/** Snap-cap mines: laid by Sweepers, hidden from the other armies, found and taken apart by their Sweepers. */

const near: SimUnit[] = [];
const MINE_TICKS = 2;
/** Mines closer together than this would set each other off. */
export const MINE_GAP = 1.4;

export function layMine(w: World, side: SideId, x: number, y: number): SimMine {
  const id = w.newId();
  const m: SimMine = { id, faction: side, x, y, armed: false, known: false, armTick: w.tick + seconds(MINE.arm), found: 0 };
  w.mines.set(id, m);
  w.emit({ type: 'minePlaced', id, faction: side, x, y });
  return m;
}

/** A mine from before the mission. Nobody hears it being laid. */
export function buryMine(w: World, side: SideId, x: number, y: number): void {
  const id = w.newId();
  w.mines.set(id, { id, faction: side, x, y, armed: true, known: false, armTick: 0, found: 0 });
}

export function clearMine(w: World, m: SimMine): void {
  w.mines.delete(m.id);
  w.emit({ type: 'mineCleared', id: m.id, faction: m.faction, x: m.x, y: m.y });
}

/** Does the army of `f` know that this mine is there? */
export const knowsMine = (f: Faction, m: SimMine): boolean => sideOf(f) === m.faction || (sideOf(f) !== null && (m.found & eyesOf(f)) !== 0);

export function mineCloseTo(w: World, x: number, y: number, r: number): boolean {
  for (const m of w.mines.values()) if (hypot(m.x - x, m.y - y) < r) return true;
  return false;
}

/** The closest enemy mine this unit knows of. */
export function enemyMine(w: World, u: SimUnit, x: number, y: number, r: number): SimMine | null {
  let best: SimMine | null = null, bestD = r;
  for (const m of w.mines.values()) {
    if (sideOf(u.faction) === m.faction || !knowsMine(u.faction, m)) continue;
    const d = hypot(m.x - x, m.y - y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

export function updateMines(w: World): void {
  if (!w.mines.size || w.tick % MINE_TICKS) return;
  if (w.tick % 6 === 0) detect(w);
  for (const m of [...w.mines.values()]) {
    if (!m.armed) {
      m.armed = w.tick >= m.armTick;
      continue;
    }
    for (const v of w.near(m.x, m.y, MINE.reach + 0.6, near)) {
      // Those who know mines know where to put their feet.
      if (v.air || v.stranded || v.asleep || v.fallen > 0 || v.def.mines || !foes(m.faction, v)) continue;
      if (hypot(v.x - m.x, v.y - m.y) > MINE.reach + Math.max(0, v.radius - 0.4)) continue;
      blow(w, m, v.faction);
      break;
    }
  }
}

function blow(w: World, m: SimMine, by: Faction): void {
  w.mines.delete(m.id);
  w.emit({ type: 'mineBlown', id: m.id, faction: m.faction, by, x: m.x, y: m.y });
  impactHeard(w, 'mine', m.x, m.y, 0);
  blast(w, MINE.weapon, m.faction, 0, m.x, m.y, null, m);
}

function detect(w: World): void {
  if (!w.mines.size) return;
  const seekers = w.unitList.filter((v) => v.def.detects && !v.dead && !v.stranded);
  for (const m of w.mines.values()) {
    for (const v of seekers) {
      const by = sideOf(v.faction);
      if (!by || knowsMine(by, m) || hypot(v.x - m.x, v.y - m.y) > v.def.detects!) continue;
      m.found |= eyesOf(by);
      if (by === 'player' || m.faction === 'player') m.known = true;
      w.emit({ type: 'mineFound', id: m.id, faction: m.faction, by, x: m.x, y: m.y });
    }
  }
}
