import { COVER_DAMAGE_MULTIPLIER, type WeaponDef } from '../shared/catalog';
import type { ShotKind } from '../shared/events';
import { FOG_HIDDEN, FOG_VISIBLE, TICK_SECONDS } from '../shared/types';
import { edgeDistance, isPlayerSide, type SimBuilding, type SimUnit, type Target } from './entities';
import { angleDiff, goBuilding, goPoint, goUnit, halt, turnToward } from './movement';
import { seconds, type World } from './world';

const SCAN_TICKS = 5;

export function hostile(a: SimUnit | SimBuilding, b: Target): boolean {
  if (a.faction === 'ants') return isPlayerSide(b.faction) || (b.faction === 'neutral' && b.kind === 'unit' && b.vulnerable);
  return isPlayerSide(a.faction) && b.faction === 'ants';
}

/** Whether `a`'s side can currently see `t`. */
export function canSee(w: World, a: SimUnit | SimBuilding, t: Target): boolean {
  if (t.kind === 'unit') {
    if (a.faction === 'ants') return !t.concealed;
    return t.spotted;
  }
  if (a.faction === 'ants') return true;
  return t.tiles.some((k) => w.state.fog[k] === FOG_VISIBLE);
}

export function buildingExplored(w: World, b: SimBuilding): boolean {
  return b.tiles.some((k) => w.state.fog[k] !== FOG_HIDDEN);
}

export function validTarget(w: World, a: SimUnit | SimBuilding, t: Target | null): t is Target {
  return !!t && !t.dead && hostile(a, t) && canSee(w, a, t);
}

const pool: SimUnit[] = [];

