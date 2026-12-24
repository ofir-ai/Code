import { UNIT_DEFS } from '../shared/catalog';
import type { AntMix, WaveDef } from '../shared/mission';
import type { AntUnitType, Vec2 } from '../shared/types';
import { rouse } from './ants';
import { isPlayerSide, type AntGroup, type SimBuilding, type SimUnit, type Target } from './entities';
import { assignSlots } from './formation';
import { halt } from './movement';
import { seconds, type World } from './world';

/** Colony-level decisions: scheduled waves, reactive raids, scouts, garrisons. */

const DEFAULT_WARNING = 15;
const RAID_WARNING = 12;
const SPAWN_EVERY = 3;
const STAGING = 15;
const RELEASE_TIMEOUT = seconds(10);
const SPAWN_ORDER: AntUnitType[] = ['antSoldier', 'antMajor', 'antSpitter', 'antScout', 'antWorker'];
/** Price of each type in "soldier equivalents". */
const WEIGHT: Record<AntUnitType, number> = { antWorker: 0.4, antScout: 0.6, antSoldier: 1, antSpitter: 1.2, antMajor: 4 };
const TARGET_VALUE: Partial<Record<string, number>> = { depot: 3, power: 3, outpost: 3, lightpost: 1.5, barracks: 2, workshop: 2, gunnest: 1, zapper: 1, hq: 1.5 };

interface Pending {
  id: string;
  label: string;
  major: boolean;
  isRaid: boolean;
  from: Vec2;
  launch: number;
  warnAt: number;
  warned: boolean;
  units: AntMix;
  via: Vec2[];
  target: AntGroup['target'];
  requiresTag?: string;
  repeat?: WaveDef['repeat'];
  /** How many times this wave has gone out already. */
  round: number;
}

interface Nest {
  b: SimBuilding;
  timer: number;
  reserve: number;
  foragerTimer: number;
}

type RaidTarget = Vec2 & { id: number };

interface Goal {
  target: Target | null;
  point: Vec2 | null;
}

export class Colony {
  food = 0;
  readonly groups: AntGroup[] = [];
  private readonly pending: Pending[] = [];
  private readonly nests = new Map<number, Nest>();
  private spawning: { g: AntGroup; from: Vec2; list: AntUnitType[] }[] = [];
  private nextGroup = 1;
  private raidCount = 0;
  private nextRaid = Infinity;
  private raidFloor = 0;
  private foodSeen = 0;
  private reports: { x: number; y: number; tick: number }[] = [];
  private nextScout = Infinity;
  private scoutRoute = 0;

  constructor(private readonly w: World) {
    const { ants } = w.mission;
    for (const d of ants.waves) if (d.at !== undefined) this.schedule(d, seconds(d.at), 0);
    if (ants.raids) this.nextRaid = seconds(ants.raids.firstAt);
    this.raidFloor = this.nextRaid;
    if (ants.scoutInterval && ants.scoutRoutes?.length) this.nextScout = seconds(ants.scoutInterval);
    this.trackNests(true);
  }

  startWave(id: string): void {
    const def = this.w.mission.ants.waves.find((x) => x.id === id);
    if (def) this.schedule(def, this.w.tick + 1 + seconds(def.warning ?? DEFAULT_WARNING), 0);
  }

  reportSeen(p: Vec2): void {
    const { w } = this;
    w.emit({ type: 'antScoutReport', x: p.x, y: p.y });
    this.reports.push({ x: p.x, y: p.y, tick: w.tick });
    const raids = w.mission.ants.raids;
    if (raids) this.nextRaid = Math.max(this.raidFloor, Math.min(this.nextRaid, w.tick + seconds(RAID_WARNING + 4)));
  }

  update(): void {
    const { w } = this;
    this.trackNests(false);
    this.updatePending();
    this.updateSpawning();
    if (w.tick % 10 === 0) {
      for (const g of this.groups) this.updateGroup(g);
      // An entrance under fire calls every defender in earshot.
      for (const b of w.buildingList) if (b.faction === 'ants' && b.attackerTick > w.tick - 11) rouse(w, b, b.attacker, 15);
    }
    this.finishGroups();
    if (w.mission.ants.raids) this.updateRaids();
    if (w.tick >= this.nextScout) this.sendScout();
  }

