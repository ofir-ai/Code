import { hypot } from '../shared/dmath';
import { BUILDING_DEFS, HEROES, MAX_QUEUE, UNIT_DEFS, UPGRADE_DEFS } from '../shared/catalog';
import type { Command } from '../shared/commands';
import type { CommanderDef, CommanderLevel } from '../shared/mission';
import { Rng } from '../shared/rng';
import { FOG_HIDDEN, FOG_VISIBLE, type PlayerBuildingType, type PlayerUnitType, type SideId, type UpgradeId, type Vec2 } from '../shared/types';
import { buildingExplored, foes, spottedBy } from './combat';
import { buildProblem, checkPlacement, hasUpgrade, issueCommand, supportProblem, trainProblem, upgradeProblem } from './commands';
import { nodeReachable } from './economy';
import { sideOf, type SimBuilding, type SimNode, type SimUnit } from './entities';
import { mineCloseTo } from './mines';
import { seconds, type Side, type World } from './world';

/**
 * Leads one toy army without a person: gathers, builds, trains, defends,
 * scouts and attacks. It gives the same commands a player gives, pays the same
 * prices and looks only at what its own army sees. The one thing it is told is
 * where the others started, which every map shows in its briefing anyway.
 *
 * Between several armies each attack goes against one of them: rather a close
 * one than a far one, rather whoever came by last, and seldom the same twice.
 */

interface Temper {
  /** Seconds between two decisions. */
  pace: number;
  haulers: number;
  firstAttack: number;
  interval: number;
  size: number;
  growth: number;
  maxSize: number;
  /** Soldiers it wants under arms before it saves for anything big: at the start, and more per minute. */
  guard: [number, number];
  heroes: number;
  mines: number;
  barracks: number;
}

const TEMPERS: Record<CommanderLevel, Temper> = {
  easy: { pace: 2.5, haulers: 6, firstAttack: 330, interval: 190, size: 5, growth: 1.5, maxSize: 14, guard: [2, 1], heroes: 0, mines: 0, barracks: 1 },
  normal: { pace: 1.25, haulers: 11, firstAttack: 230, interval: 140, size: 8, growth: 3, maxSize: 26, guard: [3, 2], heroes: 1, mines: 4, barracks: 2 },
  hard: { pace: 0.6, haulers: 16, firstAttack: 170, interval: 100, size: 11, growth: 4, maxSize: 44, guard: [4, 3], heroes: 3, mines: 8, barracks: 3 },
};

/** What a sensible army is made of. */
const MIX: Partial<Record<PlayerUnitType, number>> = {
  trooper: 5, gunner: 2, rocketeer: 2, marksman: 1.2, medic: 1, lobber: 1, thumper: 0.7, sprayer: 0.5, sweeper: 0.3, scout: 0.3,
  tank: 2.5, halftrack: 1.6, buggy: 0.5, mortar: 0.7, helicopter: 0.7,
};

type Step = { build: PlayerBuildingType; count: number; front?: boolean } | { fit: UpgradeId };

const PLAN: readonly Step[] = [
  { build: 'hq', count: 1 },
  { build: 'barracks', count: 1 },
  { build: 'power', count: 1 },
  { build: 'gunnest', count: 1, front: true },
  { fit: 'locker' },
  { build: 'workshop', count: 1 },
  { fit: 'mast' },
  { build: 'power', count: 2 },
  { build: 'barracks', count: 2 },
  { build: 'gunnest', count: 2, front: true },
  { fit: 'annex' },
  { build: 'tower', count: 1, front: true },
  { fit: 'gearworks' },
  { build: 'zapper', count: 1, front: true },
  { build: 'power', count: 3 },
  { build: 'bunker', count: 1, front: true },
  { build: 'barracks', count: 3 },
  { build: 'workshop', count: 2 },
  { build: 'gunnest', count: 4, front: true },
];

interface Squad {
  ids: Set<number>;
  target: Vec2;
  stage: Vec2;
  phase: 'gather' | 'strike' | 'home';
  since: number;
  /** Combined worth at the start; a broken squad goes home. */
  worth: number;
  ordered: number;
}

/** Another army, as far as this commander is concerned. */
interface Enemy {
  side: Side;
  /** Where it started. */
  post: Vec2;
}

