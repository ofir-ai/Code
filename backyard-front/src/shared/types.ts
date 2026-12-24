/**
 * Shared contracts - state side.
 *
 * World space: +x is east, +y is SOUTH (north is up on the minimap). One world
 * unit is one tile. Tile (i, j) covers [i, i+1) x [j, j+1). The renderer maps
 * sim (x, y) to three.js (x, elevation, z = y).
 *
 * Angles are radians, measured as Math.atan2(dy, dx) in sim space.
 */

export const TICK_RATE = 20;
export const TICK_SECONDS = 1 / TICK_RATE;

export type EntityId = number;

export interface Vec2 {
  x: number;
  y: number;
}

/** 'ally' units are friendly but not under player control (convoys, relief). */
export type Faction = 'player' | 'ally' | 'ants' | 'neutral';

export type PlayerUnitType =
  | 'worker'
  | 'trooper'
  | 'scout'
  | 'medic'
  | 'lobber'
  | 'sprayer'
  | 'tank'
  | 'truck';
export type AntUnitType = 'antWorker' | 'antScout' | 'antSoldier' | 'antSpitter' | 'antMajor';
export type UnitType = PlayerUnitType | AntUnitType;

export type PlayerBuildingType =
  | 'hq'
  | 'depot'
  | 'barracks'
  | 'power'
  | 'workshop'
  | 'barricade'
  | 'gunnest'
  | 'zapper'
  | 'lightpost'
  | 'outpost';
export type AntBuildingType = 'nest' | 'burrow' | 'mound';
export type BuildingType = PlayerBuildingType | AntBuildingType;

/** Player resources. 'food' is only gathered by ant foragers. */
export type ResourceKind = 'plastic' | 'power' | 'food';
export type NodeType =
  | 'toyTruck' // plastic
  | 'toyRobot' // plastic
  | 'toyCastle' // plastic, large
  | 'batteryPack' // power
  | 'crumbs'; // food

export type UnitActivity =
  | 'idle'
  | 'moving'
  | 'attacking'
  | 'gathering'
  | 'returning' // carrying cargo home
  | 'building'
  | 'repairing'
  | 'healing'
  | 'stranded'; // neutral unit waiting to be found

export type OrderKind =
  | 'move'
  | 'attackMove'
  | 'attack'
  | 'gather'
  | 'return'
  | 'build'
  | 'repair'
  | 'heal'
  | 'patrol'
  | 'follow'
  | 'hold'
  | 'convoy';

export interface OrderView {
  kind: OrderKind;
  x?: number;
  y?: number;
  target?: EntityId;
}

export interface UnitState {
  kind: 'unit';
  id: EntityId;
  type: UnitType;
  faction: Faction;
  x: number;
  y: number;
  /** Position/facing at the start of the current tick, for interpolation. */
  prevX: number;
  prevY: number;
  facing: number;
  prevFacing: number;
  /** Turret/aim direction for tanks; equals facing for everything else. */
  aim: number;
  hp: number;
  maxHp: number;
  activity: UnitActivity;
  /** Current order followed by any queued orders, for path/waypoint display. */
  orders: OrderView[];
  target: EntityId | null;
  carrying: { resource: ResourceKind; amount: number } | null;
  /** Next to cover: ranged damage taken is reduced. */
  inCover: boolean;
  /** Standing in tall grass: only seen from short range. */
  concealed: boolean;
  lastHitTick: number;
  lastAttackTick: number;
  /** Script tag from the mission definition (e.g. 'convoy', 'squad-a'). */
  tag: string | null;
}

export interface QueueItem {
  unit: UnitType;
  /** 0..1; only the first item advances. */
  progress: number;
  /** True while the first item is waiting (unit cap reached or exit blocked). */
  blocked: boolean;
}

export interface BuildingState {
  kind: 'building';
  id: EntityId;
  type: BuildingType;
  faction: Faction;
  /** Centre in world units. */
  x: number;
  y: number;
  /** Top-left tile and footprint edge length in tiles. */
  tx: number;
  ty: number;
  size: number;
  hp: number;
  maxHp: number;
  complete: boolean;
  /** Construction progress 0..1 (1 when complete). */
  progress: number;
  queue: QueueItem[];
  rally: { x: number; y: number; target: EntityId | null } | null;
  target: EntityId | null;
  aim: number;
  lastHitTick: number;
  lastAttackTick: number;
  tag: string | null;
}

export interface NodeState {
  kind: 'node';
  id: EntityId;
  type: NodeType;
  resource: ResourceKind;
  x: number;
  y: number;
  radius: number;
  amount: number;
  maxAmount: number;
  tag: string | null;
}

export type EntityState = UnitState | BuildingState | NodeState;

export interface ZoneState {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  /** Capturable zones change owner when one side alone stands inside. */
  capturable: boolean;
  owner: 'player' | 'ants' | 'neutral';
  /** Capture meter, -1 (fully ants) .. 0 (neutral) .. +1 (fully player). */
  control: number;
  contested: boolean;
  /** Whether the renderer should draw it and the minimap should mark it. */
  visible: boolean;
}

export interface UpcomingWave {
  id: string;
  label: string;
  /** Seconds until the wave leaves its spawn point. */
  eta: number;
  x: number;
  y: number;
  major: boolean;
}

export interface PlayerEconomy {
  plastic: number;
  power: number;
  /** Running totals actually delivered by workers this mission. */
  plasticDelivered: number;
  powerDelivered: number;
  /** Power per minute from completed power stations. */
  powerRate: number;
  unitCount: number;
  unitCap: number;
}

export interface MissionStats {
  unitsTrained: number;
  unitsLost: number;
  antsKilled: number;
  buildingsBuilt: number;
  buildingsLost: number;
}

export const FOG_HIDDEN = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

/** Everything the presentation and the mission runtime may read. Read-only outside src/sim. */
export interface SimState {
  readonly tick: number;
  /** Seconds since mission start (tick / TICK_RATE). */
  readonly time: number;
  readonly units: ReadonlyMap<EntityId, UnitState>;
  readonly buildings: ReadonlyMap<EntityId, BuildingState>;
  readonly nodes: ReadonlyMap<EntityId, NodeState>;
  readonly zones: ReadonlyMap<string, ZoneState>;
  readonly economy: PlayerEconomy;
  readonly stats: MissionStats;
  readonly waves: readonly UpcomingWave[];
  /** width*height, row-major, FOG_* values for the player side. */
  readonly fog: Uint8Array;
  /** Bumped every time `fog` changes, so the renderer can skip uploads. */
  readonly fogVersion: number;
  /** Ground below this elevation is under water. -Infinity when dry. */
  readonly waterLevel: number;
}
