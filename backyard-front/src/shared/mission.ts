import type {
  AntUnitType,
  BuildingType,
  EntityId,
  Faction,
  NodeType,
  PlayerBuildingType,
  PlayerUnitType,
  SimState,
  UnitType,
  Vec2,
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
  /** Ants only: stay near the spawn point and defend it. */
  guard?: { radius: number };
  /** Ants only: loop through these points until something is spotted. */
  patrol?: Vec2[];
}

export interface ConvoyDef {
  path: Vec2[];
  /** Only advance while a player combat unit is within this many tiles. */
  escortRadius?: number;
  /** Halt while ants are within this many tiles. */
  haltRadius?: number;
}

export interface BuildingSpawn {
  building: BuildingType;
  /** Top-left tile. */
  tx: number;
  ty: number;
  faction?: Faction;
  tag?: string;
  hpFraction?: number;
}

export interface NodeSpawn {
  node: NodeType;
  x: number;
  y: number;
  amount: number;
  tag?: string;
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
  owner?: 'player' | 'ants' | 'neutral';
  /** Drawn on the ground and minimap. Default true. */
  visible?: boolean;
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
  /** 'hq' = nearest player HQ, otherwise a point or the tag of an entity. */
  target: 'hq' | { tag: string } | Vec2;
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
}

export type SpeakerId = 'command' | 'engineer' | 'scout' | 'field';

export interface MissionRules {
  buildings: PlayerBuildingType[];
  units: PlayerUnitType[];
  unitCap: number;
  /** Multiplies every player vision radius. Night missions use ~0.55. */
  visionScale?: number;
  /** Lighting preset for the renderer. */
  lighting: 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night' | 'overcast';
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
  /** Script-driven: completed by an `completeObjective` action. */
  | { kind: 'script' }
);

export type FailDef = { reason: string } & (
  /** All player HQs destroyed (after one existed). */
  | { kind: 'noHq'; /** Ignore until this time. */ after?: number }
  | { kind: 'tagLost'; tag: string; minAlive: number }
  | { kind: 'noUnits' }
  | { kind: 'buildingLost'; tag: string }
  | { kind: 'timeout'; seconds: number }
  | { kind: 'zoneLost'; zones: string[]; seconds: number }
);

export type TriggerCondition =
  | { kind: 'time'; at: number }
  | { kind: 'objective'; id: string; delay?: number }
  | { kind: 'zoneEntered'; zone: string; by?: 'player' | 'ally' | 'ants'; tag?: string }
  | { kind: 'zoneOwner'; zone: string; owner: 'player' | 'ants' | 'neutral' }
  | { kind: 'destroyed'; tag: string }
  | { kind: 'waveDefeated'; wave: string }
  | { kind: 'rescued'; tag: string }
  | { kind: 'plasticDelivered'; amount: number }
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
  /** 1..15 */
  id: number;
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
  };
  zones: ZoneDef[];
  ants: AntColonyDef;
  objectives: ObjectiveDef[];
  fail: FailDef[];
  triggers: TriggerDef[];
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
}

export interface Simulation {
  readonly state: SimState;
  readonly terrain: TerrainGrid;
  readonly script: ScriptApi;
  /** Validates and applies immediately. Deterministic for equal call order. */
  issue(command: Command): CommandResult;
  /** Pure check used by the placement ghost. */
  checkPlacement(building: BuildingType, tx: number, ty: number): PlacementCheck;
  /** Why the player cannot build/train this right now, or null if they can. */
  buildBlocker(building: BuildingType): { message: string } | null;
  trainBlocker(building: EntityId, unit: UnitType): { message: string } | null;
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
  progress: { current: number; target: number; unit: 'count' | 'plastic' | 'power' | 'time' } | null;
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
