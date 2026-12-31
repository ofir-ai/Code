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

/** The toy armies against the player. Each is a full side with its own base, economy and orders. */
export const RIVALS = ['tan', 'blue', 'red'] as const;
export type RivalId = (typeof RIVALS)[number];
/** 'ally' units are friendly but not under player control (convoys, relief). */
export type Faction = 'player' | 'ally' | RivalId | 'ants' | 'neutral';
/** The armies that own bases, spend plastic and give commands. */
export type SideId = 'player' | RivalId;
export type ZoneOwner = SideId | 'ants' | 'neutral';
export const isRival = (f: string): f is RivalId => (RIVALS as readonly string[]).includes(f);

export type PlayerUnitType =
  | 'worker'
  | 'trooper'
  | 'scout'
  | 'medic'
  | 'lobber'
  | 'sprayer'
  | 'tank'
  | 'truck'
  | 'scrapHauler'
  | 'dozer'
  | 'buggy'
  | 'halftrack'
  | 'helicopter'
  | 'stickerLayer'
  | 'popbot'
  | 'mortar'
  | 'marksman'
  | 'gunner'
  | 'rocketeer'
  | 'thumper'
  | 'sweeper'
  // Heroes: one of each at a time.
  | 'sprue'
  | 'dash'
  | 'mold';
export type AntUnitType =
  | 'antWorker'
  | 'antScout'
  | 'antSoldier'
  | 'antSpitter'
  | 'antMajor'
  | 'antTunneler'
  | 'antGuard'
  | 'antWinged'
  | 'antQueen'
  | 'antHollow';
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
  | 'outpost'
  | 'tower'
  | 'bunker';
/**
 * 'tunnel' is the short-lived hole a Tunneler opens behind a defensive line.
 * 'sporecap' and 'heartcap' are the fungus behind the Hollow Ants.
 */
export type AntBuildingType = 'nest' | 'burrow' | 'mound' | 'tunnel' | 'sporecap' | 'heartcap';
export type BuildingType = PlayerBuildingType | AntBuildingType;

/** In-place improvements. Each belongs to one building type; see UPGRADE_DEFS. */
export type UpgradeId = 'annex' | 'mast' | 'locker' | 'gearworks' | 'arcCoil' | 'skyZapper';
/** Calls the player can make once the Signal Mast stands; see SUPPORT_DEFS. */
export type SupportId = 'airmail' | 'flare';

/** Player resources. 'food' is only gathered by ant foragers. */
export type ResourceKind = 'plastic' | 'power' | 'food';
export type NodeType =
  | 'toyTruck' // plastic
  | 'toyRobot' // plastic
  | 'toyCastle' // plastic, large
  | 'batteryPack' // power
  | 'crumbs'; // food

export type Lighting = 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night' | 'overcast' | 'shed' | 'lamplight' | 'burrow' | 'mist' | 'dawn' | 'kitchen' | 'lounge' | 'tv';

export type UnitActivity =
  | 'idle'
  | 'moving'
  | 'attacking'
  | 'gathering'
  | 'returning' // carrying cargo home
  | 'building'
  | 'repairing'
  | 'healing'
  | 'clearing' // digging away a mound or filling in a tunnel
  | 'laying' // putting down a sticker pad or a mine
  | 'sweeping' // taking an enemy mine apart
  | 'digging' // Tunneler going underground
  | 'retreating' // badly damaged helicopter falling back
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
  | 'convoy'
  | 'clear'
  | 'pad'
  | 'mine'
  | 'sweep'
  | 'burst'
  | 'retreat'
  | 'leave';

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
  /** Sticker pads left on a Sticker-Layer, or mines left on whoever lays them; null for everything else. */
  charges: { left: number; max: number } | null;
  /** Spitter that can also hit flying targets. */
  skyward: boolean;
  /** 0..1 while a skyward Spitter rears up for an anti-air shot. */
  windup: number;
  /** Strengthened by the Ant Queen. */
  empowered: boolean;
  /** Feet stuck: on a sticker pad or soaked in foam. */
  slowed: boolean;
  /** Sleeping ant: harmless until noise, footsteps or a hit wakes it. */
  asleep: boolean;
  /** Hollow Ant on the ground: 1 when it falls, counting down to 0 when it gets up again. */
  fallen: number;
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
  /** Improvements already fitted, in order. */
  upgrades: UpgradeId[];
  /** Improvement being fitted right now, progress 0..1. */
  upgrading: { id: UpgradeId; progress: number } | null;
  /** Spore Cap closed up in the dark: next to nothing gets through. */
  shut: boolean;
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

