import type {
  AntUnitType,
  BuildingType,
  EntityId,
  Faction,
  HazardKind,
  Lighting,
  NodeType,
  PlayerBuildingType,
  PlayerUnitType,
  SimState,
  SupportId,
  UnitType,
  SideId,
  RivalId,
  UpgradeId,
  Vec2,
  ZoneOwner,
} from './types';
import type { Command, CommandResult, PlacementCheck } from './commands';
import type { GameEvent, SimEvent } from './events';
import type { MapDef, TerrainGrid } from './terrain';

// ---------------------------------------------------------------------------
// Mission data (authored in src/campaign, consumed by src/sim and src/present)
// ---------------------------------------------------------------------------

export interface UnitSpawn {
  unit: UnitType;
  x: number;
  y: number;
  count?: number;
  /** Default: 'player' for toy units, 'ants' for ants. */
  faction?: Faction;
  tag?: string;
  facing?: number;
  hpFraction?: number;
  /**
   * Neutral units that join the player when a player unit comes within ~3.5
   * tiles. They do not move, and ants ignore them unless `vulnerable`.
   */
  stranded?: boolean;
  vulnerable?: boolean;
  /** Move along a fixed path; see ConvoyDef. */
  convoy?: ConvoyDef;
  /** Ants and soldiers of the other armies: stay near the spawn point and defend it. */
  guard?: { radius: number };
  /** Ants, allies and the other armies: loop through these points until something is spotted. */
  patrol?: Vec2[];
  /** Other armies only: advance through these points, fighting whatever is met. */
  march?: Vec2[];
  /** Allies only: go home after this many seconds on the map. */
  leaveAfter?: number;
  /** Ant Queen: her aura ends, and she goes below, once the player owns this zone. */
  auraUntilZone?: string;
  /** Ants and soldiers of the other armies: motionless until noise, footsteps, a hit or the script wakes it. */
  asleep?: boolean;
}

export interface ConvoyDef {
  path: Vec2[];
  /** Only advance while a player combat unit is within this many tiles. */
  escortRadius?: number;
  /** Halt while enemies are within this many tiles. */
  haltRadius?: number;
  /** The first vehicle stays behind its escort, and the others follow it as long as it is close. */
  column?: boolean;
}

export interface BuildingSpawn {
  building: BuildingType;
  /** Top-left tile. */
  tx: number;
  ty: number;
  faction?: Faction;
  tag?: string;
  hpFraction?: number;
  /** Improvements it already has when the mission starts. */
  upgrades?: UpgradeId[];
}

export interface NodeSpawn {
  node: NodeType;
  x: number;
  y: number;
  amount: number;
  tag?: string;
}

/** A snap-cap mine that already lies there. */
export interface MineSpawn {
  x: number;
  y: number;
  /** Default: the Tan army. */
  faction?: SideId;
}

export interface ZoneDef {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  capturable?: boolean;
  /** Seconds for one side to take it from neutral. Default 8. */
  captureTime?: number;
  owner?: ZoneOwner;
  /** Drawn on the ground and minimap. Default true. */
  visible?: boolean;
  /** Whoever holds it gets this much plastic every `every` seconds. */
  supply?: { plastic: number; every: number };
}

export type AntMix = Partial<Record<AntUnitType, number>>;

