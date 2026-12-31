import { BUILDING_DEFS, COMBAT_UNITS, UNIT_DEFS, UPGRADE_DEFS } from '../../../src/shared/catalog';
import type { GameSession, ObjectiveView } from '../../../src/shared/mission';
import {
  FOG_HIDDEN,
  FOG_VISIBLE,
  TICK_RATE,
  isRival,
  type BuildingState,
  type EntityId,
  type NodeState,
  type PlayerBuildingType,
  type PlayerUnitType,
  type ResourceKind,
  type UnitState,
  type UnitType,
  type UpgradeId,
  type Vec2,
} from '../../../src/shared/types';

export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const centre = (list: readonly Vec2[]): Vec2 => ({ x: list.reduce((n, p) => n + p.x, 0) / list.length, y: list.reduce((n, p) => n + p.y, 0) / list.length });

/** How well the player plays; the default is brisk but not clever. */
export interface PlayStyle {
  /** Seconds between two looks at the screen. */
  pace?: number;
  /** Seconds before the first order of the mission. */
  start?: number;
  /** Never keeps more Haulers than this. */
  haulers?: number;
  /** Also goes for the optional objectives. */
  thorough?: boolean;
}

export interface BuildWish {
  type: PlayerBuildingType;
  /** Build near this spot; default: around the Command Post. */
  near?: Vec2;
  /** Wanted number of this type within `radius` of `near` (or overall). */
  count?: number;
  radius?: number;
  workers?: number;
}

export interface UpgradeWish {
  upgrade: UpgradeId;
  /** Which of several candidates; default: the first. */
  near?: Vec2;
  count?: number;
}

/**
 * A steady, unspectacular player. It acts only through session.issue() and
 * looks only at what the screen shows: its own side, explored ground, ants that
 * are currently visible, announced waves and the objective list.
 */
export class AutoPlayer {
  /** Named squads; new recruits go to `recruitTo`. */
  readonly squads = new Map<string, Set<EntityId>>();
  recruitTo = 'main';
  workerGoal = 6;
  /** Wanted Scrap Haulers and Toy Dozers. */
  scrapGoal = 0;
  dozerGoal = 0;
  /** Wanted share of each unit type in the army. */
  mix: Partial<Record<PlayerUnitType, number>> = { trooper: 1 };
  /** Heroes to call in, most wanted first. */
  heroes: PlayerUnitType[] = [];
  /** Structures in order of importance; earlier ones are paid for first. */
  wishes: (BuildWish | UpgradeWish)[] = [];
  /** Plastic that recruiting must leave untouched. */
  reserve = 0;
  armyGoal = 40;
  /** Rather waits for the soldier it wants than takes a cheaper one. */
  patient = false;
  private readonly lastOrder = new Map<string, { x: number; y: number; at: number; mode: string }>();
  private readonly builders = new Map<EntityId, number>();
  /** Which pile each Hauler was last sent to. */
  private readonly jobs = new Map<EntityId, EntityId>();
  private saving = false;
  private savingPower = false;

  readonly pace: number;
  readonly thorough: boolean;

  constructor(
    readonly session: GameSession,
    private readonly style: PlayStyle = {},
  ) {
    this.pace = style.pace ?? 0.5;
    this.thorough = !!style.thorough;
  }

  get state() {
    return this.session.state;
  }
  get time(): number {
    return this.state.time;
  }

  /** True on the ticks where the player acts. */
  awake(): boolean {
    return this.time >= (this.style.start ?? 0) && this.state.tick % Math.round(this.pace * TICK_RATE) === 0 && this.session.runtime.outcome === 'playing';
  }

  // --- what the player can see ------------------------------------------------

