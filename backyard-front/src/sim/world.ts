import { cos, hypot, sin } from '../shared/dmath';
import { BUILDING_DEFS, NODE_DEFS, SUPPORTS, UNIT_DEFS, UPGRADE_DEFS, buildingWeapon, isAntBuilding, isAntUnit } from '../shared/catalog';
import type { SimEvent } from '../shared/events';
import type { BuildingSpawn, Difficulty, MissionDef, NodeSpawn, SimOptions, UnitSpawn, ZoneDef } from '../shared/mission';
import { Rng } from '../shared/rng';
import { SURFACES, rasterizeMap, type TerrainGrid } from '../shared/terrain';
import {
  FOG_VISIBLE,
  RIVALS,
  TICK_RATE,
  isRival,
  type AmbientState,
  type BuildingType,
  type DigState,
  type EntityId,
  type MineState,
  type Faction,
  type Knockout,
  type MissionStats,
  type NodeState,
  type PadState,
  type PlayerBuildingType,
  type PlayerEconomy,
  type PlayerUnitType,
  type RivalId,
  type RivalView,
  type SideId,
  type SideView,
  type SupportId,
  type UnitState,
  type UnitType,
  type UpgradeId,
  type UpcomingWave,
  type BuildingState,
  type ZoneState,
} from '../shared/types';
import { eyesOf, isArmy, isPlayerSide, sideOf, type AntBrain, type Order, type Projectile, type SimBuilding, type SimMine, type SimNode, type SimPad, type SimUnit, type Target } from './entities';
import { createHazard, type SimHazard } from './hazards';
import { isDark } from './light';
import { ANT_LARGE, ANT_SMALL, LARGE, Nav, SMALL, type Profile } from './nav';

export const seconds = (s: number): number => Math.round(s * TICK_RATE);

const CELL = 4;
export const TERRAIN_EARTH = SURFACES.indexOf('earth');

export interface MutableState {
  tick: number;
  time: number;
  readonly units: Map<EntityId, UnitState>;
  readonly buildings: Map<EntityId, BuildingState>;
  readonly nodes: Map<EntityId, NodeState>;
  readonly zones: Map<string, ZoneState>;
  readonly economy: PlayerEconomy;
  readonly stats: MissionStats;
  waves: UpcomingWave[];
  readonly pads: Map<EntityId, PadState>;
  readonly mines: Map<EntityId, MineState>;
  digs: DigState[];
  readonly support: Record<SupportId, number>;
  readonly fog: Uint8Array;
  fogVersion: number;
  waterLevel: number;
  readonly hazards: SimHazard[];
  ambient: AmbientState;
  readonly mown: Uint8Array;
  mownVersion: number;
  readonly rivals: readonly RivalView[];
}

/** One toy army: its books, what it sees and what it may use. */
export interface Side extends SideView {
  readonly id: SideId;
  readonly economy: PlayerEconomy;
  readonly stats: MissionStats;
  readonly support: Record<SupportId, number>;
  readonly fog: Uint8Array;
  fogVersion: number;
  readonly buildings: readonly PlayerBuildingType[];
  readonly units: readonly PlayerUnitType[];
  readonly upgrades: readonly UpgradeId[];
  readonly calls: readonly SupportId[];
  /** Set once it has lost its last Command Post in a war between several armies; see postLost. */
  out: Knockout | null;
}