export interface WaveDef {
  id: string;
  label: string;
  /** Mission time in seconds; omit for waves started by the script. */
  at?: number;
  /** Seconds of telegraph before launch. Default 15. */
  warning?: number;
  major?: boolean;
  /** Spawn point, normally at a nest, burrow or map edge. */
  from: Vec2;
  /** The wave does not launch if this tagged building has been destroyed. */
  requiresTag?: string;
  units: AntMix;
  /** Waypoints walked before the target. */
  via?: Vec2[];
  /**
   * 'hq' = nearest player HQ, 'gatherers' = the most exposed Hauler, 'squad' = whoever
   * is closest, otherwise a point, the tag of an entity, or a machine to swarm around.
   */
  target: 'hq' | 'gatherers' | 'squad' | { tag: string } | { hazard: string } | Vec2;
  /**
   * Goes under the defences instead of over them. One Tunneler walks to `dig`
   * and disappears there; soil then moves at the least guarded of `exits` for
   * `soil` seconds before a Tunnel Exit opens and the rest climbs out. Killing
   * the Tunneler on the way, or closing the exit, stops whoever is still below.
   */
  tunnel?: { dig: Vec2; exits: Vec2[]; /** Default 8. */ soil?: number };
  /** Repeat every N seconds, multiplying counts by `growth` each time. */
  repeat?: { every: number; growth?: number; times?: number };
}

export interface AntColonyDef {
  waves: WaveDef[];
  /** Foragers per nest/burrow that gather crumbs and flee or call for help. */
  foragersPerNest?: number;
  /** Seconds between scouts sent along routes toward the player. 0 = none. */
  scoutInterval?: number;
  scoutRoutes?: Vec2[][];
  /**
   * Reactive behaviour: when set, nests save up food (income below plus what
   * foragers bring home) and launch raids against exposed player structures,
   * workers and contested zones, stronger as the player expands.
   */
  raids?: {
    /** No raids before this time. */
    firstAt: number;
    interval: number;
    /** Starting size in "soldier equivalents" and growth per raid. */
    size: number;
    growth: number;
    maxSize: number;
    mix: AntUnitType[];
  };
  /** Ants kept at each nest/burrow, replaced slowly while it stands. */
  garrison?: AntMix;
  /** Each Spore Cap grows a Hollow Ant every so many seconds, up to `max` at a time. */
  sprouts?: { every: number; max: number };
}

/** An army against the player: what it starts with, what it may use, and who gives its orders. */
export interface RivalDef {
  plastic: number;
  power: number;
  /** Default: the same as the player's. */
  rules?: Partial<Pick<MissionRules, 'buildings' | 'units' | 'upgrades' | 'support' | 'unitCap'>>;
  /** Leave out when a person or the script gives the orders. */
  commander?: CommanderDef;
}

export type CommanderLevel = 'easy' | 'normal' | 'hard';

export interface CommanderDef {
  /** Omit to follow the chosen difficulty. */
  level?: CommanderLevel;
  /**
   * 'full' runs a whole base: gathers, builds, trains, defends, attacks.
   * 'garrison' only trains, repairs and holds its ground, with sorties.
   */
  style?: 'full' | 'garrison';
  /** No attack before this time, in seconds. */
  firstAttack?: number;
  /** Seconds between attacks. */
  interval?: number;
  /** Fighters in the first attack, and how many more each time. */
  size?: number;
  growth?: number;
  maxSize?: number;
  /** Sends no more than planned and keeps everybody else at home; otherwise most of its army goes along. */
  measured?: boolean;
  /** What it likes to train, all alike or with weights; default is a sensible mix of what is allowed. */
  mix?: PlayerUnitType[] | Partial<Record<PlayerUnitType, number>>;
}

/** A machine on a fixed path that flattens everything under it. */
export interface HazardDef {
  id: string;
  label: string;
  /** Default 'mower'. A robot vacuum is round and waits in its dock in plain sight. */
  kind?: HazardKind;
  path: Vec2[];
  /** A second round, from where the first one ended, when the script starts it again. */
  again?: Vec2[];
  /** Tiles per second. */
  speed: number;
  /** Mission time it sets off; omit when the script starts it. */
  at?: number;
  /** Seconds of warning before it moves. Default 25. */
  warning?: number;
  /** Default 11 across, 9 along. */
  width?: number;
  length?: number;
  /**
   * With this it is on our side: it spares player units and structures, moves
   * only while soldiers are within `radius`, and stalls when `jam` ants cling to it.
   */
  escort?: { radius: number; jam: number };
}