  fogAt(p: Vec2): number {
    const { width, height } = this.session.terrain;
    const i = Math.max(0, Math.min(width - 1, Math.floor(p.x)));
    const j = Math.max(0, Math.min(height - 1, Math.floor(p.y)));
    return this.state.fog[j * width + i];
  }
  own(type?: UnitType): UnitState[] {
    return [...this.state.units.values()].filter((u) => u.faction === 'player' && u.activity !== 'stranded' && (!type || u.type === type));
  }
  army(): UnitState[] {
    return this.own().filter((u) => (COMBAT_UNITS as UnitType[]).includes(u.type));
  }
  workers(): UnitState[] {
    return this.own('worker');
  }
  /** Everybody who can put up a building. */
  crews(): UnitState[] {
    return this.own().filter((u) => UNIT_DEFS[u.type].buildSpeed);
  }
  gatherers(): UnitState[] {
    return this.own().filter((u) => UNIT_DEFS[u.type].gatherPerSecond);
  }
  fitted(id: UpgradeId): boolean {
    return this.buildings().some((b) => b.upgrades.includes(id));
  }
  buildings(type?: PlayerBuildingType): BuildingState[] {
    return [...this.state.buildings.values()].filter((b) => b.faction === 'player' && (!type || b.type === type));
  }
  hq(): BuildingState | undefined {
    return this.buildings('hq').find((b) => b.complete) ?? this.buildings('hq')[0];
  }
  /** Enemies on screen that are up and about: in sight and not hidden by grass. */
  ants(near?: Vec2, radius = Infinity): UnitState[] {
    return [...this.state.units.values()].filter((u) => (u.faction === 'ants' || isRival(u.faction)) && !u.concealed && !u.asleep && u.fallen <= 0 && this.fogAt(u) === FOG_VISIBLE && (!near || dist(u, near) <= radius));
  }
  /** Lost soldiers standing in a spot we can see. */
  strandedInSight(): UnitState[] {
    return [...this.state.units.values()].filter((u) => u.activity === 'stranded' && this.fogAt(u) === FOG_VISIBLE);
  }
  antBuildings(): BuildingState[] {
    return [...this.state.buildings.values()].filter((b) => (b.faction === 'ants' || isRival(b.faction)) && this.fogAt(b) !== FOG_HIDDEN);
  }
  nodes(resource: ResourceKind): NodeState[] {
    return [...this.state.nodes.values()].filter((n) => n.resource === resource && n.amount > 0 && this.fogAt(n) !== FOG_HIDDEN);
  }
  objective(id: string): ObjectiveView {
    const o = this.session.runtime.objectives.find((x) => x.id === id);
    if (!o) throw new Error(`No objective ${id}`);
    return o;
  }
  done(id: string): boolean {
    return this.objective(id).status === 'complete';
  }
  zone(id: string) {
    return this.state.zones.get(id)!;
  }

  // --- squads -----------------------------------------------------------------

  squad(name: string): UnitState[] {
    const ids = this.squads.get(name);
    if (!ids) return [];
    const out: UnitState[] = [];
    for (const id of ids) {
      const u = this.state.units.get(id);
      if (u && u.faction === 'player') out.push(u);
      else ids.delete(id);
    }
    return out;
  }
  assign(name: string, units: readonly UnitState[]): void {
    for (const u of units) {
      for (const s of this.squads.values()) s.delete(u.id);
      let s = this.squads.get(name);
      if (!s) this.squads.set(name, (s = new Set()));
      s.add(u.id);
    }
  }
  /** Moves up to `n` units from one squad to another. */
  detach(from: string, to: string, n: number, type?: UnitType): void {
    this.assign(to, this.squad(from).filter((u) => !type || u.type === type).slice(0, n));
  }
  private enlist(): void {
    const known = new Set<EntityId>();
    for (const s of this.squads.values()) for (const id of s) known.add(id);
    const fresh = this.army().filter((u) => !known.has(u.id));
    // Pilots fly on their own; see flyAlong.
    const pilots = fresh.filter((u) => UNIT_DEFS[u.type].air);
    if (pilots.length) this.assign('air', pilots);
    if (fresh.length > pilots.length) this.assign(this.recruitTo, fresh.filter((u) => !pilots.includes(u)));
  }