/** Lower is better. */
function threatScore(a: SimUnit | SimBuilding, weapon: WeaponDef, t: Target, d: number): number {
  let s = d;
  if (d > weapon.range) s += 1.5;
  if (weapon.minRange && d < weapon.minRange) s += 12;
  if (t.kind === 'building') {
    if (a.faction === 'ants') return s + (t.def.weapon ? 0.5 : t.type === 'barricade' ? 7 : 3.5);
    return s + 6;
  }
  if (t.target === a.id) s -= 2.5;
  else if (t.target !== null) s -= 1.2;
  if (a.attacker === t.id) s -= 1.5;
  if (a.faction === 'ants') {
    if (!t.def.weapon) s += t.convoy ? -0.5 : 1;
    else if (t.type === 'worker') s += 0.8;
  } else {
    if (t.type === 'antWorker') s += 4;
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
  const weapon = a.def.weapon;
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
    if (!hostile(a, v) || !canSee(w, a, v)) continue;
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
  if (buildings) {
    for (const b of w.buildingList) {
      if (b.dead || b.type === 'mound' || !hostile(a, b)) continue;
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
      const away = Math.atan2(u.y - t.y, u.x - t.x);
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
        const step = weapon.minRange - d + 1.4;
        const x = u.x + Math.cos(away + turn) * step, y = u.y + Math.sin(away + turn) * step;
        if (!w.nav.circleFree(x, y, u.radius)) continue;
        goPoint(w, u, x, y);
        u.activity = 'moving';
        return 'chasing';
      }
    }
    halt(u);
    return 'holding';
  }
  if (d <= (wasAttacking ? range : range * 0.96)) {
    halt(u);
    u.anchored = true;
    u.lookAt = Math.atan2(t.y - u.y, t.x - u.x);
    u.activity = 'attacking';
    const facing = u.type === 'tank' ? u.aim : u.facing;
    if (u.cooldown <= 0 && angleDiff(facing, u.lookAt) < 0.45) {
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
  u.lookAt = Math.atan2(t.y - u.y, t.x - u.x);
  if (u.cooldown <= 0 && (u.type !== 'tank' || angleDiff(u.aim, u.lookAt) < 0.3)) {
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
  const travel = weapon.projectileSpeed ? Math.max(0.05, Math.hypot(tx - a.x, ty - a.y) / weapon.projectileSpeed) : 0;
  w.emit({ type: 'shot', shot: weapon.shot, source: a.id, faction: a.faction, from: { x: a.x, y: a.y }, to: { x: tx, y: ty }, target: t.id, travel, splash: weapon.splash ?? 0 });
  if (travel === 0) {
    if (weapon.splash) blast(w, weapon, a.faction, a.id, tx, ty, t);
    else hurt(w, t, weaponDamage(weapon, t), weapon.shot, a.faction, a.id);
  } else {
    w.projectiles.push({ shot: weapon.shot, weapon, source: a.id, faction: a.faction, fromX: a.x, fromY: a.y, x: tx, y: ty, target: t.id, impactTick: w.tick + Math.max(1, Math.round(travel / TICK_SECONDS)) });
  }
}

function weaponDamage(weapon: WeaponDef, t: Target): number {
  let m = 1;
  if (t.kind === 'building') m = weapon.vsBuilding ?? 1;
  else if (t.def.armor >= 2) m = weapon.vsHeavy ?? 1;
  else if (t.def.armor === 0) m = weapon.vsLight ?? 1;
  return weapon.damage * m;
}

const splashPool: SimUnit[] = [];

function blast(w: World, weapon: WeaponDef, faction: SimUnit['faction'], source: number, x: number, y: number, primary: Target | null): void {
  const r = weapon.splash!;
  const side = isPlayerSide(faction);
  const hits = (t: Target) => (side ? t.faction === 'ants' : isPlayerSide(t.faction) || (t.kind === 'unit' && t.vulnerable));
  for (const v of [...w.near(x, y, r + 0.9, splashPool)]) {
    if (!hits(v)) continue;
    const d = edgeDistance(x, y, v);
    if (v !== primary && d > r) continue;
    const k = v === primary ? 1 : 1 - 0.55 * (d / r);
    hurt(w, v, weaponDamage(weapon, v) * k, weapon.shot, faction, source);
  }
  for (const b of w.buildingList) {
    if (b.dead || !hits(b)) continue;
    const d = edgeDistance(x, y, b);
    if (b !== primary && d > r) continue;
    hurt(w, b, weaponDamage(weapon, b) * (b === primary ? 1 : 0.5), weapon.shot, faction, source);
  }
}

export function hurt(w: World, t: Target, raw: number, shot: ShotKind, from: SimUnit['faction'], source: number): void {
  if (t.dead) return;
  let dmg = raw * (from === 'ants' ? w.antDamage : 1);
  if (t.kind === 'unit' && t.inCover && shot !== 'bite') dmg *= COVER_DAMAGE_MULTIPLIER;
  dmg = Math.max(1, dmg - t.def.armor);
  t.attacker = source;
  t.attackerTick = w.tick;
  applyDamage(w, t, dmg);
  w.underAttack(t);
}

/** Damage without an attacker (water) also goes through here. */
export function applyDamage(w: World, t: Target, amount: number): void {
  if (t.dead) return;
  t.hp -= amount;
  t.lastHitTick = w.tick;
  if (t.hp > 0) return;
  if (t.kind === 'unit') w.killUnit(t);
  else w.killBuilding(t);
}

export function updateProjectiles(w: World): void {
  if (!w.projectiles.length) return;
  const due = w.projectiles.filter((p) => p.impactTick <= w.tick);
  if (!due.length) return;
  w.projectiles = w.projectiles.filter((p) => p.impactTick > w.tick);
  for (const p of due) {
    const t = w.target(p.target);
    // Hits a target that is still close to where the shot was aimed.
    const near = t && edgeDistance(p.x, p.y, t) < (p.weapon.splash ? 0.8 : 1.1) ? t : null;
    const x = near && near.kind === 'unit' ? near.x : p.x, y = near && near.kind === 'unit' ? near.y : p.y;
    w.emit({ type: 'impact', shot: p.shot, x, y, splash: p.weapon.splash ?? 0 });
    if (p.weapon.splash) blast(w, p.weapon, p.faction, p.source, x, y, near);
    else if (near) hurt(w, near, weaponDamage(p.weapon, near), p.shot, p.faction, p.source);
  }
}

/** Gun nests and zappers. */
export function updateEmplacement(w: World, b: SimBuilding): void {
  const weapon = b.def.weapon;
  if (!weapon || !b.complete || b.flooded) return;
  if (b.cooldown > 0) b.cooldown -= TICK_SECONDS;
  const t = pickTarget(w, b, weapon.range, false);
  b.target = t ? t.id : null;
  if (!t) return;
  const want = Math.atan2(t.y - b.y, t.x - b.x);
  b.aim = turnToward(b.aim, want, 7 * TICK_SECONDS);
  if (b.cooldown <= 0 && edgeDistance(b.x, b.y, t) <= weapon.range && (weapon.shot === 'zap' || angleDiff(b.aim, want) < 0.3)) {
    fire(w, b, weapon, t);
    b.cooldown = weapon.cooldown;
  }
}

const allies: SimUnit[] = [];

/** Rouse friends around a unit that spotted or was hit by something. */
export function friendsNear(w: World, u: SimUnit, r: number): SimUnit[] {
  return w.near(u.x, u.y, r, allies).filter((v) => v !== u && v.faction === u.faction);
}