/** `n` of them, picked evenly from the whole list so that every kind is among them. */
const some = <T>(list: readonly T[], n: number): T[] => (n >= list.length ? [...list] : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));

const worthOf = (u: SimUnit): number => (UNIT_DEFS[u.type].cost.plastic + UNIT_DEFS[u.type].cost.power) * (0.35 + 0.65 * (u.hp / u.maxHp));

export class Commander {
  private readonly rng: Rng;
  private readonly temper: Temper;
  private readonly full: boolean;
  private readonly step: number;
  private readonly enemies: readonly Enemy[];
  /** Whom the current attack is meant for, or the last one. */
  private prey: Enemy;
  /** Who was seen at the gates last. */
  private grudge: SideId | null = null;
  private home: Vec2 = { x: 0, y: 0 };
  /** Unit vector from the base toward the other armies. */
  private front: Vec2 = { x: 1, y: 0 };
  private nextAttack: number;
  private attacks = 0;
  private squad: Squad | null = null;
  private patrol: { ids: Set<number>; zone: string } | null = null;
  private nextSite = 0;
  private nextScout = 0;
  private alarm: { x: number; y: number; tick: number } | null = null;

  // Taken anew at every decision.
  private crew: SimUnit[] = [];
  private army: SimUnit[] = [];
  private bases: SimBuilding[] = [];
  private foesSeen: SimUnit[] = [];

  constructor(
    private readonly w: World,
    private readonly side: Side,
    private readonly def: CommanderDef,
    level: CommanderLevel,
    seed: number,
  ) {
    this.rng = new Rng(seed);
    const t = TEMPERS[def.level ?? level];
    this.temper = {
      ...t,
      firstAttack: def.firstAttack ?? t.firstAttack,
      interval: def.interval ?? t.interval,
      size: def.size ?? t.size,
      growth: def.growth ?? t.growth,
      maxSize: def.maxSize ?? t.maxSize,
    };
    this.full = def.style !== 'garrison';
    this.step = Math.max(2, seconds(t.pace));
    this.nextAttack = seconds(this.temper.firstAttack);
    this.enemies = w.sides
      .filter((s) => s !== side)
      .map((s) => {
        const theirs = w.buildingList.filter((b) => sideOf(b.faction) === s.id);
        const post = theirs.find((b) => b.type === 'hq') ?? theirs[0] ?? w.unitList.find((u) => sideOf(u.faction) === s.id);
        return { side: s, post: post ? { x: post.x, y: post.y } : { x: w.nav.w / 2, y: w.nav.h / 2 } };
      });
    this.prey = this.enemies[0];
  }

  update(): void {
    const { w } = this;
    if (this.side.out || w.tick % this.step !== w.sides.indexOf(this.side) % this.step) return;
    this.census();
    if (!this.bases.length && !this.army.length) return;
    if (this.crew.length) {
      this.shelter();
      if (this.full) this.construct();
      this.finishSites();
      this.mend();
      this.gather();
    }
    this.train();
    this.support();
    this.sweepers();
    const busy = this.defend();
    this.lead(busy);
    if (this.full) this.scout();
    if (!busy) this.takeZones();
  }

  private order(c: Command): boolean {
    return issueCommand(this.w, c, this.side).ok;
  }

  // --- roll call ----------------------------------------------------------------

  private census(): void {
    const { w, side } = this;
    this.crew = [];
    this.army = [];
    this.foesSeen = [];
    for (const u of w.unitList) {
      if (u.dead) continue;
      if (u.faction === side.id) {
        if (u.stranded || u.convoy || u.posted) continue;
        if (u.def.civilian) this.crew.push(u);
        else this.army.push(u);
      } else if (foes(side.id, u) && spottedBy(side.id, u) && side.fog[w.nav.tileAt(u.x, u.y)] === FOG_VISIBLE) this.foesSeen.push(u);
    }
    this.bases = w.buildingList.filter((b) => !b.dead && b.faction === side.id);
    const hq = this.bases.find((b) => b.type === 'hq') ?? this.bases.find((b) => b.type !== 'barricade');
    if (hq) this.home = { x: hq.x, y: hq.y };
    else if (this.army.length && !this.home.x) this.home = { x: this.army[0].x, y: this.army[0].y };
    // Between several armies the front is wherever most of them come from.
    let dx = 0, dy = 0;
    for (const e of this.standing()) {
      dx += e.post.x - this.home.x;
      dy += e.post.y - this.home.y;
    }
    const d = hypot(dx, dy) || 1;
    this.front = { x: dx / d, y: dy / d };
  }