  // --- waves -------------------------------------------------------------------

  private schedule(d: WaveDef, launch: number, round: number): void {
    const growth = (d.repeat?.growth ?? 1) ** round;
    const units: AntMix = {};
    for (const t of SPAWN_ORDER) if (d.units[t]) units[t] = Math.max(1, Math.round(d.units[t]! * growth));
    this.pending.push({
      id: d.id, label: d.label, major: !!d.major, isRaid: false, from: d.from, launch, warnAt: launch - seconds(d.warning ?? DEFAULT_WARNING), warned: false,
      units, via: d.via ?? [], target: d.target, requiresTag: d.requiresTag, repeat: d.repeat, round,
    });
  }

  private sourceStands(p: Pending): boolean {
    return !p.requiresTag || this.w.buildingList.some((b) => !b.dead && b.tag === p.requiresTag);
  }

  private updatePending(): void {
    const { w } = this;
    for (const p of [...this.pending]) {
      if (!p.warned && w.tick >= p.warnAt) {
        if (!this.sourceStands(p)) {
          this.cancel(p);
          continue;
        }
        p.warned = true;
        w.emit({ type: 'waveWarning', wave: p.id, label: p.label, eta: Math.max(0, (p.launch - w.tick) / 20), major: p.major, x: p.from.x, y: p.from.y });
      }
      if (w.tick < p.launch) continue;
      if (!this.sourceStands(p)) this.cancel(p);
      else this.launch(p);
    }
    w.state.waves = this.pending
      .filter((p) => p.warned)
      .map((p) => ({ id: p.id, label: p.label, eta: Math.max(0, (p.launch - w.tick) / 20), x: p.from.x, y: p.from.y, major: p.major }))
      .sort((a, b) => a.eta - b.eta);
  }

  /** The way up was closed: nothing is coming, so the wave counts as beaten. */
  private cancel(p: Pending): void {
    this.pending.splice(this.pending.indexOf(p), 1);
    this.w.emit({ type: 'waveDefeated', wave: p.id });
  }

  private launch(p: Pending): void {
    const { w } = this;
    this.pending.splice(this.pending.indexOf(p), 1);
    const list: AntUnitType[] = [];
    let speed = Infinity;
    for (const t of SPAWN_ORDER) {
      const n = p.units[t] ?? 0;
      for (let i = 0; i < n; i++) list.push(t);
      if (n) speed = Math.min(speed, UNIT_DEFS[t].speed);
    }
    if (list.length) {
      const g: AntGroup = {
        id: this.nextGroup++, wave: p.id, label: p.label, major: p.major, isRaid: p.isRaid, via: p.via, leg: 0, node: -1, nodeProfile: 2, target: p.target, targetId: 0,
        alive: 0, toSpawn: list.length, released: false, waitUntil: 0, speed, engagedTick: -9999, arrived: false, arrivedTick: 0, retargetTick: 0, givenUp: [], legStart: w.tick,
      };
      this.groups.push(g);
      this.spawning.push({ g, from: p.from, list });
    }
    w.emit({ type: 'waveLaunched', wave: p.id, label: p.label, major: p.major, x: p.from.x, y: p.from.y, count: list.length });
    const r = p.repeat;
    if (r && !p.isRaid && (r.times === undefined || p.round < r.times)) {
      const def = w.mission.ants.waves.find((d) => d.id === p.id);
      if (def) this.schedule(def, w.tick + seconds(r.every), p.round + 1);
    }
  }

  private updateSpawning(): void {
    const { w } = this;
    if (!this.spawning.length || w.tick % SPAWN_EVERY) return;
    for (const s of this.spawning) {
      const type = s.list.shift();
      if (!type) continue;
      const u = this.spawnAnt(type, s.from.x, s.from.y, s.g.isRaid ? 'nest' : 'wave');
      const a = u.ant!;
      a.role = 'group';
      a.group = s.g;
      s.g.alive++;
      s.g.toSpawn--;
      // Assemble at the mouth until everyone is out.
      a.homeX = u.x;
      a.homeY = u.y;
      if (!s.list.length) this.assignLeg(s.g);
    }
    this.spawning = this.spawning.filter((s) => s.list.length);
  }