  /** Orders the squad somewhere; repeats the click only when it is needed. */
  send(name: string, to: Vec2, mode: 'attackMove' | 'move' = 'attackMove', slack = 4.5): void {
    const units = this.squad(name);
    if (!units.length) return;
    const last = this.lastOrder.get(name);
    const spread = slack + Math.sqrt(units.length) * 0.6;
    const same = last && dist(last, to) < 2 && last.mode === mode;
    const lost = units.filter((u) => u.activity === 'idle' && dist(u, to) > spread);
    if (same && (!lost.length || this.time - last.at < 3)) return;
    const who = same ? lost : units;
    this.session.issue({ type: mode, units: who.map((u) => u.id), x: to.x, y: to.y });
    this.lastOrder.set(name, { ...to, at: this.time, mode });
  }
  attack(name: string, target: EntityId): void {
    const units = this.squad(name).filter((u) => UNIT_DEFS[u.type].weapon && u.target !== target);
    const last = this.lastOrder.get(name);
    if (!units.length || (last?.mode === `hit${target}` && this.time - last.at < 4)) return;
    this.session.issue({ type: 'attack', units: units.map((u) => u.id), target });
    this.lastOrder.set(name, { x: -99, y: -99, at: this.time, mode: `hit${target}` });
  }
  at(name: string, p: Vec2, radius = 7, share = 0.7): boolean {
    const units = this.squad(name);
    return units.length > 0 && units.filter((u) => dist(u, p) <= radius + Math.sqrt(units.length) * 0.4).length >= units.length * share;
  }
  /** Average condition of a squad, 0..1. */
  health(name: string): number {
    const units = this.squad(name);
    return units.length ? units.reduce((n, u) => n + u.hp / u.maxHp, 0) / units.length : 0;
  }
  fighting(name: string): boolean {
    const units = this.squad(name);
    return units.length > 0 && this.ants(centre(units), 11).length > 0;
  }

  private readonly legs = new Map<string, number>();
  /** Advances through waypoints as one body: regroup at each before the next. */
  march(name: string, path: readonly Vec2[], options: { key?: string; rest?: number; mode?: 'attackMove' | 'move'; share?: number } = {}): boolean {
    const key = `${name}:${options.key ?? path.map((p) => `${p.x | 0},${p.y | 0}`).join()}`;
    let leg = this.legs.get(key) ?? 0;
    if (leg >= path.length) return true;
    this.send(name, path[leg], options.mode);
    const rested = this.health(name) >= (options.rest ?? 0) || !this.squad(name).some((u) => u.type === 'medic');
    const quiet = options.mode === 'move' || !this.fighting(name);
    if (this.at(name, path[leg], options.mode === 'move' ? 3 : 7, options.share) && quiet && rested) this.legs.set(key, ++leg);
    return leg >= path.length;
  }

  // --- defence ----------------------------------------------------------------

  /** Helicopters stay just behind the squad and pull back when they are hurt. */
  flyAlong(name: string): void {
    const with_ = this.squad(name);
    if (!with_.length || !this.squad('air').length || !this.every(1)) return;
    const c = centre(with_);
    const spitters = this.ants(c, 14).some((a) => a.skyward);
    this.send('air', c, spitters ? 'move' : 'attackMove', 3);
  }

  /** Keeps the Sticker-Layers' pads in front of the given spots. */
  layPads(spots: readonly Vec2[]): void {
    for (const u of this.own('stickerLayer')) {
      if (!u.charges?.left || u.orders.some((o) => o.kind === 'pad')) continue;
      const open = spots.find((s) => dist(s, u) < 30 && ![...this.state.pads.values()].some((p) => dist(p, s) < 1.5) && !this.ants(s, 8).length);
      if (open) this.session.issue({ type: 'placePad', units: [u.id], x: open.x, y: open.y });
    }
  }