/** All mutable game data plus the few operations every system shares. */
export class World {
  readonly mission: MissionDef;
  readonly difficulty: Difficulty;
  readonly terrain: TerrainGrid;
  readonly nav: Nav;
  readonly rng: Rng;
  readonly units = new Map<EntityId, SimUnit>();
  readonly buildings = new Map<EntityId, SimBuilding>();
  readonly nodes = new Map<EntityId, SimNode>();
  readonly zones = new Map<string, ZoneState>();
  readonly zoneDefs = new Map<string, ZoneDef>();
  readonly pads = new Map<EntityId, SimPad>();
  readonly mines = new Map<EntityId, SimMine>();
  readonly state: MutableState;
  /** Same content as `units`, for fast iteration in insertion order. */
  unitList: SimUnit[] = [];
  buildingList: SimBuilding[] = [];
  projectiles: Projectile[] = [];
  reveals: { x: number; y: number; radius: number; until: number; light?: boolean; side: SideId }[] = [];
  readonly player: Side;
  /** The armies against the player, in the order of RIVALS. */
  readonly rivals: readonly (Side & RivalView)[];
  /** The player first. */
  readonly sides: readonly Side[];
  private readonly armies: Partial<Record<SideId, Side>>;
  /** Armies that are out and fall apart, from their last Command Post outwards. */
  readonly ruins: { side: RivalId; x: number; y: number; since: number }[] = [];
  /** Lamps that stand on the map. */
  readonly lamps: readonly { x: number; y: number }[];
  /** Solid earth around: nobody sees or shoots through it. */
  readonly walled: boolean;
  /** Ants and soldiers still asleep, at most. */
  sleepers = 0;
  /** Support calls on their way. */
  deliveries: { support: SupportId; x: number; y: number; tick: number; side: SideId }[] = [];
  readonly antHp: number;
  readonly antDamage: number;
  readonly rivalDamage: number;
  private events: SimEvent[] = [];
  private nextId = 1;
  private readonly cols: number;
  private readonly rows: number;
  private readonly cells: SimUnit[][] = [];
  private usedCells: number[] = [];
  private alerts: { x: number; y: number; tick: number }[] = [];
  private failures = new Map<string, number>();
  /** Next time a useless shot at closed skin is worth a word. */
  shutNotice = 0;
  private anyDead = false;
  private batches = 0;
  private spitters = 0;
  /** Somebody who rallies others is on the field. */
  leaders = false;

  constructor(mission: MissionDef, options: SimOptions) {
    this.mission = mission;
    this.difficulty = options.difficulty;
    this.antHp = options.difficulty === 'easy' ? 0.8 : options.difficulty === 'hard' ? 1.15 : 1;
    this.antDamage = options.difficulty === 'easy' ? 0.7 : options.difficulty === 'hard' ? 1.2 : 1;
    this.rivalDamage = options.difficulty === 'easy' ? 0.8 : options.difficulty === 'hard' ? 1.1 : 1;
    this.terrain = rasterizeMap(mission.map);
    this.nav = new Nav(this.terrain);
    this.walled = this.terrain.surface.includes(TERRAIN_EARTH);
    this.lamps = mission.map.props.filter((p) => p.kind === 'lantern').map((p) => ({ x: p.x, y: p.y }));
    this.rng = new Rng(options.seed ^ (mission.id * 7919));
    this.cols = Math.ceil(this.terrain.width / CELL);
    this.rows = Math.ceil(this.terrain.height / CELL);
    for (let i = 0; i < this.cols * this.rows; i++) this.cells.push([]);
    const { rules, start } = mission;
    this.player = this.createSide('player', start.plastic, start.power, rules);
    this.rivals = RIVALS.flatMap((id) => {
      const def = mission[id];
      return def ? [this.createSide(id, def.plastic, def.power, { ...rules, ...def.rules })] : [];
    });
    this.sides = [this.player, ...this.rivals];
    this.armies = Object.fromEntries(this.sides.map((s) => [s.id, s]));
    const { player } = this;
    this.state = {
      tick: 0,
      time: 0,
      units: this.units,
      buildings: this.buildings,
      nodes: this.nodes,
      zones: this.zones,
      economy: player.economy,
      stats: player.stats,
      waves: [],
      pads: this.pads,
      mines: this.mines,
      digs: [],
      support: player.support,
      fog: player.fog,
      get fogVersion() {
        return player.fogVersion;
      },
      rivals: this.rivals,
      waterLevel: -Infinity,
      hazards: (mission.hazards ?? []).map(createHazard),
      ambient: { lighting: mission.rules.lighting, seconds: 0, vision: mission.rules.visionScale ?? 1 },
      mown: new Uint8Array(this.terrain.width * this.terrain.height),
      mownVersion: 0,
    };
  }

