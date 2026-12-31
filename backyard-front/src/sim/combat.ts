import { atan2, cos, hypot, sin } from '../shared/dmath';
import { COVER_DAMAGE_MULTIPLIER, UNIT_DEFS, canReach, type WeaponDef } from '../shared/catalog';
import { FOG_HIDDEN, FOG_VISIBLE, TICK_SECONDS, isRival, type Faction } from '../shared/types';
import { edgeDistance, eyesOf, flies, isToySide, sideOf, weaponOf, type SimBuilding, type SimUnit, type Target } from './entities';
import { isLit, openLine } from './light';
import { angleDiff, goBuilding, goPoint, goUnit, halt, turnToward } from './movement';
import { impactHeard, shotHeard, startle } from './sleepers';
import { seconds, type Side, type World } from './world';

const SCAN_TICKS = 5;
/** Half the angle covered by a frontal shield. */
const FRONT_ARC = 1.15;

/** Whether somebody of faction `f` fights `b`: ants against toys, and every army against every other. */
export function foes(f: Faction, b: Target): boolean {
  const mine = sideOf(f), theirs = sideOf(b.faction);
  if (f === 'ants') return theirs !== null || (b.faction === 'neutral' && b.kind === 'unit' && b.vulnerable);
  return mine !== null && (b.faction === 'ants' || (theirs !== null && theirs !== mine));
}

export const hostile = (a: SimUnit | SimBuilding, b: Target): boolean => foes(a.faction, b);

/** Whether the army of `f` has this unit in sight. */
export const spottedBy = (f: Faction, t: SimUnit): boolean => (t.spotted & eyesOf(f)) !== 0;

const QUEEN = UNIT_DEFS.antQueen.aura!;
const RALLY = UNIT_DEFS.sprue.rally!.damage;

/** Whether `a`'s side can currently see `t`. */
export function canSee(w: World, a: SimUnit | SimBuilding, t: Target): boolean {
  if (w.walled && !openLine(w, a.x, a.y, t.x, t.y)) return false;
  if (t.kind === 'unit') {
    if (a.faction === 'ants') return !t.concealed;
    return spottedBy(a.faction, t);
  }
  const side = w.side(a.faction);
  return !side || t.tiles.some((k) => side.fog[k] === FOG_VISIBLE);
}

export function buildingExplored(side: Side, b: SimBuilding): boolean {
  return b.tiles.some((k) => side.fog[k] !== FOG_HIDDEN);
}

export function validTarget(w: World, a: SimUnit | SimBuilding, t: Target | null): t is Target {
  return !!t && !t.dead && hostile(a, t) && reaches(a, t) && worthShooting(weaponOf(a)!, t) && canSee(w, a, t);
}

/** Lets sleeping ants lie, and saves the ammunition where it does nothing. An order can still say otherwise. */
export function worthShooting(weapon: WeaponDef, t: Target): boolean {
  if (t.kind === 'building') return !t.shut && !t.def.crushOnly;
  return !t.asleep && (t.fallen <= 0 || !!weapon.cleans);
}

/** Whether the gun of `a` can point that high (or that low). */
export function reaches(a: SimUnit | SimBuilding, t: Target): boolean {
  const weapon = weaponOf(a);
  return !!weapon && canReach(weapon, flies(t));
}

const pool: SimUnit[] = [];