export type SpeakerId = 'command' | 'engineer' | 'scout' | 'field' | 'rival' | 'blue' | 'red' | 'unknown';

export interface MissionRules {
  buildings: PlayerBuildingType[];
  units: PlayerUnitType[];
  /** Improvements on offer; none by default. */
  upgrades?: UpgradeId[];
  /** Support calls on offer once a Signal Mast stands. */
  support?: SupportId[];
  unitCap: number;
  /** Multiplies every player vision radius. Night missions use ~0.55. */
  visionScale?: number;
  /** Lighting preset for the renderer. */
  lighting: Lighting;
  /** Soldiers and vehicles carry small lamps, and something looks back out of the dark. */
  eerie?: boolean;
}

/**
 * Objective definitions. Evaluated by the mission runtime (src/campaign) from
 * SimState and events only.
 */
export type ObjectiveDef = {
  id: string;
  text: string;
  /** One-line hint shown under the active objective. */
  hint?: string;
  optional?: boolean;
  /** Hidden until these objectives complete. */
  after?: string[];
  markers?: Vec2[];
} & (
  | { kind: 'collect'; resource: 'plastic' | 'power'; amount: number; /** Only count deliveries at this depot tag/zone. */ zone?: string }
  | { kind: 'build'; building: PlayerBuildingType; count: number; zone?: string }
  | { kind: 'train'; unit: PlayerUnitType | 'combat'; count: number }
  /** Improvements fitted by the player; `count` buildings must have it. */
  | { kind: 'upgrade'; upgrade: UpgradeId; count: number }
  | { kind: 'destroy'; tag: string; count: number }
  | { kind: 'defeatWaves'; waves: string[] }
  | { kind: 'survive'; seconds: number }
  | { kind: 'reach'; zone: string; unit?: PlayerUnitType | 'any' | 'combat'; tag?: string; count: number }
  /** Tagged convoy/ally units arriving; `lossesAllowed` before it fails. */
  | { kind: 'escort'; tag: string; count: number }
  | { kind: 'rescue'; tag: string; count: number }
  /** Hold all listed zones at once for `seconds` (cumulative unless strict). */
  | { kind: 'hold'; zones: string[]; seconds: number; strict?: boolean }
  | { kind: 'capture'; zones: string[] }
  /** Tagged neutral foragers bring home this much food while `minAlive` of them live. */
  | { kind: 'protect'; tag: string; food: number; minAlive: number }
  /** Nobody with this tag wakes up before the objective `until` is done. */
  | { kind: 'quiet'; tag: string; until: string }
  /** The mower flattens this many ants. */
  | { kind: 'crush'; count: number }
  /** An escorted machine reaches the end of its path. */
  | { kind: 'drive'; hazard: string }
  /** This army has no finished Command Post left. Default: the Tan army. */
  | { kind: 'conquer'; army?: RivalId }
  /** Script-driven: completed by an `completeObjective` action. */
  | { kind: 'script' }
);

export type FailDef = { reason: string } & (
  /** All player HQs destroyed (after one existed). */
  | { kind: 'noHq'; /** Ignore until this time. */ after?: number; /** One still being built is no help. */ finished?: boolean }
  | { kind: 'tagLost'; tag: string; minAlive: number }
  | { kind: 'noUnits' }
  | { kind: 'buildingLost'; tag: string }
  /** This many Tan vehicles with this tag got to the end of their road. */
  | { kind: 'escaped'; tag: string; count: number }
  /** Counted from the start, or from the moment the objective `after` was completed. */
  | { kind: 'timeout'; seconds: number; after?: string }
  | { kind: 'zoneLost'; zones: string[]; seconds: number }
);