  /** Mines of the other army that somebody has spotted. */
  mines(near: Vec2, radius: number): Vec2[] {
    return [...this.state.mines.values()].filter((m) => m.faction !== 'player' && m.known && dist(m, near) <= radius);
  }
  /**
   * Sweepers walk ahead to `front`, take apart what they find within `radius` of
   * it and stay out of fights. True when no known mine is left there.
   */
  sweep(name: string, front: Vec2, radius: number): boolean {
    const crew = this.squad(name);
    if (!crew.length) return true;
    const c = centre(crew);
    if (this.ants(c, 9).length) return false; // the others go first
    const left = this.mines(front, radius);
    if (!left.length) {
      this.send(name, front, 'move', 1.5);
      return this.at(name, front, 3);
    }
    for (const u of crew) {
      if (u.activity === 'sweeping' || u.orders.some((o) => o.kind === 'sweep')) continue;
      const m = left.sort((a, b) => dist(a, u) - dist(b, u))[0];
      this.session.issue({ type: 'sweep', units: [u.id], x: m.x, y: m.y });
    }
    return false;
  }
  /** The closest visible hostile structure of one of these types. */
  strongpoint(near: Vec2, radius: number, types?: readonly string[]): BuildingState | null {
    const list = this.antBuildings().filter((b) => dist(b, near) <= radius && (!types || types.includes(b.type)));
    return list.sort((a, b) => dist(a, near) - dist(b, near))[0] ?? null;
  }

  /** A Toy Dozer or the nearest soldiers close a Tunnel Exit. */
  plugTunnels(name: string): boolean {
    const hole = this.antBuildings().find((b) => b.type === 'tunnel' && this.fogAt(b) === FOG_VISIBLE);
    if (!hole) return false;
    const squad = this.squad(name);
    if (!squad.length || dist(centre(squad), hole) > 25) return false;
    const dozer = this.own('dozer').find((d) => dist(d, hole) < 25);
    if (dozer && dozer.activity !== 'clearing' && !dozer.orders.some((o) => o.kind === 'clear')) this.session.issue({ type: 'clear', units: [dozer.id], target: hole.id });
    if (this.ants(hole, 6).length > 2) this.send(name, hole);
    else this.attack(name, hole.id);
    return true;
  }

  /** The most pressing visible attack on something we own near `around`. */
  threat(around: Vec2, radius: number): Vec2 | null {
    const ants = this.ants(around, radius).filter((a) => a.type !== 'antWorker' && a.type !== 'antQueen');
    if (!ants.length) return null;
    ants.sort((a, b) => dist(a, around) - dist(b, around));
    return { x: ants[0].x, y: ants[0].y };
  }
  /** Stand at `post`; go for anything that comes within `radius` of `home`. */
  guard(name: string, post: Vec2, home: Vec2 = post, radius = 16): void {
    const t = this.threat(home, radius);
    this.send(name, t ?? post);
  }
  /** Centre of the next announced attack, if any. */
  warned(filter: (label: string) => boolean = () => true): Vec2 | null {
    const w = this.state.waves.find((x) => filter(x.label) || filter(x.id));
    return w ? { x: w.x, y: w.y } : null;
  }

  // --- base -------------------------------------------------------------------

  private dropOffs(): BuildingState[] {
    return [...this.state.buildings.values()].filter((b) => (b.faction === 'player' || b.faction === 'ally') && b.complete && BUILDING_DEFS[b.type].dropOff);
  }