  private spawnAnt(type: AntUnitType, x: number, y: number, source: SimUnit['source']): SimUnit {
    const { w } = this;
    const profile = w.profileFor(type, 'ants');
    const r = UNIT_DEFS[type].radius;
    const spot = w.freeSpot(x, y, r + 0.03, profile, [], 0, 16) ?? w.freeSpot(x, y, r * 0.6, profile, [], 0, 4) ?? this.anyOpenSpot(x, y, profile) ?? { x, y };
    return w.createUnit(type, 'ants', spot.x, spot.y, source, { facing: Math.atan2(spot.y - y, spot.x - x) });
  }

  private anyOpenSpot(x: number, y: number, profile: SimUnit['profile']): Vec2 | null {
    const n = this.w.nav.startNode(profile, x, y, 40);
    return n >= 0 ? { x: this.w.nav.nodeX(profile, n), y: this.w.nav.nodeY(profile, n) } : null;
  }

  // --- groups on the march -------------------------------------------------------

  private members(g: AntGroup): SimUnit[] {
    return this.w.unitList.filter((u) => !u.dead && u.ant?.group === g);
  }

  private assignLeg(g: AntGroup): void {
    const { w } = this;
    g.waitUntil = 0;
    g.legStart = w.tick;
    const ms = this.members(g);
    for (const u of ms) u.ant!.waiting = false;
    if (g.leg >= g.via.length || !ms.length) return;
    const p = g.via[g.leg];
    const slots = assignSlots(w, ms, p.x, p.y);
    g.nodeProfile = ms[0].profile;
    g.node = w.nav.startNode(g.nodeProfile, p.x, p.y, 8);
    for (const u of ms) {
      const s = slots.get(u)!;
      u.ant!.homeX = s.x;
      u.ant!.homeY = s.y;
    }
  }

  stagingDistance(g: AntGroup): number {
    return STAGING + Math.min(4, g.alive * 0.1);
  }

  private updateGroup(g: AntGroup): void {
    const { w } = this;
    if (g.toSpawn > 0) return;
    const ms = this.members(g);
    if (!ms.length) return;
    g.speed = ms.reduce((s, u) => Math.min(s, u.def.speed), Infinity);
    const waiting = ms.filter((u) => u.ant!.waiting).length;
    if (waiting && !g.waitUntil) g.waitUntil = w.tick + RELEASE_TIMEOUT;
    const ready = waiting >= ms.length * 0.75 || (g.waitUntil > 0 && w.tick >= g.waitUntil);
    if (g.leg < g.via.length) {
      if (ready || w.tick - g.legStart > seconds(90)) {
        g.leg++;
        this.assignLeg(g);
      }
      return;
    }
    if (!g.released && ready) {
      g.released = true;
      g.waitUntil = 0;
      for (const u of ms) u.ant!.waiting = false;
      return;
    }
    if (g.released && !g.arrived && isPoint(g.target)) {
      if (!waiting) return;
      // At the marked spot: stay to take a zone, otherwise go hunting.
      if (!g.arrivedTick) g.arrivedTick = w.tick;
      const zone = this.zoneAt(g.target);
      const taken = !zone || zone.owner === 'ants';
      if (w.tick - g.arrivedTick > (taken ? seconds(3) : seconds(45))) {
        g.arrived = true;
        for (const u of ms) u.ant!.waiting = false;
      }
    }
  }

  private zoneAt(p: Vec2): { owner: string } | null {
    for (const z of this.w.zones.values()) if (z.capturable && Math.hypot(z.x - p.x, z.y - p.y) <= z.radius) return z;
    return null;
  }

  private readonly goal: Goal = { target: null, point: null };