export type TriggerCondition =
  | { kind: 'time'; at: number }
  | { kind: 'objective'; id: string; delay?: number }
  | { kind: 'zoneEntered'; zone: string; by?: 'player' | 'ally' | RivalId | 'ants'; tag?: string }
  | { kind: 'zoneOwner'; zone: string; owner: ZoneOwner }
  | { kind: 'destroyed'; tag: string }
  | { kind: 'waveDefeated'; wave: string }
  | { kind: 'rescued'; tag: string }
  | { kind: 'objectiveFailed'; id: string }
  | { kind: 'plasticDelivered'; amount: number }
  /** Somebody with this tag has woken up. */
  | { kind: 'awake'; tag: string }
  /** The machine is this far along its path, 0..1. */
  | { kind: 'hazardAt'; hazard: string; progress: number }
  | { kind: 'all'; of: TriggerCondition[] }
  | { kind: 'any'; of: TriggerCondition[] };

export type TriggerAction =
  | { kind: 'message'; speaker: SpeakerId; text: string; tone?: 'info' | 'warning' | 'success' }
  | { kind: 'spawnUnits'; units: UnitSpawn[] }
  | { kind: 'spawnBuildings'; buildings: BuildingSpawn[] }
  | { kind: 'startWave'; wave: string }
  | { kind: 'grant'; plastic?: number; power?: number }
  | { kind: 'reveal'; x: number; y: number; radius: number; seconds: number }
  | { kind: 'ping'; x: number; y: number; tone?: 'info' | 'warning'; moveCamera?: boolean }
  | { kind: 'water'; level: number; seconds: number }
  | { kind: 'convertTag'; tag: string; faction: Faction }
  | { kind: 'zoneVisible'; zone: string; visible: boolean }
  /** Changes light and, optionally, how far everybody sees. */
  | { kind: 'ambient'; lighting: Lighting; seconds: number; vision?: number }
  | { kind: 'startHazard'; hazard: string }
  /** Sleepers with this tag get up, one after the other, and with `hunt` come for whoever is closest. */
  | { kind: 'wake'; tag: string; hunt?: boolean }
  | { kind: 'completeObjective'; id: string };

export interface TriggerDef {
  id: string;
  when: TriggerCondition;
  do: TriggerAction[];
}

/** Short contextual instruction; stays up until `until` holds. */
export interface TipDef {
  id: string;
  text: string;
  /** Rendered as keycaps/mouse glyphs next to the text. */
  keys?: string[];
  when?: TriggerCondition;
  until:
    | { kind: 'uiEvent'; event: UiEvent }
    | { kind: 'seconds'; seconds: number }
    | TriggerCondition;
}

/** Input milestones reported by the presentation layer for tutorials. */
export type UiEvent =
  | 'cameraPanned'
  | 'cameraZoomed'
  | 'unitSelected'
  | 'boxSelected'
  | 'moveOrdered'
  | 'attackOrdered'
  | 'gatherOrdered'
  | 'buildMenuOpened'
  | 'placementStarted'
  | 'groupAssigned'
  | 'groupRecalled'
  | 'minimapClicked'
  | 'rallySet'
  | 'patrolOrdered'
  | 'trainOrdered';

export interface MissionDef {
  /** 1..25 and 31..42 in the campaigns, above 100 for battles, 201 for the Million Battle. */
  id: number;
  /** Set on everything outside the campaigns: against the computer, against a person, or the Million Battle. */
  mode?: 'battle' | 'versus' | 'million';
  title: string;
  /** e.g. "Base building", shown on the mission card. */
  focus: string;
  briefing: {
    /** One or two sentences: where we are and what is wrong. */
    situation: string;
    orders: string[];
    /** Practical advice, 1-3 lines. */
    advice: string[];
  };
  /** Shown on the victory screen. */
  debrief: string;
  map: MapDef;
  rules: MissionRules;
  start: {
    plastic: number;
    power: number;
    camera: Vec2;
    units: UnitSpawn[];
    buildings: BuildingSpawn[];
    nodes: NodeSpawn[];
    mines?: MineSpawn[];
  };
  zones: ZoneDef[];
  /**
   * The armies against the player that take part. With more than one of them
   * everybody fights everybody, and whoever loses its last finished Command
   * Post is out: the rest of its base falls apart and its soldiers leave.
   */
  tan?: RivalDef;
  blue?: RivalDef;
  red?: RivalDef;
  ants: AntColonyDef;
  objectives: ObjectiveDef[];
  fail: FailDef[];
  triggers: TriggerDef[];
  hazards?: HazardDef[];
  tips?: TipDef[];
  /** Target time for the optional "swift" medal, seconds. */
  parTime: number;
}