/** Adhesive pad on the ground. Every ant that steps on it uses up some glue. */
export interface PadState {
  id: EntityId;
  faction: Faction;
  x: number;
  y: number;
  radius: number;
  /** Ants it can still catch. */
  left: number;
  max: number;
  /** Seconds until it dries out by itself. */
  expires: number;
}

/** Snap-cap mine. Goes off under the first enemy that walks or rolls over it. */
export interface MineState {
  id: EntityId;
  faction: SideId;
  x: number;
  y: number;
  /** A moment after it was laid. */
  armed: boolean;
  /** The player has found it; one of the player's own: some other army has. Its own side always knows. */
  known: boolean;
}

/** Soil that is moving because something digs its way up. */
export interface DigState {
  id: EntityId;
  x: number;
  y: number;
  /** 0..1; the exit opens at 1. */
  progress: number;
}

/** Something huge that follows its own path and flattens whatever is in the way. */
export type HazardKind = 'mower' | 'vacuum';

export interface HazardState {
  id: string;
  kind: HazardKind;
  label: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  facing: number;
  prevFacing: number;
  /** Footprint across and along the direction it moves in. */
  width: number;
  length: number;
  phase: 'idle' | 'warning' | 'running' | 'halted' | 'done';
  /** Seconds until it sets off, while in 'warning'. */
  eta: number;
  /** Share of the path behind it, 0..1. */
  progress: number;
  path: readonly Vec2[];
  /** Goes only with an escort, and spares the player's side. */
  escorted: boolean;
}

/** Light and sight on the whole map; missions can change it on the way. */
export interface AmbientState {
  lighting: Lighting;
  /** Seconds the last change takes. */
  seconds: number;
  /** Multiplier on every player vision radius. */
  vision: number;
}

export interface ZoneState {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  /** Capturable zones change owner when one side alone stands inside. */
  capturable: boolean;
  owner: ZoneOwner;
  /**
   * Capture meter, -1 (fully the enemy's) .. 0 (neutral) .. +1 (fully player).
   * The enemy is another army where there is one, and the ants everywhere else.
   */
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

/** Books, sight and rules of one toy army. */
export interface SideView {
  readonly economy: PlayerEconomy;
  readonly stats: MissionStats;
  readonly support: Readonly<Record<SupportId, number>>;
  readonly fog: Uint8Array;
}

/** How an army left the field: after how many seconds, and whose last shot it was. */
export interface Knockout {
  readonly time: number;
  readonly by: SideId | null;
}

/** One of the armies against the player. */
export interface RivalView extends SideView {
  readonly id: RivalId;
  /** Set once it has lost its last Command Post. Only where several of them take part. */
  readonly out: Knockout | null;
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
  readonly pads: ReadonlyMap<EntityId, PadState>;
  readonly mines: ReadonlyMap<EntityId, MineState>;
  readonly digs: readonly DigState[];
  /** Seconds until each support call is ready again (0 = ready). */
  readonly support: Readonly<Record<SupportId, number>>;
  /** width*height, row-major, FOG_* values for the player side. */
  readonly fog: Uint8Array;
  /** Bumped every time `fog` changes, so the renderer can skip uploads. */
  readonly fogVersion: number;
  /** Ground below this elevation is under water. -Infinity when dry. */
  readonly waterLevel: number;
  readonly hazards: readonly HazardState[];
  readonly ambient: Readonly<AmbientState>;
  /** 1 on tiles the mower has been over. */
  readonly mown: Uint8Array;
  readonly mownVersion: number;
  /** The other armies' side of things, if there are any. For result screens and tests, not for the HUD. */
  readonly rivals: readonly RivalView[];
}