/** Lower is better. */
function threatScore(a: SimUnit | SimBuilding, weapon: WeaponDef, t: Target, d: number): number {
  let s = d;
  if (d > weapon.range) s += 1.5;
  if (weapon.minRange && d < weapon.minRange) s += 12;
  if (t.kind === 'building') {
    // Flyers have better things to do than gnawing at walls.
    if (flies(a)) return s + 6;
    if (a.faction === 'ants') return s + (t.weapon ? 0.5 : t.type === 'barricade' ? 7 : 3.5);
    // Guns that shoot back come first, walls that merely stand there last.
    return s + (t.type === 'tunnel' ? 1.5 : t.weapon && t.complete ? 1 : t.type === 'barricade' ? 9 : 6);
  }
  if (t.target === a.id) s -= 2.5;
  else if (t.target !== null) s -= 1.2;
  if (a.attacker === t.id) s -= 1.5;
  if (a.faction === 'ants') {
    if (flies(a)) s += t.def.gatherPerSecond ? -3.5 : t.air ? -1 : 0;
    else if (!t.def.weapon) s += t.convoy ? -0.5 : 1;
    else if (t.type === 'worker') s += 0.8;
  } else {
    if (t.air) s += (weapon.vsAir ?? 1) > 1 ? -2.5 : (weapon.vsAir ?? 1) < 1 ? 1.5 : 0;
    if (t.def.frontArmor) s += weapon.indirect ? -2.5 : 2;
    if (t.type === 'antWorker') s += 4;
    else if (t.def.civilian || !t.def.weapon) s += 1.5;
    if (t.fallen > 0) s += 1.5;
    if (t.def.armor >= 2 && (weapon.vsHeavy ?? 1) > 1) s -= 2.5;
    if (t.def.armor >= 2 && weapon.damage - t.def.armor < weapon.damage * 0.75) s += 1.5;
  }
  if (weapon.splash && t.kind === 'unit') s -= Math.min(2, t.hp / 200);
  return s;
}

/**
 * Best enemy within `radius` (edge distance). Scans are staggered; between
 * scans the current target is kept while it stays valid.
 */
export function pickTarget(w: World, a: SimUnit | SimBuilding, radius: number, buildings: boolean): Target | null {
  const weapon = weaponOf(a);
  if (!weapon) return null;
  let cur = w.target(a.target);
  const provoked = a.attackerTick > w.tick - seconds(3);
  if (!validTarget(w, a, cur) || edgeDistance(a.x, a.y, cur) > radius + (provoked ? 6 : 2)) cur = null;
  if (w.tick < a.scanTick) return cur;
  a.scanTick = w.tick + SCAN_TICKS + (a.id & 1);
  let best: Target | null = null, bestS = Infinity;
  const consider = (t: Target, d: number) => {
    let s = threatScore(a, weapon, t, d);
    if (t === cur) s -= 1.6;
    if (s < bestS) {
      bestS = s;
      best = t;
    }
  };
  for (const v of w.near(a.x, a.y, radius + 1, pool)) {
    if (!hostile(a, v) || !canReach(weapon, v.air) || !worthShooting(weapon, v) || !canSee(w, a, v)) continue;
    const d = edgeDistance(a.x, a.y, v);
    if (d <= radius) consider(v, d);
  }
  if (provoked) {
    const t = w.target(a.attacker);
    if (validTarget(w, a, t)) {
      const d = edgeDistance(a.x, a.y, t);
      if (d <= radius + 5) consider(t, d);
    }
  }
  if (buildings && canReach(weapon, false)) {
    for (const b of w.buildingList) {
      if (b.dead || b.type === 'mound' || !hostile(a, b) || !worthShooting(weapon, b)) continue;
      const d = edgeDistance(a.x, a.y, b);
      if (d <= radius && canSee(w, a, b)) consider(b, d);
    }
  }
  return best;
}

export type EngageResult = 'attacking' | 'chasing' | 'holding';

/** Attack a target, closing in (or backing off, for lobbers) when allowed. */
export function engage(w: World, u: SimUnit, t: Target, chase: boolean): EngageResult {
  const weapon = u.def.weapon!;
  const d = edgeDistance(u.x, u.y, t);
  const wasAttacking = u.target === t.id && u.activity === 'attacking';
  u.target = t.id;
  const range = weapon.range;
  if (weapon.minRange && d < weapon.minRange) {
    if (chase) {
      const away = atan2(u.y - t.y, u.x - t.x);
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
        const step = weapon.minRange - d + 1.4;
        const x = u.x + cos(away + turn) * step, y = u.y + sin(away + turn) * step;
        if (!w.nav.circleFree(x, y, u.radius)) continue;
        goPoint(w, u, x, y);
        u.activity = 'moving';
        return 'chasing';
      }
    }
    halt(u);
    return 'holding';
  }
  if (d <= (wasAttacking ? range : range * 0.96) && (!w.walled || openLine(w, u.x, u.y, t.x, t.y))) {
    halt(u);
    u.anchored = true;
    u.lookAt = atan2(t.y - u.y, t.x - u.x);
    u.activity = 'attacking';
    const facing = u.def.turret ? u.aim : u.facing;
    if (u.cooldown <= 0 && (weapon.selfDestruct || angleDiff(facing, u.lookAt) < 0.45)) {
      fire(w, u, weapon, t);
      u.cooldown = weapon.cooldown;
    }
    return 'attacking';
  }
  if (!chase) {
    halt(u);
    return 'holding';
  }
  if (t.kind === 'unit') goUnit(w, u, t);
  else goBuilding(w, u, t);
  u.activity = 'moving';
  return 'chasing';
}