  /** Sends idle Haulers to the pile with the shortest haul. */
  gather(power = 0): void {
    const drops = this.dropOffs();
    if (!drops.length) return;
    const haul = (n: NodeState) => Math.min(...drops.map((d) => dist(d, n)));
    const safe = (n: NodeState) => !this.ants(n, 8).some((a) => a.type !== 'antWorker') || this.army().filter((u) => dist(u, n) < 10).length > 2;
    const plastic = this.nodes('plastic').filter((n) => haul(n) < 22 && safe(n));
    const batteries = this.nodes('power').filter((n) => haul(n) < 22 && safe(n));
    const crew = this.gatherers();
    const at = (w: UnitState) => (w.activity === 'gathering' || w.activity === 'returning' ? this.jobs.get(w.id) : undefined);
    const onPower = crew.filter((w) => batteries.some((n) => n.id === at(w))).length;
    let need = batteries.length ? power - onPower : 0;
    const load = new Map<EntityId, number>();
    for (const w of crew) {
      const job = at(w);
      if (job) load.set(job, (load.get(job) ?? 0) + 1);
    }
    const assign = (w: UnitState, node: NodeState) => {
      if (!this.session.issue({ type: 'gather', units: [w.id], node: node.id }).ok) return;
      this.jobs.set(w.id, node.id);
      load.set(node.id, (load.get(node.id) ?? 0) + 1);
      if (node.resource === 'power') need--;
    };
    for (const w of crew) {
      if (w.activity !== 'idle' || w.orders.length || this.builders.has(w.id)) continue;
      const pick = (list: NodeState[]) => list.reduce<NodeState | null>((best, n) => {
        const cost = (x: NodeState) => haul(x) + dist(w, x) * 0.25 + (load.get(x.id) ?? 0) * 1.5;
        return !best || cost(n) < cost(best) ? n : best;
      }, null);
      const node = (need > 0 ? pick(batteries) : null) ?? pick(plastic);
      if (node) assign(w, node);
    }
    if (need > 0 && crew.length > 3) {
      const w = crew.find((x) => x.activity === 'gathering' && !x.carrying && !batteries.some((n) => n.id === at(x)));
      if (w) assign(w, batteries[0]);
    }
  }

  /** Haulers under attack run home. */
  shelter(): void {
    const hq = this.hq();
    if (!hq) return;
    for (const w of this.gatherers()) {
      const close = this.ants(w, 4.5).filter((a) => a.type !== 'antWorker').length;
      if (!close || dist(w, hq) < 5) continue;
      const cover = this.army().filter((u) => dist(u, w) < 7).length;
      if (cover >= close || w.orders[0]?.kind === 'move') continue;
      this.session.issue({ type: 'move', units: [w.id], x: hq.x, y: hq.y + 3.2 });
    }
  }

  /** Buys the next missing structure. Saves up for it when money is short. */
  build(): void {
    this.saving = this.savingPower = false;
    for (const [id, until] of this.builders) if (until < this.time || !this.state.units.has(id)) this.builders.delete(id);
    const { sim } = this.session;
    const eco = this.state.economy;
    for (const wish of this.wishes) {
      if ('upgrade' in wish) {
        if (this.improve(wish)) return;
        continue;
      }
      const def = BUILDING_DEFS[wish.type];
      const near = wish.near ?? this.hq();
      if (!near) continue;
      const have = this.buildings(wish.type).filter((b) => !wish.near || dist(b, near) <= (wish.radius ?? 10));
      const open = have.find((b) => !b.complete);
      if (open) this.assist(open, wish.workers ?? 2);
      if (have.length >= (wish.count ?? 1)) continue;
      if (sim.buildBlocker(wish.type) && eco.plastic >= def.cost.plastic && eco.power >= def.cost.power) continue; // needs something else first
      if (eco.plastic < def.cost.plastic) this.saving = true;
      if (eco.power < def.cost.power) this.savingPower = true;
      if (this.saving || this.savingPower) return;
      const crew = this.crew(near, wish.workers ?? 2);
      if (!crew.length) return;
      const spot = this.site(wish.type, near, wish.radius ?? 10);
      if (!spot) continue;
      const r = this.session.issue({ type: 'build', units: crew.map((w) => w.id), building: wish.type, tx: spot.x, ty: spot.y });
      if (r.ok) for (const w of crew) this.builders.set(w.id, this.time + 6);
      return;
    }
  }

  /** Orders an upgrade. True while the bot is saving up for it. */
  private improve(wish: UpgradeWish): boolean {
    const { building, cost } = UPGRADE_DEFS[wish.upgrade];
    const hosts = this.buildings(building).filter((b) => b.complete);
    const has = (b: BuildingState) => b.upgrades.includes(wish.upgrade) || b.upgrading?.id === wish.upgrade;
    if (hosts.filter(has).length >= (wish.count ?? 1)) return false;
    const near = wish.near;
    const free = hosts.filter((b) => !has(b) && !b.upgrading && !(UPGRADE_DEFS[wish.upgrade].excludes ?? []).some((x) => b.upgrades.includes(x)));
    if (near) free.sort((a, b) => dist(a, near) - dist(b, near));
    if (!free.length) return false;
    const eco = this.state.economy;
    if (eco.plastic >= cost.plastic && eco.power >= cost.power) {
      this.session.issue({ type: 'upgrade', building: free[0].id, upgrade: wish.upgrade });
      return false;
    }
    if (eco.plastic < cost.plastic) this.saving = true;
    if (eco.power < cost.power) this.savingPower = true;
    return true;
  }