  private createSide<T extends SideId>(id: T, plastic: number, power: number, rules: Pick<MissionDef['rules'], 'buildings' | 'units' | 'upgrades' | 'support' | 'unitCap'>): Side & { id: T } {
    return {
      id,
      economy: { plastic, power, plasticDelivered: 0, powerDelivered: 0, powerRate: 0, unitCount: 0, unitCap: rules.unitCap },
      stats: { unitsTrained: 0, unitsLost: 0, antsKilled: 0, buildingsBuilt: 0, buildingsLost: 0 },
      support: Object.fromEntries(SUPPORTS.map((s) => [s, 0])) as Record<SupportId, number>,
      fog: new Uint8Array(this.terrain.width * this.terrain.height),
      fogVersion: 0,
      buildings: rules.buildings,
      units: rules.units,
      upgrades: rules.upgrades ?? [],
      calls: rules.support ?? [],
      out: null,
    };
  }

  /** The army this faction belongs to; null for ants and neutrals. */
  side(f: Faction): Side | null {
    const id = sideOf(f);
    return (id && this.armies[id]) ?? null;
  }

  get tick(): number {
    return this.state.tick;
  }
  get hazards(): SimHazard[] {
    return this.state.hazards;
  }
  /** Only what a lamp reaches is lit. */
  get dark(): boolean {
    return isDark(this.state.ambient.lighting);
  }