/** Shoot at whatever is in range without breaking stride (turrets, armed convoys, cornered workers). */
export function fireInPassing(w: World, u: SimUnit, buildings: boolean): void {
  const weapon = u.def.weapon;
  if (!weapon) return;
  const t = pickTarget(w, u, weapon.range, buildings);
  u.target = t ? t.id : null;
  if (!t) return;
  if (weapon.minRange && edgeDistance(u.x, u.y, t) < weapon.minRange) return;
  if (edgeDistance(u.x, u.y, t) > weapon.range) return;
  u.lookAt = atan2(t.y - u.y, t.x - u.x);
  if (u.cooldown <= 0 && (!u.def.turret || angleDiff(u.aim, u.lookAt) < 0.3)) {
    fire(w, u, weapon, t);
    u.cooldown = weapon.cooldown;
  }
}

export function fire(w: World, a: SimUnit | SimBuilding, weapon: WeaponDef, t: Target): void {
  a.lastAttackTick = w.tick;
  // Aim at the near side of structures so impacts show on the wall, not inside it.
  let tx = t.x, ty = t.y;
  if (t.kind === 'building') {
    tx = Math.max(t.tx + 0.3, Math.min(t.tx + t.size - 0.3, a.x));
    ty = Math.max(t.ty + 0.3, Math.min(t.ty + t.size - 0.3, a.y));
  }
  const travel = weapon.projectileSpeed ? Math.max(0.05, hypot(tx - a.x, ty - a.y) / weapon.projectileSpeed) : 0;
  w.emit({ type: 'shot', shot: weapon.shot, source: a.id, faction: a.faction, from: { x: a.x, y: a.y }, to: { x: tx, y: ty }, target: t.id, travel, splash: weapon.splash ?? 0 });
  if (isToySide(a.faction)) shotHeard(w, weapon.shot, a.x, a.y, a.id);
  if (weapon.selfDestruct && a.kind === 'unit') return popFoam(w, a);
  if (travel === 0) {
    if (weapon.splash) blast(w, weapon, a.faction, a.id, tx, ty, t, a);
    else hurt(w, t, weaponDamage(weapon, t), weapon, a.faction, a.id, a);
  } else {
    w.projectiles.push({ shot: weapon.shot, weapon, source: a.id, faction: a.faction, fromX: a.x, fromY: a.y, x: tx, y: ty, target: t.id, impactTick: w.tick + Math.max(1, Math.round(travel / TICK_SECONDS)) });
  }
}

/** A Pop-Up Bot opens its lid: one burst around itself, and it is spent. */
export function popFoam(w: World, u: SimUnit): void {
  const weapon = u.def.weapon!;
  u.lastAttackTick = w.tick;
  w.emit({ type: 'impact', shot: weapon.shot, x: u.x, y: u.y, splash: weapon.splash ?? 0 });
  impactHeard(w, weapon.shot, u.x, u.y, u.id);
  blast(w, weapon, u.faction, u.id, u.x, u.y, null, u);
  w.expend(u);
}

function weaponDamage(weapon: WeaponDef, t: Target): number {
  let m = 1;
  if (t.kind === 'building') m = weapon.vsBuilding ?? 1;
  else if (t.air) m = weapon.vsAir ?? 1;
  else if (t.def.armor >= 2) m = weapon.vsHeavy ?? 1;
  else if (t.def.armor === 0) m = weapon.vsLight ?? 1;
  return weapon.damage * m;
}

const splashPool: SimUnit[] = [];