  /** Spends spare power on a plastic parcel. */
  airmail(): void {
    if (this.savingPower || this.state.economy.power < 130 || this.session.sim.supportBlocker('airmail')) return;
    this.session.issue({ type: 'support', support: 'airmail', x: 0, y: 0 });
  }

  private crew(near: Vec2, n: number): UnitState[] {
    const pace = (u: UnitState) => (u.type === 'dozer' ? -14 : 0);
    return this.crews()
      .filter((w) => w.activity !== 'building' && !w.orders.some((o) => o.kind === 'build') && !this.builders.has(w.id))
      .sort((a, b) => dist(a, near) + (a.carrying ? 3 : 0) + pace(a) - dist(b, near) - (b.carrying ? 3 : 0) - pace(b))
      .slice(0, n);
  }
  private assist(b: BuildingState, n: number): void {
    const on = this.crews().filter((w) => w.target === b.id || w.orders.some((o) => o.target === b.id || (o.kind === 'build' && dist({ x: o.x ?? 0, y: o.y ?? 0 }, b) < 4)));
    if (on.length || this.ants(b, 7).length > 3) return;
    const crew = this.crew(b, n);
    if (crew.length) this.session.issue({ type: 'repair', units: crew.map((w) => w.id), target: b.id });
  }

  /** Nearest free spot, keeping a lane open around buildings and piles. */
  private site(type: PlayerBuildingType, near: Vec2, radius: number): Vec2 | null {
    const size = BUILDING_DEFS[type].size;
    const gap = size > 1 ? 1.6 : 0.4;
    let best: Vec2 | null = null;
    let bestD = Infinity;
    for (let ty = Math.floor(near.y - radius); ty <= near.y + radius; ty++) {
      for (let tx = Math.floor(near.x - radius); tx <= near.x + radius; tx++) {
        const c = { x: tx + size / 2, y: ty + size / 2 };
        const d = dist(c, near);
        if (d >= bestD || d > radius) continue;
        const crowded = [...this.state.buildings.values()].some((b) => Math.abs(b.x - c.x) < (b.size + size) / 2 + gap && Math.abs(b.y - c.y) < (b.size + size) / 2 + gap);
        const onPile = [...this.state.nodes.values()].some((n) => dist(n, c) < n.radius + size * 0.7 + 1.2);
        if (crowded || onPile) continue;
        // Do not wall in the lane between a pile and its drop-off.
        const inLane = type !== 'depot' && this.dropOffs().some((b) => this.nodes('plastic').some((n) => dist(n, b) < 14 && dist(n, c) + dist(c, b) < dist(n, b) + 1.2));
        if (inLane) continue;
        if (!this.session.sim.checkPlacement(type, tx, ty).ok) continue;
        best = { x: tx, y: ty };
        bestD = d;
      }
    }
    return best;
  }

  /** One Hauler mends whatever is damaged while no ant is close. */
  repair(): void {
    const hurt = this.buildings().filter((b) => b.complete && b.hp < b.maxHp * 0.75 && !this.ants(b, 9).length && b.type !== 'barricade');
    if (!hurt.length || this.crews().some((w) => w.activity === 'repairing')) return;
    const target = hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const [w] = this.crew(target, 1);
    if (w && dist(w, target) < 30) this.session.issue({ type: 'repair', units: [w.id], target: target.id });
  }