  /** The armies that are still in it. */
  private standing(): readonly Enemy[] {
    return this.enemies.length > 1 ? this.enemies.filter((e) => !e.side.out) : this.enemies;
  }

  private count(type: string): number {
    let n = 0;
    for (const b of this.bases) if (b.type === type) n++;
    return n;
  }

  private threatAt(p: Vec2, r: number): SimUnit | null {
    let best: SimUnit | null = null, bestD = r;
    for (const f of this.foesSeen) {
      if (f.asleep || (f.def.civilian && f.faction === 'ants')) continue;
      const d = hypot(f.x - p.x, f.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  // --- work -------------------------------------------------------------------------

  private dropOffs(): SimBuilding[] {
    return this.w.buildingList.filter((b) => !b.dead && b.complete && !b.flooded && b.def.dropOff && sideOf(b.faction) === this.side.id);
  }

  private gather(): void {
    const { w, side } = this;
    const drops = this.dropOffs();
    if (!drops.length) return;
    const load = new Map<number, number>();
    let onPower = 0;
    for (const u of this.crew) {
      const o = u.orders[0];
      if (o?.kind !== 'gather') continue;
      load.set(o.target!, (load.get(o.target!) ?? 0) + 1);
      if (w.nodes.get(o.target!)?.resource === 'power') onPower++;
    }
    const wantPower = side.economy.power < 60 ? 2 : side.economy.power < 140 ? 1 : 0;
    for (const u of this.crew) {
      if (u.orders.length || !u.def.gatherPerSecond) continue;
      let best: SimNode | null = null, bestS = Infinity;
      for (const n of w.nodes.values()) {
        if (n.amount <= 0 || n.flooded || n.resource === 'food' || side.fog[w.nav.tileAt(n.x, n.y)] === FOG_HIDDEN) continue;
        if (n.resource === 'power' && onPower >= wantPower) continue;
        let haul = Infinity;
        for (const b of drops) haul = Math.min(haul, hypot(b.x - n.x, b.y - n.y));
        if (haul > 34 || this.threatAt(n, 9)) continue;
        const s = haul + hypot(u.x - n.x, u.y - n.y) * 0.3 + (load.get(n.id) ?? 0) * 2 - (n.resource === 'power' ? 12 : 0);
        if (s >= bestS || !nodeReachable(w, u, n)) continue;
        bestS = s;
        best = n;
      }
      if (!best || !this.order({ type: 'gather', units: [u.id], node: best.id })) continue;
      load.set(best.id, (load.get(best.id) ?? 0) + 1);
      if (best.resource === 'power') onPower++;
    }
  }

  /** Haulers do not stand and wait to be bitten. */
  private shelter(): void {
    for (const u of this.crew) {
      if (u.lastHitTick < this.w.tick - seconds(2.5) || u.orders[0]?.kind === 'move') continue;
      const f = this.threatAt(u, 9);
      if (!f) continue;
      this.alarm = { x: f.x, y: f.y, tick: this.w.tick };
      if (hypot(u.x - this.home.x, u.y - this.home.y) > 6) this.order({ type: 'move', units: [u.id], x: this.home.x - this.front.x * 4, y: this.home.y - this.front.y * 4 });
    }
  }

  private builders(near: Vec2, n: number): SimUnit[] {
    return this.crew
      .filter((u) => u.def.buildSpeed && u.orders[0]?.kind !== 'build' && !(u.orders[0]?.kind === 'move' && u.lastHitTick > this.w.tick - seconds(6)))
      .sort((a, b) => hypot(a.x - near.x, a.y - near.y) - hypot(b.x - near.x, b.y - near.y) || a.id - b.id)
      .slice(0, n);
  }

  private finishSites(): void {
    for (const b of this.bases) {
      if (b.complete || b.buildersLast || this.crew.some((u) => u.orders.some((o) => o.target === b.id)) || this.threatAt(b, 8)) continue;
      const men = this.builders(b, 2);
      if (men.length) this.order({ type: 'repair', units: men.map((u) => u.id), target: b.id });
      return;
    }
  }

  private mend(): void {
    if (this.side.economy.plastic < 40 || this.crew.some((u) => u.orders[0]?.kind === 'repair')) return;
    let worst: SimBuilding | null = null, share = 0.75;
    for (const b of this.bases) {
      if (!b.complete || b.type === 'barricade' || b.hp / b.maxHp >= share || this.threatAt(b, 10)) continue;
      share = b.hp / b.maxHp;
      worst = b;
    }
    if (!worst) return;
    const men = this.builders(worst, 2);
    if (men.length) this.order({ type: 'repair', units: men.map((u) => u.id), target: worst.id });
  }

  // --- building ----------------------------------------------------------------------

  /** Plastic to keep in hand for the next structure. */
  private saving = 0;

  private guardWanted(): number {
    const [base, perMinute] = this.temper.guard;
    return Math.min(18, base + (perMinute * this.w.tick) / seconds(60));
  }

  private construct(): void {
    const { w, side } = this;
    this.saving = 0;
    // A base without enough guards does not need another workshop.
    const thin = this.army.length < this.guardWanted() && this.count('barracks') > 0;
    if (this.expand()) return;
    for (const s of PLAN) {
      if ('fit' in s) {
        if (!side.upgrades.includes(s.fit) || hasUpgrade(w, side, s.fit)) continue;
        const def = UPGRADE_DEFS[s.fit];
        const host = this.bases.find((b) => b.type === def.building && b.complete && !b.upgrading);
        if (!host || this.bases.some((b) => b.upgrading?.id === s.fit)) continue;
        const why = upgradeProblem(w, host.id, s.fit, side);
        if (!why) this.order({ type: 'upgrade', building: host.id, upgrade: s.fit });
        else if (why.code === 'noPlastic' || why.code === 'noPower') this.saving = thin ? 0 : def.cost.plastic;
        else continue;
        return;
      }
      if (!side.buildings.includes(s.build)) continue;
      if (s.build === 'power' && s.count > 1 && side.economy.power > 150) continue;
      const cap = s.build === 'barracks' ? Math.min(s.count, this.temper.barracks) : s.count;
      if (this.count(s.build) >= cap) continue;
      const why = buildProblem(w, s.build, side);
      const { cost } = BUILDING_DEFS[s.build];
      if (why) {
        if (why.code !== 'noPlastic' && why.code !== 'noPower') continue;
        this.saving = thin ? 0 : cost.plastic;
        return;
      }
      if (thin && s.build !== 'hq' && side.economy.plastic < cost.plastic + 60) return;
      const f = this.front;
      const at = s.front ? { x: this.home.x + f.x * 8 + this.rng.range(-5, 5) * f.y, y: this.home.y + f.y * 8 + this.rng.range(-5, 5) * f.x } : this.home;
      this.place(s.build, at, s.front ? 6 : 12);
      return;
    }
  }

  /** A Depot next to the next good pile once the near ones run low. */
  private expand(): boolean {
    const { w, side } = this;
    if (!side.buildings.includes('depot') || !this.count('hq') || !this.count('barracks')) return false;
    const drops = this.w.buildingList.filter((b) => !b.dead && b.def.dropOff && sideOf(b.faction) === side.id);
    let left = 0, best: SimNode | null = null, bestS = Infinity;
    for (const n of w.nodes.values()) {
      if (n.resource !== 'plastic' || n.amount <= 0 || side.fog[w.nav.tileAt(n.x, n.y)] === FOG_HIDDEN) continue;
      let haul = Infinity;
      for (const b of drops) haul = Math.min(haul, hypot(b.x - n.x, b.y - n.y));
      if (haul < 9) left += n.amount;
      else if (!this.threatAt(n, 12) && this.standing().every((e) => hypot(n.x - e.post.x, n.y - e.post.y) > 20)) {
        const s = hypot(n.x - this.home.x, n.y - this.home.y) - n.amount * 0.02;
        if (s < bestS) {
          bestS = s;
          best = n;
        }
      }
    }
    if (!best || left > 500 || this.bases.some((b) => b.type === 'depot' && !b.complete)) return false;
    if (buildProblem(w, 'depot', side)) {
      this.saving = 100;
      return left < 150;
    }
    this.place('depot', best, 7);
    return true;
  }

  private place(type: PlayerBuildingType, near: Vec2, radius: number): void {
    const { w } = this;
    if (w.tick < this.nextSite) return;
    this.nextSite = w.tick + seconds(1.5);
    const men = this.builders(near, type === 'barricade' || type === 'tower' ? 1 : 2);
    if (!men.length) return;
    const site = this.site(type, near, radius);
    if (site) this.order({ type: 'build', units: men.map((u) => u.id), building: type, tx: site.x, ty: site.y });
  }

  /** The closest free spot that leaves room to walk around it, and no pile cut off from its drop-off. */
  private site(type: PlayerBuildingType, near: Vec2, radius: number): Vec2 | null {
    const { w } = this;
    const { size } = BUILDING_DEFS[type];
    const gap = size > 1 ? 1.7 : 1;
    const spots: { x: number; y: number; d: number }[] = [];
    for (let ty = Math.floor(near.y - radius); ty <= near.y + radius; ty++) {
      for (let tx = Math.floor(near.x - radius); tx <= near.x + radius; tx++) {
        const d = hypot(tx + size / 2 - near.x, ty + size / 2 - near.y);
        if (d <= radius) spots.push({ x: tx, y: ty, d });
      }
    }
    spots.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
    const drops = this.dropOffs();
    const piles = [...w.nodes.values()];
    for (const s of spots) {
      const cx = s.x + size / 2, cy = s.y + size / 2;
      if (this.w.buildingList.some((b) => !b.dead && Math.abs(b.x - cx) < (b.size + size) / 2 + gap && Math.abs(b.y - cy) < (b.size + size) / 2 + gap)) continue;
      if (piles.some((n) => hypot(n.x - cx, n.y - cy) < n.radius + size * 0.7 + 1.2)) continue;
      if (type !== 'depot' && drops.some((b) => piles.some((n) => hypot(n.x - b.x, n.y - b.y) < 14 && hypot(n.x - cx, n.y - cy) + hypot(b.x - cx, b.y - cy) < hypot(n.x - b.x, n.y - b.y) + 1.2))) continue;
      if (checkPlacement(w, type, s.x, s.y, this.side).ok) return s;
    }
    return null;
  }

  // --- training -------------------------------------------------------------------------

  private readonly mix = (t: PlayerUnitType): number => {
    const { def } = this;
    let k = Array.isArray(def.mix) ? (def.mix.includes(t) ? 1 : 0) : ((def.mix ?? MIX)[t] ?? 0);
    if (!k) return 0;
    let heavy = 0, light = 0, air = 0, ants = 0;
    for (const f of this.foesSeen) {
      if (f.air) air++;
      else if (f.def.armor >= 2) heavy++;
      else light++;
      if (f.faction === 'ants') ants++;
    }
    if (t === 'rocketeer' && heavy + air > 1) k *= 2;
    if (t === 'gunner' && light > 5) k *= 1.5;
    if ((t === 'halftrack' || t === 'trooper') && air > 1) k *= 1.5;
    if (t === 'sprayer' && ants > 4) k *= 3;
    return k;
  };

  private train(): void {
    const { w, side } = this;
    const eco = side.economy;
    const hq = this.bases.find((b) => b.type === 'hq' && b.complete);
    if (hq && this.full) {
      const haulers = this.crew.filter((u) => u.type === 'worker').length + this.bases.reduce((n, b) => n + b.queue.filter((q) => q.unit === 'worker').length, 0);
      if (haulers < this.temper.haulers && hq.queue.length < 2) this.order({ type: 'train', building: hq.id, unit: 'worker' });
    }
    // Heroes, once there is a base worth leading.
    if (hq && this.army.length >= 4) {
      let have = 0;
      for (const h of HEROES) if (this.army.some((u) => u.type === h) || this.bases.some((b) => b.queue.some((q) => q.unit === h))) have++;
      if (have < this.temper.heroes) for (const h of HEROES) if (!trainProblem(w, hq.id, h, side) && this.order({ type: 'train', building: hq.id, unit: h })) break;
    }
    const total = new Map<string, number>();
    for (const u of this.army) total.set(u.type, (total.get(u.type) ?? 0) + 1);
    for (const b of this.bases) for (const q of b.queue) total.set(q.unit, (total.get(q.unit) ?? 0) + 1);
    const thin = this.army.length < this.guardWanted();
    for (const b of this.bases) {
      if (!b.complete || b.flooded || !b.def.trains.length || b.type === 'hq') continue;
      if (!b.rally || hypot(b.rally.x - this.muster.x, b.rally.y - this.muster.y) > 3) this.order({ type: 'setRally', building: b.id, x: this.muster.x, y: this.muster.y });
      if (b.queue.length >= Math.min(MAX_QUEUE, eco.plastic > 500 ? 3 : 1)) continue;
      const wish = b.def.trains
        .filter((t) => side.units.includes(t) && !UNIT_DEFS[t].hero && this.mix(t) > 0)
        .map((t) => ({ t, s: ((total.get(t) ?? 0) + 0.5) / this.mix(t) }))
        .sort((x, y) => x.s - y.s);
      for (const { t } of wish) {
        // Save for what is needed most instead of filling up with whatever is cheap.
        if (!thin && eco.plastic - UNIT_DEFS[t].cost.plastic < this.saving) break;
        const why = trainProblem(w, b.id, t, side);
        if (why?.code === 'noPlastic') break;
        if (why) continue;
        if (this.order({ type: 'train', building: b.id, unit: t })) total.set(t, (total.get(t) ?? 0) + 1);
        break;
      }
    }
  }

  private get muster(): Vec2 {
    const { nav } = this.w;
    return { x: Math.max(3, Math.min(nav.w - 3, this.home.x + this.front.x * 7)), y: Math.max(3, Math.min(nav.h - 3, this.home.y + this.front.y * 7)) };
  }

  private support(): void {
    if (this.side.economy.power > 140 && !supportProblem(this.w, 'airmail', this.side)) this.order({ type: 'support', support: 'airmail', x: 0, y: 0 });
  }

  /** Mines across the way the others will come. */
  private sweepers(): void {
    const { w, side, front } = this;
    let laid = 0;
    for (const m of w.mines.values()) if (m.faction === side.id) laid++;
    if (laid >= this.temper.mines) return;
    for (const u of this.army) {
      if (!u.def.mines || !u.charges?.left || u.orders.length || this.squad?.ids.has(u.id)) continue;
      const along = this.rng.range(11, 16), across = this.rng.range(-7, 7);
      const x = this.home.x + front.x * along - front.y * across, y = this.home.y + front.y * along + front.x * across;
      if (x < 3 || y < 3 || x > w.nav.w - 3 || y > w.nav.h - 3 || mineCloseTo(w, x, y, 3)) continue;
      this.order({ type: 'placeMine', units: [u.id], x, y });
      return;
    }
  }

  // --- fighting -----------------------------------------------------------------------------

  /** Soldiers that are at home and not already on their way somewhere. */
  private reserve(): SimUnit[] {
    return this.army.filter((u) => !this.squad?.ids.has(u.id) && !this.patrol?.ids.has(u.id) && u.type !== 'sweeper' && u.type !== 'scout');
  }

  private defend(): boolean {
    const { w } = this;
    let worst: SimUnit | null = null, worstD = Infinity;
    for (const b of this.bases) {
      if (b.type === 'barricade') continue;
      const f = this.threatAt(b, b.type === 'hq' ? 17 : 12);
      if (!f) continue;
      const d = hypot(f.x - this.home.x, f.y - this.home.y);
      if (d < worstD) {
        worstD = d;
        worst = f;
      }
    }
    if (worst) {
      this.alarm = { x: worst.x, y: worst.y, tick: w.tick };
      this.grudge = sideOf(worst.faction) ?? this.grudge;
    }
    // Shelled by something out of sight: go and look where the shots come from.
    if (!worst) {
      for (const b of this.bases) {
        if (b.lastHitTick < w.tick - this.step - 2) continue;
        const by = w.target(b.attacker);
        if (by) this.alarm = { x: by.x + this.rng.range(-2, 2), y: by.y + this.rng.range(-2, 2), tick: w.tick };
      }
    }
    if (!this.alarm || w.tick - this.alarm.tick > seconds(5)) return false;
    const { x, y } = this.alarm;
    const men = this.reserve();
    let strength = 0, danger = 0;
    for (const u of men) strength += worthOf(u);
    for (const f of this.foesSeen) if (hypot(f.x - x, f.y - y) < 14) danger += f.faction === 'ants' ? f.maxHp * 0.7 : worthOf(f);
    if (danger > strength * 1.1 && this.squad && this.squad.phase !== 'home') {
      // Bigger than what is left at home: everybody back.
      const c = this.centre(this.members());
      if (c && hypot(c.x - this.home.x, c.y - this.home.y) < 45) this.recall();
    }
    const go = men.filter((u) => !u.engaged && u.activity !== 'attacking' && (!u.orders.length || hypot((u.orders[0].x ?? 0) - x, (u.orders[0].y ?? 0) - y) > 5));
    if (go.length) this.order({ type: 'attackMove', units: go.map((u) => u.id), x, y });
    return true;
  }

  private members(): SimUnit[] {
    return this.squad ? this.army.filter((u) => this.squad!.ids.has(u.id)) : [];
  }

  private centre(list: readonly SimUnit[]): Vec2 | null {
    if (!list.length) return null;
    let x = 0, y = 0;
    for (const u of list) {
      x += u.x;
      y += u.y;
    }
    return { x: x / list.length, y: y / list.length };
  }

  private recall(): void {
    const men = this.members();
    if (men.length) this.order({ type: 'move', units: men.map((u) => u.id), x: this.muster.x, y: this.muster.y });
    this.squad = null;
    this.nextAttack = Math.max(this.nextAttack, this.w.tick + seconds(this.temper.interval * 0.6));
  }

  /** Whom to attack next. */
  private pick(): Enemy {
    const open = this.standing();
    if (open.length < 2) return open[0] ?? this.prey;
    let best = open[0], bestS = Infinity;
    for (const e of open) {
      const s = hypot(e.post.x - this.home.x, e.post.y - this.home.y) * this.rng.range(0.6, 1.4) * (e.side.id === this.grudge ? 0.7 : 1) * (this.attacks && e === this.prey ? 1.3 : 1);
      if (s < bestS) {
        bestS = s;
        best = e;
      }
    }
    return best;
  }

  /** What to go for: whatever structure of that army is known and closest, else where it started. */
  private target(from: Vec2): Vec2 {
    let best = this.prey.post, bestS = Infinity;
    for (const b of this.w.buildingList) {
      if (b.dead || sideOf(b.faction) !== this.prey.side.id || b.type === 'barricade' || !buildingExplored(this.side, b)) continue;
      const s = hypot(b.x - from.x, b.y - from.y) - (b.type === 'hq' ? 8 : 0);
      if (s < bestS) {
        bestS = s;
        best = { x: b.x, y: b.y };
      }
    }
    return best;
  }

  private lead(busy: boolean): void {
    const { w, temper } = this;
    const s = this.squad;
    if (!s) {
      if (busy || w.tick < this.nextAttack) return;
      const men = this.reserve();
      // Whoever cannot get a big force together goes with a smaller one after a while.
      const late = (w.tick - this.nextAttack) / seconds(temper.interval);
      const want = Math.max(3, Math.floor(Math.min(temper.maxSize, temper.size + temper.growth * this.attacks) * Math.max(0.3, 1 - 0.5 * late)));
      if (men.length < want) return;
      // Hurt ones stay and are patched up.
      const well = men.filter((u) => u.hp > u.maxHp * 0.45);
      const fit = this.def.measured ? some(well, want) : well.slice(0, Math.max(want, Math.floor(men.length * 0.85)));
      this.prey = this.pick();
      const target = this.target(this.home);
      const d = hypot(target.x - this.home.x, target.y - this.home.y) || 1;
      const back = Math.min(16, d * 0.4);
      const stage = { x: target.x - ((target.x - this.home.x) / d) * back, y: target.y - ((target.y - this.home.y) / d) * back };
      this.squad = { ids: new Set(fit.map((u) => u.id)), target, stage, phase: 'gather', since: w.tick, worth: fit.reduce((n, u) => n + worthOf(u), 0), ordered: 0 };
      this.attacks++;
      this.nextAttack = w.tick + seconds(temper.interval);
      return this.steer();
    }
    this.steer();
  }

  private steer(): void {
    const { w } = this;
    const s = this.squad!;
    const men = this.members();
    const c = this.centre(men);
    let worth = 0;
    for (const u of men) worth += worthOf(u);
    if (!c || worth < s.worth * 0.25 || this.prey.side.out) return this.recall();
    const goal = s.phase === 'gather' ? s.stage : s.target;
    if (s.phase === 'gather') {
      const there = men.filter((u) => hypot(u.x - s.stage.x, u.y - s.stage.y) < 8).length;
      if (there >= men.length * 0.7 || w.tick - s.since > seconds(75) || men.some((u) => u.engaged && hypot(u.x - s.stage.x, u.y - s.stage.y) < 14 && there > men.length * 0.4)) {
        s.phase = 'strike';
        s.since = w.tick;
        s.ordered = 0;
        s.target = this.target(c);
      }
    } else if (hypot(c.x - s.target.x, c.y - s.target.y) < 9 && !men.some((u) => u.engaged || u.activity === 'attacking')) {
      const next = this.target(c);
      if (hypot(next.x - s.target.x, next.y - s.target.y) < 1.5 && hypot(next.x - c.x, next.y - c.y) < 9 && w.tick - s.since > seconds(40)) return this.recall();
      s.target = next;
      s.ordered = 0;
    }
    if (w.tick - s.ordered < seconds(4) && s.ordered) return;
    const to = this.squad?.phase === 'gather' ? goal : s.target;
    const idle = s.ordered ? men.filter((u) => !u.orders.length && !u.engaged && hypot(u.x - to.x, u.y - to.y) > 5) : men;
    s.ordered = w.tick;
    if (idle.length) this.order({ type: 'attackMove', units: idle.map((u) => u.id), x: to.x, y: to.y });
  }

  // --- scouting and ground ---------------------------------------------------------------------

  private scout(): void {
    const { w, side } = this;
    if (w.tick < this.nextScout) return;
    this.nextScout = w.tick + seconds(6);
    const eye = this.army.find((u) => u.type === 'scout') ?? (this.army.length > 6 ? this.reserve().find((u) => u.type === 'trooper') : undefined);
    if (!eye || eye.orders.length) return;
    // Look first at what is close to home and still dark.
    let best: Vec2 | null = null, bestS = Infinity;
    for (let k = 0; k < 14; k++) {
      const x = this.rng.range(4, w.nav.w - 4), y = this.rng.range(4, w.nav.h - 4);
      if (side.fog[w.nav.tileAt(x, y)] !== FOG_HIDDEN || w.nav.solid[w.nav.tileAt(x, y)]) continue;
      const s = hypot(x - this.home.x, y - this.home.y) + hypot(x - eye.x, y - eye.y) * 0.5;
      if (s < bestS) {
        bestS = s;
        best = { x, y };
      }
    }
    if (best) this.order({ type: eye.type === 'scout' ? 'move' : 'attackMove', units: [eye.id], x: best.x, y: best.y });
  }

  /** A few soldiers go and stand where ground can be taken. */
  private takeZones(): void {
    const { w, side } = this;
    if (!w.zones.size || w.tick < seconds(60)) return;
    const open = [...w.zones.values()].filter((z) => z.capturable && z.owner !== side.id);
    if (this.patrol) {
      const men = this.army.filter((u) => this.patrol!.ids.has(u.id));
      const z = w.zones.get(this.patrol.zone);
      if (!men.length || !z || z.owner === side.id) this.patrol = null;
      else {
        const idle = men.filter((u) => !u.orders.length && !u.engaged && hypot(u.x - z.x, u.y - z.y) > z.radius * 0.7);
        if (idle.length) this.order({ type: 'attackMove', units: idle.map((u) => u.id), x: z.x, y: z.y });
        return;
      }
    }
    if (!open.length) return;
    const men = this.reserve().filter((u) => u.def.weapon).slice(0, 5);
    if (men.length < 4) return;
    open.sort((a, b) => hypot(a.x - this.home.x, a.y - this.home.y) - hypot(b.x - this.home.x, b.y - this.home.y));
    this.patrol = { ids: new Set(men.map((u) => u.id)), zone: open[0].id };
    this.order({ type: 'attackMove', units: men.map((u) => u.id), x: open[0].x, y: open[0].y });
  }
}