export function blast(w: World, weapon: WeaponDef, faction: SimUnit['faction'], source: number, x: number, y: number, primary: Target | null, from: { x: number; y: number }): void {
  const r = weapon.splash!;
  const hits = (t: Target) => canReach(weapon, flies(t)) && foes(faction, t);
  for (const v of [...w.near(x, y, r + 0.9, splashPool)]) {
    if (!hits(v)) continue;
    const d = edgeDistance(x, y, v);
    if (v !== primary && d > r) continue;
    const k = v === primary ? 1 : 1 - 0.55 * (d / r);
    hurt(w, v, weaponDamage(weapon, v) * k, weapon, faction, source, from);
  }
  for (const b of w.buildingList) {
    if (b.dead || !hits(b)) continue;
    const d = edgeDistance(x, y, b);
    if (b !== primary && d > r) continue;
    hurt(w, b, weaponDamage(weapon, b) * (b === primary ? 1 : 0.5), weapon, faction, source, from);
  }
}

/** Sticky feet; the big ones pull free sooner. */
export function slowDown(w: World, u: SimUnit, secs: number): void {
  if (u.air || u.dead) return;
  u.slowUntil = Math.max(u.slowUntil, w.tick + seconds(u.def.armor >= 3 ? secs * 0.5 : secs));
}

/** Does the head plate of `t` stand between it and a shot coming from there? */
export function shielded(t: Target, weapon: WeaponDef, from: { x: number; y: number }): boolean {
  if (t.kind !== 'unit' || !t.def.frontArmor || weapon.indirect) return false;
  const away = hypot(from.x - t.x, from.y - t.y);
  return away > 0.05 && angleDiff(t.facing, atan2(from.y - t.y, from.x - t.x)) < FRONT_ARC;
}

export function hurt(w: World, t: Target, raw: number, weapon: WeaponDef, faction: SimUnit['faction'], source: number, from: { x: number; y: number }): void {
  if (t.dead) return;
  if (t.kind === 'unit' ? t.fallen > 0 && !weapon.cleans : t.def.crushOnly) return t.kind === 'building' ? bounceOff(w, t) : undefined;
  let dmg = raw * (faction === 'ants' ? w.antDamage : isRival(faction) ? w.rivalDamage : 1);
  if (t.kind === 'unit') {
    if (t.inCover && weapon.shot !== 'bite') dmg *= COVER_DAMAGE_MULTIPLIER;
    if (t.empowered) dmg *= QUEEN.damageTaken;
    if (t.asleep) {
      // Caught in its sleep, and awake right after.
      dmg *= 2;
      startle(w, t, source, 2);
    }
    if (shielded(t, weapon, from)) {
      dmg *= t.def.frontArmor!;
      if (w.tick - t.deflectTick > 6) {
        t.deflectTick = w.tick;
        w.emit({ type: 'deflected', id: t.id, x: t.x, y: t.y, facing: t.facing });
      }
    }
    if (weapon.slow) slowDown(w, t, weapon.slow);
  }
  const by = w.units.get(source);
  if (by?.empowered) dmg *= QUEEN.damageDealt;
  if (by?.rallied) dmg *= RALLY;
  dmg = Math.max(1, dmg - t.def.armor);
  if (t.kind === 'building' && t.shut) {
    dmg = 0;
    bounceOff(w, t);
  }
  t.attacker = source;
  t.attackerTick = w.tick;
  applyDamage(w, t, dmg, !!weapon.cleans);
  w.underAttack(t);
}

/** Tell the player why nothing happens, now and then. */
function bounceOff(w: World, b: SimBuilding): void {
  if (w.tick < w.shutNotice) return;
  w.shutNotice = w.tick + seconds(8);
  w.emit({ type: 'capShut', id: b.id, x: b.x, y: b.y });
}

/** Damage without an attacker (water) also goes through here. */
export function applyDamage(w: World, t: Target, amount: number, cleans = true): void {
  if (t.dead) return;
  t.hp -= amount;
  t.lastHitTick = w.tick;
  if (t.hp > 0) return;
  if (t.kind === 'building') w.killBuilding(t);
  else if (t.risesLeft > 0 && !cleans && !isLit(w, t.x, t.y)) fall(w, t);
  else w.killUnit(t);
}