  /** What a group is after right now. */
  groupGoal(g: AntGroup): Goal {
    const { w, goal } = this;
    goal.target = null;
    goal.point = null;
    if (isPoint(g.target) && !g.arrived) {
      goal.point = g.target;
      return goal;
    }
    const t = w.target(g.targetId);
    if (t && (isPlayerSide(t.faction) || (t.kind === 'unit' && t.vulnerable))) {
      goal.target = t;
      return goal;
    }
    if (g.targetId || w.tick >= g.retargetTick) {
      g.retargetTick = w.tick + 40;
      const next = this.chooseTarget(g);
      g.targetId = next ? next.id : 0;
      goal.target = next;
    }
    return goal;
  }

  giveUpTarget(g: AntGroup): void {
    if (g.targetId && !g.givenUp.includes(g.targetId)) g.givenUp.push(g.targetId);
    if (g.givenUp.length > 12) g.givenUp.length = 0;
    g.targetId = 0;
    g.retargetTick = 0;
  }

  private chooseTarget(g: AntGroup): Target | null {
    const { w } = this;
    const lead = w.unitList.find((u) => !u.dead && u.ant?.group === g);
    const x = lead ? lead.x : 0, y = lead ? lead.y : 0;
    const ok = (t: Target) => !t.dead && (isPlayerSide(t.faction) || (t.kind === 'unit' && t.vulnerable)) && !g.givenUp.includes(t.id);
    const closest = (list: readonly Target[]): Target | null => {
      let best: Target | null = null, bestD = Infinity;
      for (const t of list) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (ok(t) && d < bestD) {
          bestD = d;
          best = t;
        }
      }
      return best;
    };
    if (g.target === 'hq') {
      const hq = closest(w.buildingList.filter((b) => b.type === 'hq' && b.faction === 'player'));
      if (hq) return hq;
    } else if ('id' in g.target) {
      const t = w.target(g.target.id);
      if (t && ok(t)) return t;
    } else if ('tag' in g.target) {
      const { tag } = g.target;
      const tagged = closest([...w.buildingList.filter((b) => b.tag === tag), ...w.unitList.filter((u) => u.tag === tag)]);
      if (tagged) return tagged;
    }
    return closest(w.buildingList.filter((b) => b.type !== 'barricade' && b.type !== 'lightpost')) ?? closest(w.unitList) ?? closest(w.buildingList);
  }

  private finishGroups(): void {
    for (let i = this.groups.length - 1; i >= 0; i--) {
      const g = this.groups[i];
      if (g.toSpawn > 0 || g.alive > 0) continue;
      this.groups.splice(i, 1);
      this.w.emit({ type: 'waveDefeated', wave: g.wave });
    }
  }

  // --- raids -----------------------------------------------------------------------

  private updateRaids(): void {
    const { w } = this;
    const def = w.mission.ants.raids!;
    if (this.food > this.foodSeen) {
      // Every crumb brought home hurries the next raid along.
      const gain = seconds((this.food - this.foodSeen) * 0.5);
      this.foodSeen = this.food;
      if (this.nextRaid < Infinity) this.nextRaid = Math.max(this.raidFloor, this.nextRaid - gain);
    }
    if (w.tick < this.nextRaid - seconds(RAID_WARNING)) return;
    const launchAt = Math.max(this.nextRaid, w.tick + seconds(RAID_WARNING));
    this.nextRaid = launchAt + seconds(def.interval);
    this.raidFloor = launchAt + seconds(def.interval * 0.55);
    const target = this.raidTarget();
    if (!target) return;
    let source: SimBuilding | null = null, bestD = Infinity;
    for (const n of this.nests.values()) {
      const d = Math.hypot(n.b.x - target.x, n.b.y - target.y);
      if (d < bestD) {
        bestD = d;
        source = n.b;
      }
    }
    if (!source) return;
    const size = Math.min(def.maxSize, (def.size + def.growth * this.raidCount) * this.expansion());
    const units = raidMix(def.mix, size);
    this.raidCount++;
    this.pending.push({
      id: `raid-${this.raidCount}`, label: 'Raiding party', major: size >= 12, isRaid: true, from: { x: source.x, y: source.y }, launch: launchAt,
      warnAt: w.tick, warned: false, units, via: [], target: target.id ? { id: target.id } : { x: target.x, y: target.y }, round: 0,
    });
  }

  /** Bigger footprint, bigger raids. */
  private expansion(): number {
    const { w } = this;
    const hqs = w.buildingList.filter((b) => b.type === 'hq' && b.faction === 'player');
    let k = 1;
    for (const b of w.buildingList) {
      if (b.faction !== 'player' || b.type === 'barricade' || b.type === 'hq') continue;
      if (!hqs.some((h) => Math.hypot(h.x - b.x, h.y - b.y) < 15)) k += 0.08;
    }
    for (const z of w.zones.values()) if (z.capturable && z.owner === 'player') k += 0.12;
    return Math.min(1.7, k);
  }

  private raidTarget(): RaidTarget | null {
    const { w } = this;
    this.reports = this.reports.filter((r) => w.tick - r.tick < seconds(150));
    const hqs = w.buildingList.filter((b) => b.type === 'hq' && b.faction === 'player');
    const away = (x: number, y: number) => Math.min(2.5, hqs.reduce((d, h) => Math.min(d, Math.hypot(h.x - x, h.y - y)), 40) / 14);
    let best: RaidTarget | null = null, bestS = -Infinity;
    const consider = (x: number, y: number, value: number, id: number) => {
      let guard = 0;
      for (const u of w.unitList) if (!u.dead && isPlayerSide(u.faction) && u.def.weapon && u.type !== 'worker' && Math.hypot(u.x - x, u.y - y) < 10) guard += u.type === 'tank' ? 4 : 1;
      for (const b of w.buildingList) if (b.def.weapon && b.complete && isPlayerSide(b.faction) && Math.hypot(b.x - x, b.y - y) < 10) guard += 3;
      let s = value + away(x, y) * 1.5 - guard * 0.35 + w.rng.range(0, 1.6);
      for (const r of this.reports) if (Math.hypot(r.x - x, r.y - y) < 13) s += 4;
      if (s > bestS) {
        bestS = s;
        best = { x, y, id };
      }
    };
    for (const b of w.buildingList) if (!b.dead && isPlayerSide(b.faction) && b.type !== 'barricade') consider(b.x, b.y, TARGET_VALUE[b.type] ?? 1, b.id);
    for (const u of w.unitList) if (!u.dead && u.type === 'worker' && u.faction === 'player' && u.activity === 'gathering') consider(u.x, u.y, 2.5, u.id);
    for (const z of w.zones.values()) if (z.capturable && z.owner !== 'ants') consider(z.x, z.y, z.owner === 'player' ? 4 : 2, 0);
    if (this.reports.length && !best) best = { x: this.reports[0].x, y: this.reports[0].y, id: 0 };
    this.reports.length = 0;
    return best;
  }

  // --- nests -------------------------------------------------------------------------

  private trackNests(start: boolean): void {
    const { w } = this;
    const { garrison, foragersPerNest } = w.mission.ants;
    if (!start && w.tick % 20) return;
    for (const b of w.buildingList) {
      if (b.dead || b.faction !== 'ants' || b.type === 'mound' || this.nests.has(b.id)) continue;
      const total = garrison ? SPAWN_ORDER.reduce((s, t) => s + (garrison[t] ?? 0), 0) : 0;
      this.nests.set(b.id, { b, timer: 0, reserve: total, foragerTimer: 0 });
      if (garrison) for (const t of SPAWN_ORDER) for (let i = 0; i < (garrison[t] ?? 0); i++) this.addGarrison(b, t);
      for (let i = 0; i < (foragersPerNest ?? 0); i++) this.addForager(b);
    }
    for (const [id, n] of this.nests) {
      if (n.b.dead) this.nests.delete(id);
      else if (!start) this.replenish(n);
    }
  }

  private addGarrison(b: SimBuilding, type: AntUnitType): void {
    const u = this.spawnAnt(type, b.x, b.y + b.size / 2 + 0.6, 'nest');
    const a = u.ant!;
    a.role = 'garrison';
    a.homeId = b.id;
    a.leash = b.size / 2 + 6;
    const ang = this.w.rng.range(0, Math.PI * 2);
    a.homeX = b.x + Math.cos(ang) * (b.size / 2 + 2);
    a.homeY = b.y + Math.sin(ang) * (b.size / 2 + 2);
    if (!this.w.nav.circleFree(a.homeX, a.homeY, u.radius)) {
      a.homeX = u.x;
      a.homeY = u.y;
    }
  }

  private addForager(b: SimBuilding): void {
    const u = this.spawnAnt('antWorker', b.x, b.y + b.size / 2 + 0.6, 'nest');
    u.ant!.role = 'forager';
    u.ant!.homeId = b.id;
  }

  /** Runs once a second per nest. */
  private replenish(n: Nest): void {
    const { w } = this;
    const { garrison, foragersPerNest } = w.mission.ants;
    const { b } = n;
    const besieged = b.lastHitTick > w.tick - seconds(20);
    if (garrison) {
      const total = SPAWN_ORDER.reduce((s, t) => s + (garrison[t] ?? 0), 0);
      const missing = SPAWN_ORDER.find((t) => (garrison[t] ?? 0) > w.unitList.filter((u) => !u.dead && u.type === t && u.ant?.role === 'garrison' && u.ant.homeId === b.id).length);
      n.timer++;
      // A siege wears the colony down: replacements come from a limited reserve.
      const wait = 16 * (1 + (1 - b.hp / b.maxHp));
      if (missing && n.reserve >= 1 && n.timer >= wait) {
        n.timer = 0;
        n.reserve -= 1;
        this.addGarrison(b, missing);
      }
      if (!besieged && n.reserve < total) n.reserve = Math.min(total, n.reserve + 1 / 25);
    }
    if (foragersPerNest) {
      n.foragerTimer++;
      if (n.foragerTimer >= 25 && !besieged) {
        n.foragerTimer = 0;
        const have = w.unitList.filter((u) => !u.dead && u.ant?.role === 'forager' && u.ant.homeId === b.id).length;
        if (have < foragersPerNest) this.addForager(b);
      }
    }
  }

  // --- scouts --------------------------------------------------------------------------

  private sendScout(): void {
    const { w } = this;
    const { scoutInterval, scoutRoutes } = w.mission.ants;
    this.nextScout = w.tick + seconds(scoutInterval!);
    if (w.unitList.filter((u) => u.ant?.role === 'scout').length >= 2) return;
    const route = scoutRoutes![this.scoutRoute++ % scoutRoutes!.length];
    if (!route.length) return;
    let home: SimBuilding | null = null, bestD = Infinity;
    for (const n of this.nests.values()) {
      const d = Math.hypot(n.b.x - route[0].x, n.b.y - route[0].y);
      if (d < bestD) {
        bestD = d;
        home = n.b;
      }
    }
    const at = home ? { x: home.x, y: home.y + home.size / 2 + 0.6 } : route[0];
    const u = this.spawnAnt('antScout', at.x, at.y, 'nest');
    const a = u.ant!;
    a.role = 'scout';
    a.homeId = home ? home.id : 0;
    a.homeX = u.x;
    a.homeY = u.y;
    a.route = route;
    a.leg = 0;
    halt(u);
  }
}

function isPoint(t: AntGroup['target']): t is Vec2 {
  return typeof t === 'object' && 'x' in t;
}

/** Cycle through the allowed types until the budget is spent. */
function raidMix(mix: readonly AntUnitType[], size: number): AntMix {
  const out: AntMix = {};
  let left = size, misses = 0;
  for (let i = 0; misses < mix.length && mix.length; i++) {
    const t = mix[i % mix.length];
    if (WEIGHT[t] <= left + 0.25) {
      out[t] = (out[t] ?? 0) + 1;
      left -= WEIGHT[t];
      misses = 0;
    } else misses++;
  }
  if (!Object.keys(out).length && mix.length) out[mix[0]] = 1;
  return out;
}