  emit(e: SimEvent): void {
    this.events.push(e);
  }
  drain(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  newId(): EntityId {
    return this.nextId++;
  }

  nextBatch(): number {
    return ++this.batches;
  }

  // --- lookup --------------------------------------------------------------

  target(id: EntityId | null | undefined): Target | null {
    if (!id) return null;
    const u = this.units.get(id);
    if (u) return u.dead ? null : u;
    const b = this.buildings.get(id);
    return b && !b.dead ? b : null;
  }

  rebuildCells(): void {
    for (const c of this.usedCells) this.cells[c].length = 0;
    this.usedCells.length = 0;
    for (const u of this.unitList) {
      if (u.dead) continue;
      const c = Math.min(this.rows - 1, (u.y / CELL) | 0) * this.cols + Math.min(this.cols - 1, (u.x / CELL) | 0);
      if (this.cells[c].length === 0) this.usedCells.push(c);
      this.cells[c].push(u);
    }
  }

  /** Living units whose centre lies within r of a point, appended to `out`. */
  near(x: number, y: number, r: number, out: SimUnit[]): SimUnit[] {
    out.length = 0;
    // Units move after the grid was built, hence the small margin.
    const m = r + 0.5;
    const x0 = Math.max(0, ((x - m) / CELL) | 0), x1 = Math.min(this.cols - 1, ((x + m) / CELL) | 0);
    const y0 = Math.max(0, ((y - m) / CELL) | 0), y1 = Math.min(this.rows - 1, ((y + m) / CELL) | 0);
    const rr = r * r;
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const cell = this.cells[j * this.cols + i];
        for (let k = 0; k < cell.length; k++) {
          const u = cell[k];
          if (u.dead) continue;
          const dx = u.x - x, dy = u.y - y;
          if (dx * dx + dy * dy <= rr) out.push(u);
        }
      }
    }
    return out;
  }

  /** What an army knows about the ground at this point. */
  fogAt(side: Side, x: number, y: number): number {
    return side.fog[this.nav.tileAt(x, y)];
  }

  profileFor(type: UnitType, faction: Faction): Profile {
    const large = UNIT_DEFS[type].radius > 0.5;
    return faction === 'ants' ? (large ? ANT_LARGE : ANT_SMALL) : large ? LARGE : SMALL;
  }

  /** Room in the air: only other flyers matter. */
  airSpot(x: number, y: number, radius: number): { x: number; y: number } {
    const inside = (px: number, py: number) => px > 1 && py > 1 && px < this.nav.w - 1 && py < this.nav.h - 1;
    const free = (px: number, py: number) => inside(px, py) && !this.unitList.some((u) => !u.dead && u.air && hypot(u.x - px, u.y - py) < (u.radius + radius) * 0.95);
    if (free(x, y)) return { x, y };
    for (let ring = 1; ring <= 12; ring++) {
      for (let k = 0; k < ring * 6; k++) {
        const a = (k / (ring * 6)) * Math.PI * 2 + ring;
        const px = x + cos(a) * ring * radius * 2, py = y + sin(a) * ring * radius * 2;
        if (free(px, py)) return { x: px, y: py };
      }
    }
    return { x: Math.max(1.2, Math.min(this.nav.w - 1.2, x)), y: Math.max(1.2, Math.min(this.nav.h - 1.2, y)) };
  }

  /** Closest standing room to a point, clear of other units, in the same connected area. */
  freeSpot(x: number, y: number, radius: number, profile: Profile, avoid: readonly { x: number; y: number; radius: number }[] = [], comp = 0, maxRing = 12): { x: number; y: number } | null {
    const nav = this.nav;
    if (!comp) {
      const n = nav.startNode(profile, x, y, 8);
      if (n < 0) return null;
      comp = nav.component(profile, n);
    }
    const ok = (px: number, py: number): boolean => {
      if (!nav.circleFree(px, py, radius)) return false;
      if (nav.component(profile, nav.nodeAt(profile, px, py)) !== comp) return false;
      for (const u of this.unitList) if (!u.dead && !u.air && hypot(u.x - px, u.y - py) < (u.radius + radius) * 0.95) return false;
      for (const a of avoid) if (hypot(a.x - px, a.y - py) < (a.radius + radius) * 0.95) return false;
      return true;
    };
    if (ok(x, y)) return { x, y };
    const step = Math.max(0.8, radius * 2);
    for (let ring = 1; ring <= maxRing; ring++) {
      const count = Math.ceil(ring * 6.3);
      let best: { x: number; y: number } | null = null;
      for (let k = 0; k < count && !best; k++) {
        const a = (k / count) * Math.PI * 2 + ring * 0.7;
        const px = x + cos(a) * ring * step, py = y + sin(a) * ring * step;
        if (ok(px, py)) best = { x: px, y: py };
      }
      if (best) return best;
    }
    return null;
  }

  // --- creation ------------------------------------------------------------

  createUnit(type: UnitType, faction: Faction, x: number, y: number, source: SimUnit['source'], opts: { tag?: string | null; facing?: number; hpFraction?: number } = {}): SimUnit {
    const def = UNIT_DEFS[type];
    const id = this.nextId++;
    const maxHp = isAntUnit(type) ? Math.round(def.hp * this.antHp) : def.hp;
    const facing = opts.facing ?? 0;
    // Every third Spitter can reach the sky, but only where the player may fly.
    const skyward = type === 'antSpitter' && faction === 'ants' && this.mission.rules.units.includes('helicopter') && this.spitters++ % 2 === 0;
    const u: SimUnit = {
      kind: 'unit', id, type, faction, x, y, prevX: x, prevY: y, facing, prevFacing: facing, aim: facing,
      hp: Math.max(1, Math.round(maxHp * (opts.hpFraction ?? 1))), maxHp, activity: 'idle', orders: [], target: null, carrying: null,
      inCover: false, concealed: false, lastHitTick: -9999, lastAttackTick: -9999, tag: opts.tag ?? null,
      charges: def.pads || def.mines ? { left: (def.pads ?? def.mines!).max, max: (def.pads ?? def.mines!).max } : null, skyward, windup: 0, empowered: false, slowed: false, asleep: false, fallen: 0,
      def, radius: def.radius, profile: this.profileFor(type, faction), air: !!def.air, dead: false, source, stranded: false, vulnerable: false,
      vx: 0, vy: 0, moving: false, goalX: x, goalY: y, goalField: -1, goalKind: 0, goalId: 0, speedScale: 1, ownPath: false,
      wpX: x, wpY: y, wpFinal: false, wpTick: 0, pathDist: 0, pathState: 'ok', breach: 0,
      checkX: x, checkY: y, checkTick: 0, stuck: 0, ghostUntil: -1, ejectX: 0, ejectY: 0, ejecting: false, lookAt: NaN, anchored: false,
      cooldown: 0, attacker: 0, attackerTick: -9999, engaged: false, anchorX: x, anchorY: y, batch: 0, spotted: 0, scanTick: 0, healTarget: 0,
      slowUntil: 0, windupStart: -1, deflectTick: -99, fallingBack: false, refill: 0, wakeTick: -1, wakeBy: 0, risesLeft: def.rises?.times ?? 0, riseTick: 0, aura: def.aura ? { zone: null } : null, leaveTick: 0, homeX: x, homeY: y, beat: [], posted: false, rallied: false,
      cargoAcc: 0, slotNode: 0, slot: -1, lastNode: 0, lastResource: null, lastNodeX: x, lastNodeY: y, workTimer: 0, spotX: 0, spotY: 0, spotFor: 0, depotId: 0,
      convoy: null, ant: null,
    };
    if (faction === 'ants' || (faction === 'neutral' && isAntUnit(type))) u.ant = this.newBrain(x, y);
    this.units.set(id, u);
    this.unitList.push(u);
    const k = this.nav.tileAt(x, y);
    for (const s of this.sides) if (s.fog[k] === FOG_VISIBLE) u.spotted |= eyesOf(s.id);
    this.emit({ type: 'unitSpawned', id, unit: type, faction, source });
    return u;
  }

  newBrain(x: number, y: number): AntBrain {
    return { role: 'none', homeX: x, homeY: y, homeId: 0, leash: 8, group: null, route: [], leg: 0, timer: 0, fleeUntil: 0, report: null, chaseStart: 0, ignoreUntil: 0, breach: 0, breachUntil: 0, faceId: 0, faceUntil: 0, waiting: false };
  }

  spawnUnits(spawns: readonly UnitSpawn[], source: SimUnit['source']): SimUnit[] {
    const out: SimUnit[] = [];
    for (const s of spawns) {
      const stranded = !!s.stranded;
      const faction: Faction = s.faction ?? (isAntUnit(s.unit) ? 'ants' : stranded ? 'neutral' : s.convoy ? 'ally' : 'player');
      const def = UNIT_DEFS[s.unit];
      const count = s.count ?? 1;
      const profile = this.profileFor(s.unit, faction);
      for (let i = 0; i < count; i++) {
        const spot = def.air ? this.airSpot(s.x, s.y, def.radius) : (this.freeSpot(s.x, s.y, def.radius + 0.06, profile) ?? { x: s.x, y: s.y });
        const u = this.createUnit(s.unit, faction, spot.x, spot.y, source, { tag: s.tag, facing: s.facing, hpFraction: s.hpFraction });
        u.vulnerable = !!s.vulnerable;
        if (stranded) {
          u.stranded = true;
          u.activity = 'stranded';
        }
        if (faction === 'ally') {
          u.homeX = s.x;
          u.homeY = s.y;
          if (s.patrol) u.beat = s.patrol;
          if (s.leaveAfter) u.leaveTick = this.tick + seconds(s.leaveAfter);
        }
        if (isRival(faction)) {
          if (s.patrol) u.beat = [{ x: s.x, y: s.y }, ...s.patrol];
          if (s.march) u.orders = s.march.map((p) => ({ kind: 'attackMove', x: p.x, y: p.y, shared: -1 }));
          u.posted = !!(s.patrol || s.march || s.guard || s.tag);
        }
        if (s.convoy && s.convoy.path.length) {
          u.convoy = { def: s.convoy, leg: 0, halted: false, arrived: false, lastEvent: -9999, clearSince: 0, announced: false };
          const end = s.convoy.path[s.convoy.path.length - 1];
          u.orders = [{ kind: 'convoy', x: end.x, y: end.y, shared: -1 }];
        }
        if (u.ant) {
          u.ant.homeX = s.x;
          u.ant.homeY = s.y;
          if (s.patrol && s.patrol.length) {
            u.ant.role = 'patrol';
            u.ant.route = [{ x: s.x, y: s.y }, ...s.patrol];
            u.ant.leash = 12;
          } else if (s.unit === 'antWorker' && !s.guard) {
            u.ant.role = 'forager';
          } else if (s.unit === 'antQueen') {
            u.ant.role = 'queen';
            u.ant.leash = s.guard?.radius ?? 5;
            u.aura = { zone: s.auraUntilZone ?? null };
          } else {
            u.ant.role = 'guard';
            u.ant.leash = s.guard?.radius ?? 7;
          }
          if (s.asleep) {
            u.asleep = true;
            u.ant.homeX = u.x;
            u.ant.homeY = u.y;
            this.sleepers++;
          }
        } else if (s.asleep) {
          u.asleep = true;
          this.sleepers++;
        }
        out.push(u);
      }
    }
    return out;
  }

  createBuilding(type: BuildingType, faction: Faction, tx: number, ty: number, complete: boolean, tag: string | null, hpFraction = 1, upgrades: readonly UpgradeId[] = []): SimBuilding {
    const def = BUILDING_DEFS[type];
    const id = this.nextId++;
    const tiles: number[] = [];
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) tiles.push((ty + j) * this.terrain.width + tx + i);
    const extra = upgrades.reduce((s, id) => s + (UPGRADE_DEFS[id].hp ?? 0), 0);
    const maxHp = isAntBuilding(type) ? Math.round(def.hp * (this.difficulty === 'easy' ? 0.85 : 1)) : def.hp + extra;
    const b: SimBuilding = {
      kind: 'building', id, type, faction, x: tx + def.size / 2, y: ty + def.size / 2, tx, ty, size: def.size,
      hp: complete ? Math.max(1, Math.round(maxHp * hpFraction)) : Math.max(1, Math.round(maxHp * 0.1)), maxHp,
      complete, progress: complete ? 1 : 0, queue: [], rally: null, upgrades: [...upgrades], upgrading: null, shut: false, target: null, aim: 0, lastHitTick: -9999, lastAttackTick: -9999, tag,
      def, weapon: buildingWeapon({ type, upgrades }), dead: false, tiles, builders: 0, buildersLast: 0, cooldown: 0, attacker: 0, attackerTick: -9999, flooded: false, powerAcc: 0, repairAcc: 0,
      scanTick: 0,
    };
    this.buildings.set(id, b);
    this.buildingList.push(b);
    this.nav.occupy(tiles, id, isAntBuilding(type) ? 'none' : type === 'barricade' ? 'barricade' : 'building');
    this.ejectFrom(tiles);
    return b;
  }

  spawnBuildings(spawns: readonly BuildingSpawn[]): SimBuilding[] {
    return spawns.map((s) => {
      const faction: Faction = s.faction ?? (isAntBuilding(s.building) ? 'ants' : 'player');
      return this.createBuilding(s.building, faction, s.tx, s.ty, true, s.tag ?? null, s.hpFraction ?? 1, s.upgrades ?? []);
    });
  }

  createNode(s: NodeSpawn): SimNode {
    const def = NODE_DEFS[s.node];
    const id = this.nextId++;
    const tiles: number[] = [];
    // Crumbs lie flat; ants and soldiers walk over them. Toys are obstacles.
    if (s.node !== 'crumbs') {
      const r = def.radius;
      for (let j = Math.floor(s.y - r); j <= Math.floor(s.y + r); j++) {
        for (let i = Math.floor(s.x - r); i <= Math.floor(s.x + r); i++) {
          if (i < 1 || j < 1 || i >= this.terrain.width - 1 || j >= this.terrain.height - 1) continue;
          if (hypot(i + 0.5 - s.x, j + 0.5 - s.y) < r - 0.1) tiles.push(j * this.terrain.width + i);
        }
      }
    }
    const node: SimNode = {
      kind: 'node', id, type: s.node, resource: def.resource, x: s.x, y: s.y, radius: def.radius, amount: Math.round(s.amount), maxAmount: Math.round(s.amount),
      tag: s.tag ?? null, tiles, slots: [], slotsVersion: -1, bays: [], baysVersion: -1, flooded: false,
    };
    this.nodes.set(id, node);
    if (tiles.length) {
      this.nav.occupy(tiles.filter((t) => !this.nav.solid[t]), -id, 'none');
      node.tiles = tiles.filter((t) => this.nav.owner[t] === -id);
      this.ejectFrom(tiles);
    }
    return node;
  }

  createZone(z: ZoneDef): void {
    const owner = z.owner ?? 'neutral';
    this.zoneDefs.set(z.id, z);
    this.zones.set(z.id, {
      id: z.id, label: z.label, x: z.x, y: z.y, radius: z.radius, capturable: !!z.capturable, owner,
      control: owner === 'player' ? 1 : owner === 'neutral' ? 0 : -1, contested: false, visible: z.visible ?? true,
    });
  }

  /** Slide units off tiles that just became solid. */
  ejectFrom(tiles: readonly number[]): void {
    if (!tiles.length) return;
    for (const u of this.unitList) {
      if (u.dead || u.air || this.nav.circleFree(u.x, u.y, u.radius * 0.98)) continue;
      const from = u.ejecting ? { x: u.ejectX, y: u.ejectY } : u;
      if (u.ejecting && this.nav.circleFree(from.x, from.y, u.radius * 0.98)) continue;
      this.startEject(u);
    }
  }

  startEject(u: SimUnit): void {
    const n = this.nav.startNode(u.profile, u.x, u.y, 10);
    if (n < 0) return;
    u.ejecting = true;
    u.ejectX = this.nav.nodeX(u.profile, n);
    u.ejectY = this.nav.nodeY(u.profile, n);
    u.wpTick = 0;
  }

  // --- removal -------------------------------------------------------------

  killUnit(u: SimUnit): void {
    if (u.dead) return;
    u.dead = true;
    u.hp = 0;
    this.anyDead = true;
    if (isArmy(u.faction)) this.side(u.faction)!.stats.unitsLost++;
    if (u.faction === 'ants') for (const s of this.sides) s.stats.antsKilled++;
    this.emit({ type: 'unitDied', id: u.id, unit: u.type, faction: u.faction, x: u.x, y: u.y, facing: u.facing, tag: u.tag });
    if (u.ant?.group) u.ant.group.alive--;
  }

  /** Used up by its own effect: gone, but not a loss. */
  expend(u: SimUnit): void {
    this.leave(u);
  }

  /** Leaves the map alive, and tells everybody. */
  leave(u: SimUnit): void {
    if (u.dead) return;
    this.removeUnit(u);
    this.emit({ type: 'unitLeft', id: u.id, unit: u.type, faction: u.faction, tag: u.tag, x: u.x, y: u.y });
  }

  /** Quiet removal (scouts slipping back into the nest). */
  removeUnit(u: SimUnit): void {
    if (u.dead) return;
    u.dead = true;
    this.anyDead = true;
    if (u.ant?.group) u.ant.group.alive--;
  }

  killBuilding(b: SimBuilding): void {
    if (b.dead) return;
    b.dead = true;
    b.hp = 0;
    this.anyDead = true;
    const side = b.faction === 'ally' ? null : this.side(b.faction);
    if (side) {
      side.stats.buildingsLost++;
      for (const item of b.queue) {
        side.economy.plastic += UNIT_DEFS[item.unit].cost.plastic;
        side.economy.power += UNIT_DEFS[item.unit].cost.power;
      }
      b.queue.length = 0;
      if (b.upgrading) {
        const { cost } = UPGRADE_DEFS[b.upgrading.id];
        side.economy.plastic += cost.plastic;
        side.economy.power += cost.power;
        b.upgrading = null;
      }
    }
    this.nav.release(b.tiles, this.terrain);
    this.emit({ type: 'buildingDestroyed', id: b.id, building: b.type, faction: b.faction, x: b.x, y: b.y, size: b.size, tag: b.tag });
    if (b.type === 'hq' && b.complete) this.postLost(b);
  }

  /** In a war between several armies, one without a Command Post is out. The player's own case is for the mission to judge. */
  private postLost(last: SimBuilding): void {
    const army = last.faction;
    const side = this.side(army);
    if (!isRival(army) || !side || side.out || this.rivals.length < 2) return;
    if (this.buildingList.some((b) => b.type === 'hq' && b.complete && !b.dead && b.faction === army)) return;
    const shooter = this.units.get(last.attacker) ?? this.buildings.get(last.attacker);
    const by = shooter ? sideOf(shooter.faction) : null;
    side.out = { time: this.state.time, by };
    this.ruins.push({ side: army, x: last.x, y: last.y, since: this.tick });
    this.emit({ type: 'armyOut', army, by, x: last.x, y: last.y });
    for (const z of this.zones.values()) {
      if (z.owner !== army) continue;
      z.owner = 'neutral';
      z.control = 0;
      this.emit({ type: 'zoneCaptured', zone: z.id, owner: 'neutral' });
    }
  }

  dismantle(b: SimBuilding): void {
    b.dead = true;
    this.anyDead = true;
    this.nav.release(b.tiles, this.terrain);
    this.emit({ type: 'buildingRemoved', id: b.id, building: b.type, x: b.x, y: b.y, size: b.size });
  }

  removeNode(n: SimNode): void {
    this.nodes.delete(n.id);
    if (n.tiles.length) this.nav.release(n.tiles, this.terrain);
    this.emit({ type: 'nodeDepleted', id: n.id, x: n.x, y: n.y });
  }

  sweep(): void {
    if (!this.anyDead) return;
    this.anyDead = false;
    for (const u of this.unitList) if (u.dead) this.units.delete(u.id);
    for (const b of this.buildingList) if (b.dead) this.buildings.delete(b.id);
    this.unitList = this.unitList.filter((u) => !u.dead);
    this.buildingList = this.buildingList.filter((b) => !b.dead);
  }

  // --- player feedback -----------------------------------------------------

  underAttack(t: Target): void {
    const guest = t.faction === 'neutral' && t.kind === 'unit' && !!t.ant;
    if (!isPlayerSide(t.faction) && !guest) return;
    const now = this.tick;
    this.alerts = this.alerts.filter((a) => now - a.tick < seconds(9));
    for (const a of this.alerts) if (hypot(a.x - t.x, a.y - t.y) < 13) return;
    this.alerts.push({ x: t.x, y: t.y, tick: now });
    const what = t.faction !== 'player' ? 'ally' : t.kind === 'building' ? 'building' : t.def.gatherPerSecond ? 'worker' : 'unit';
    this.emit({ type: 'underAttack', id: t.id, what, x: t.x, y: t.y });
  }

  /** At most one identical message every few seconds. */
  orderFailed(units: readonly SimUnit[], code: import('../shared/commands').FailCode, message: string, x: number, y: number): void {
    const own = units.filter((u) => u.faction === 'player');
    if (!own.length) return;
    const last = this.failures.get(message);
    if (last !== undefined && this.tick - last < seconds(5)) return;
    this.failures.set(message, this.tick);
    this.emit({ type: 'orderFailed', units: own.map((u) => u.id), code, message, x, y });
  }

  setOrders(u: SimUnit, orders: Order[]): void {
    u.orders = orders;
  }
}