/** Down, but the thing on its back is not done with it. */
function fall(w: World, u: SimUnit): void {
  u.risesLeft--;
  u.hp = 1;
  u.fallen = 1;
  u.riseTick = w.tick + seconds(u.def.rises!.after);
  u.target = null;
  u.activity = 'idle';
  halt(u);
  w.emit({ type: 'antFell', id: u.id, x: u.x, y: u.y });
}

/** Returns true while a Hollow Ant is on the ground. Light finishes it there. */
export function lieDown(w: World, u: SimUnit): boolean {
  if (u.fallen <= 0) return false;
  halt(u);
  u.activity = 'idle';
  if ((w.tick + u.id) % 4 === 0 && isLit(w, u.x, u.y)) {
    w.killUnit(u);
    return true;
  }
  const { after, hp } = u.def.rises!;
  u.fallen = Math.max(0.001, (u.riseTick - w.tick) / seconds(after));
  if (w.tick < u.riseTick) return true;
  u.fallen = 0;
  u.hp = Math.round(u.maxHp * hp);
  u.cooldown = 0.8;
  u.attackerTick = -9999;
  w.emit({ type: 'antRose', id: u.id, x: u.x, y: u.y });
  return true;
}

export function updateProjectiles(w: World): void {
  if (!w.projectiles.length) return;
  const due = w.projectiles.filter((p) => p.impactTick <= w.tick);
  if (!due.length) return;
  w.projectiles = w.projectiles.filter((p) => p.impactTick > w.tick);
  for (const p of due) {
    const t = w.target(p.target);
    // Hits a target that is still close to where the shot was aimed.
    // Anti-air globs curve after their target; only leaving early helps.
    const near = t && edgeDistance(p.x, p.y, t) < (p.weapon.targets === 'air' ? 6 : p.weapon.splash ? 0.8 : 1.1) ? t : null;
    const x = near && near.kind === 'unit' ? near.x : p.x, y = near && near.kind === 'unit' ? near.y : p.y;
    w.emit({ type: 'impact', shot: p.shot, x, y, splash: p.weapon.splash ?? 0 });
    if (isToySide(p.faction)) impactHeard(w, p.shot, x, y, p.source);
    const from = { x: p.fromX, y: p.fromY };
    if (p.weapon.splash) blast(w, p.weapon, p.faction, p.source, x, y, near, from);
    else if (near) hurt(w, near, weaponDamage(p.weapon, near), p.weapon, p.faction, p.source, from);
  }
}

const lanes: SimUnit[] = [];

/** Every other slit of a bunker picks its own target. */
function sideGuns(w: World, b: SimBuilding, weapon: WeaponDef, first: Target): void {
  const others = w
    .near(b.x, b.y, weapon.range + 1.5, lanes)
    .filter((v) => v !== first && validTarget(w, b, v) && edgeDistance(b.x, b.y, v) <= weapon.range)
    .sort((x, y) => edgeDistance(b.x, b.y, x) - edgeDistance(b.x, b.y, y) || x.id - y.id)
    .slice(0, weapon.multi! - 1);
  for (const v of others) fire(w, b, weapon, v);
}

/** Gun nests, zappers, towers and bunkers. */
export function updateEmplacement(w: World, b: SimBuilding): void {
  const { weapon } = b;
  if (!weapon || !b.complete || b.flooded) return;
  if (b.cooldown > 0) b.cooldown -= TICK_SECONDS;
  const t = pickTarget(w, b, weapon.range, false);
  b.target = t ? t.id : null;
  if (!t) return;
  const want = atan2(t.y - b.y, t.x - b.x);
  b.aim = turnToward(b.aim, want, 7 * TICK_SECONDS);
  const anyAngle = weapon.shot === 'zap' || !!weapon.multi;
  if (b.cooldown <= 0 && edgeDistance(b.x, b.y, t) <= weapon.range && (anyAngle || angleDiff(b.aim, want) < 0.3)) {
    fire(w, b, weapon, t);
    if (weapon.multi) sideGuns(w, b, weapon, t);
    b.cooldown = weapon.cooldown;
  }
}

const allies: SimUnit[] = [];

/** Rouse friends around a unit that spotted or was hit by something. */
export function friendsNear(w: World, u: SimUnit, r: number): SimUnit[] {
  return w.near(u.x, u.y, r, allies).filter((v) => v !== u && v.faction === u.faction);
}