  train(): void {
    const eco = this.state.economy;
    const { units } = this.session.mission.rules;
    const hq = this.hq();
    const coming = hq?.queue.filter((q) => q.unit === 'worker').length ?? 0;
    if (hq?.complete && units.includes('worker') && coming < 1 && this.workers().length + coming < Math.min(this.workerGoal, this.style.haulers ?? Infinity) && eco.plastic >= 50) {
      this.session.issue({ type: 'train', building: hq.id, unit: 'worker' });
    }
    if (hq?.complete && hq.queue.length < 2) {
      for (const [unit, goal] of [['dozer', this.dozerGoal], ['scrapHauler', this.scrapGoal]] as const) {
        if (!units.includes(unit) || this.own(unit).length + hq.queue.filter((q) => q.unit === unit).length >= goal) continue;
        if (this.workers().length < 4 || eco.plastic < UNIT_DEFS[unit].cost.plastic + (this.saving ? 100 : 0)) continue;
        this.session.issue({ type: 'train', building: hq.id, unit });
        break;
      }
    }
    if (hq?.complete && hq.queue.length < 2) {
      const hero = this.heroes.find((h) => units.includes(h) && !this.own(h).length && !hq.queue.some((q) => q.unit === h) && !this.session.sim.trainBlocker(hq.id, h));
      if (hero && eco.plastic >= UNIT_DEFS[hero].cost.plastic + 100) this.session.issue({ type: 'train', building: hq.id, unit: hero });
    }
    const army = this.army();
    const queued = this.buildings().flatMap((b) => b.queue.map((q) => q.unit)).filter((u) => (COMBAT_UNITS as UnitType[]).includes(u));
    if (army.length + queued.length >= this.armyGoal) return;
    const total = (t: UnitType) => army.filter((u) => u.type === t).length + queued.filter((u) => u === t).length;
    const share = (t: PlayerUnitType) => total(t) / this.mix[t]!;
    let kitty = 0; // set aside for a tank while one is due
    for (const b of [...this.buildings('workshop'), ...this.buildings('barracks')]) {
      if (!b.complete || b.queue.length >= 2) continue;
      const options = BUILDING_DEFS[b.type].trains
        .filter((t) => (this.mix[t] ?? 0) > 0 && units.includes(t) && (!UNIT_DEFS[t].requiresUpgrade || this.fitted(UNIT_DEFS[t].requiresUpgrade!)) && UNIT_DEFS[t].requires.every((r) => this.buildings(r).some((x) => x.complete)))
        .sort((x, y) => share(x) - share(y));
      for (const t of options) {
        const { cost } = UNIT_DEFS[t];
        // While saving for a structure, recruit only from the surplus.
        const held = this.reserve + (this.saving ? 150 : 0) + kitty;
        if (eco.plastic - cost.plastic < held || (this.savingPower && cost.power > 0)) {
          const others = (Object.keys(this.mix) as PlayerUnitType[]).filter((o) => o !== t && this.mix[o]);
          if (b.type === 'workshop' && eco.power >= cost.power && others.some((o) => share(o) >= share(t))) kitty = cost.plastic;
          if (this.patient && !this.saving && !kitty && eco.power >= cost.power) break;
          continue;
        }
        this.session.issue({ type: 'train', building: b.id, unit: t });
        break;
      }
    }
  }
  rally(type: PlayerBuildingType, to: Vec2): void {
    for (const b of this.buildings(type)) if (b.complete && (!b.rally || dist(b.rally, to) > 2)) this.session.issue({ type: 'setRally', building: b.id, x: to.x, y: to.y });
  }

  /** The whole base routine; mission plans call this and then lead the army. */
  runBase(powerHaulers = 0): void {
    this.enlist();
    this.shelter();
    this.build();
    this.train();
    this.repair();
    this.gather(powerHaulers);
    this.airmail();
  }

  /** For missions without a base: only keeps the roll call up to date. */
  runField(): void {
    this.enlist();
  }

  every(seconds: number): boolean {
    const step = Math.round(this.pace * TICK_RATE);
    return Math.round(this.state.tick / step) % Math.max(1, Math.round(seconds / this.pace)) === 0;
  }
}