// ---------------------------------------------------------------------------
// Simulation interface (implemented in src/sim)
// ---------------------------------------------------------------------------

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface SimOptions {
  seed: number;
  difficulty: Difficulty;
}

/** Hooks the mission runtime uses to act on the world. Never used by UI code. */
export interface ScriptApi {
  spawnUnits(spawns: UnitSpawn[]): EntityId[];
  spawnBuildings(spawns: BuildingSpawn[]): EntityId[];
  startWave(id: string): void;
  grant(plastic: number, power: number): void;
  reveal(x: number, y: number, radius: number, seconds: number): void;
  setWater(level: number, seconds: number): void;
  convertTag(tag: string, faction: Faction): void;
  setZoneVisible(id: string, visible: boolean): void;
  setAmbient(lighting: Lighting, seconds: number, vision?: number): void;
  startHazard(id: string): void;
  wakeTag(tag: string, hunt?: boolean): void;
}

export interface Simulation {
  readonly state: SimState;
  readonly terrain: TerrainGrid;
  readonly script: ScriptApi;
  /** Validates and applies immediately. Deterministic for equal call order. */
  issue(command: Command, side?: SideId): CommandResult;
  /** Pure check used by the placement ghost. */
  checkPlacement(building: BuildingType, tx: number, ty: number): PlacementCheck;
  /** Why the player cannot build/train this right now, or null if they can. */
  buildBlocker(building: BuildingType): { message: string } | null;
  trainBlocker(building: EntityId, unit: UnitType): { message: string } | null;
  upgradeBlocker(building: EntityId, upgrade: UpgradeId): { message: string } | null;
  supportBlocker(support: SupportId): { message: string } | null;
  /** Advance exactly one fixed tick. */
  step(): void;
  /** Events since the last call, in order. */
  drainEvents(): SimEvent[];
}

// ---------------------------------------------------------------------------
// Mission runtime interface (implemented in src/campaign)
// ---------------------------------------------------------------------------

export interface ObjectiveView {
  id: string;
  text: string;
  hint: string | null;
  optional: boolean;
  status: 'hidden' | 'active' | 'complete' | 'failed';
  /** e.g. {current: 120, target: 400, unit: 'plastic'}; seconds use unit 'time'. */
  progress: { current: number; target: number; unit: 'count' | 'plastic' | 'power' | 'time' | 'percent' } | null;
  /** Live marker positions for the minimap and ground beacons. */
  markers: Vec2[];
}

export interface TipView {
  id: string;
  text: string;
  keys: string[];
}

export type Outcome = 'playing' | 'victory' | 'defeat';

export interface MissionRuntime {
  readonly objectives: readonly ObjectiveView[];
  readonly tip: TipView | null;
  readonly outcome: Outcome;
  /** Why the mission ended, player-facing. Empty while playing. */
  readonly reason: string;
  /** Called once after every sim step with that step's events. */
  update(events: readonly SimEvent[]): GameEvent[];
  uiEvent(event: UiEvent): void;
  dismissTip(): void;
}

// ---------------------------------------------------------------------------
// Session: what the app, the presentation and the test bots drive
// ---------------------------------------------------------------------------

export interface GameSession {
  readonly mission: MissionDef;
  readonly sim: Simulation;
  readonly runtime: MissionRuntime;
  readonly state: SimState;
  readonly terrain: TerrainGrid;
  readonly difficulty: Difficulty;
  issue(command: Command): CommandResult;
  /** One sim step plus one runtime update. Returns all events of the tick. */
  tick(): GameEvent[];
}
