import type { FailCode } from './commands';
import type { BuildingType, EntityId, Faction, ResourceKind, RivalId, SideId, SupportId, UnitType, UpgradeId, Vec2, ZoneOwner } from './types';

export type ShotKind = 'rifle' | 'mg' | 'lob' | 'cannon' | 'spray' | 'zap' | 'bite' | 'acid' | 'foam' | 'flak' | 'spitUp' | 'snipe' | 'rocket' | 'mine';

/** Emitted by the simulation; drained once per tick by the session. */
export type SimEvent =
  | { type: 'unitSpawned'; id: EntityId; unit: UnitType; faction: Faction; source: 'start' | 'trained' | 'script' | 'wave' | 'nest' }
  | { type: 'unitTrained'; id: EntityId; unit: UnitType; faction: Faction; building: EntityId; x: number; y: number }
  | { type: 'unitDied'; id: EntityId; unit: UnitType; faction: Faction; x: number; y: number; facing: number; tag: string | null }
  /** A stranded neutral unit joined the player. */
  | { type: 'unitRescued'; id: EntityId; unit: UnitType; tag: string | null; x: number; y: number }
  | { type: 'buildingPlaced'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number }
  | { type: 'buildingCompleted'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number }
  | { type: 'buildingDestroyed'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number; size: number; tag: string | null }
  | { type: 'buildingRemoved'; id: EntityId; building: BuildingType; x: number; y: number; size: number }
  | { type: 'resourceDelivered'; worker: EntityId; faction: Faction; depot: EntityId; resource: ResourceKind; amount: number; x: number; y: number }
  | { type: 'nodeDepleted'; id: EntityId; x: number; y: number }
  /** travel = seconds until impact; 0 means hitscan or melee. */
  | { type: 'shot'; shot: ShotKind; source: EntityId; faction: Faction; from: Vec2; to: Vec2; target: EntityId | null; travel: number; splash: number }
  | { type: 'impact'; shot: ShotKind; x: number; y: number; splash: number }
  | { type: 'orderFailed'; units: EntityId[]; code: FailCode; message: string; x: number; y: number }
  /** Rate-limited by the sim (at most one per area every few seconds). */
  | { type: 'underAttack'; id: EntityId; what: 'unit' | 'building' | 'worker' | 'ally'; x: number; y: number }
  /** Telegraph: sent `eta` seconds before a wave leaves its spawn point. */
  | { type: 'waveWarning'; wave: string; label: string; eta: number; major: boolean; x: number; y: number }
  | { type: 'waveLaunched'; wave: string; label: string; major: boolean; x: number; y: number; count: number }
  /** Every ant of the wave is dead. */
  | { type: 'waveDefeated'; wave: string }
  | { type: 'antScoutReport'; x: number; y: number }
  | { type: 'zoneCaptured'; zone: string; owner: ZoneOwner }
  | { type: 'zoneSupply'; zone: string; faction: SideId; plastic: number; x: number; y: number }
  | { type: 'convoyArrived'; id: EntityId; tag: string | null }
  | { type: 'convoyHalted'; id: EntityId; reason: 'noEscort' | 'enemies' | 'mines' }
  | { type: 'convoyResumed'; id: EntityId }
  | { type: 'upgradeStarted'; id: EntityId; faction: Faction; upgrade: UpgradeId; x: number; y: number }
  | { type: 'upgradeCompleted'; id: EntityId; faction: Faction; upgrade: UpgradeId; x: number; y: number }
  /** Frontal armour shrugged off a shot. Rate-limited per unit. */
  | { type: 'deflected'; id: EntityId; x: number; y: number; facing: number }
  | { type: 'padPlaced'; id: EntityId; x: number; y: number }
  /** A pad ran out of glue or dried up. */
  | { type: 'padSpent'; id: EntityId; x: number; y: number }
  | { type: 'minePlaced'; id: EntityId; faction: SideId; x: number; y: number }
  /** A Sweeper of the army `by` has it on the map now. */
  | { type: 'mineFound'; id: EntityId; faction: SideId; by: SideId; x: number; y: number }
  /** Somebody of `by` stepped on it. */
  | { type: 'mineBlown'; id: EntityId; faction: SideId; by: Faction; x: number; y: number }
  | { type: 'mineCleared'; id: EntityId; faction: SideId; x: number; y: number }
  /** The soil starts to move; the exit opens after `eta` seconds. */
  | { type: 'soilDisturbed'; id: EntityId; x: number; y: number; eta: number }
  | { type: 'tunnelOpened'; id: EntityId; x: number; y: number }
  /** The way through was closed (by the player) or fell in by itself. */
  | { type: 'tunnelClosed'; x: number; y: number; byPlayer: boolean }
  /** Badly damaged aircraft breaking off by itself. */
  | { type: 'unitRetreating'; id: EntityId; unit: UnitType; faction: Faction; x: number; y: number }
  /** Left the map alive: helpers going home, the Queen going below. */
  | { type: 'unitLeft'; id: EntityId; unit: UnitType; faction: Faction; tag: string | null; x: number; y: number }
  /** The entrance is secured; her influence over the defenders ends. */
  | { type: 'auraEnded'; id: EntityId; x: number; y: number }
  | { type: 'antWoke'; id: EntityId; unit: UnitType; tag: string | null; x: number; y: number }
  /** A Hollow Ant went down in the dark, and it will be back. */
  | { type: 'antFell'; id: EntityId; x: number; y: number }
  | { type: 'antRose'; id: EntityId; x: number; y: number }
  /** A shot at a closed Spore Cap did nothing. Rate-limited. */
  | { type: 'capShut'; id: EntityId; x: number; y: number }
  | { type: 'ambientChanged'; seconds: number }
  | { type: 'hazardWarning'; hazard: string; label: string; eta: number; x: number; y: number }
  | { type: 'hazardStarted'; hazard: string; label: string; x: number; y: number }
  | { type: 'hazardHalted'; hazard: string; reason: 'noEscort' | 'jammed'; x: number; y: number }
  | { type: 'hazardResumed'; hazard: string }
  | { type: 'hazardDone'; hazard: string; x: number; y: number }
  /** Flattened by a machine; a unitDied or buildingDestroyed event goes with it. */
  | { type: 'crushed'; unit: UnitType | null; faction: Faction; x: number; y: number }
  | { type: 'supportCalled'; support: SupportId; faction: SideId; x: number; y: number; eta: number }
  | { type: 'supportArrived'; support: SupportId; faction: SideId; x: number; y: number }
  /** Its last Command Post fell, and `by` fired the last shot. The rest of its base goes to pieces now. */
  | { type: 'armyOut'; army: RivalId; by: SideId | null; x: number; y: number };

/** Emitted by the mission runtime (campaign layer). */
export type MissionEvent =
  | { type: 'objectiveAdded'; id: string }
  | { type: 'objectiveProgress'; id: string }
  | { type: 'objectiveCompleted'; id: string }
  | { type: 'objectiveFailed'; id: string }
  /** Radio chatter shown as a transient message with a speaker. */
  | { type: 'message'; speaker: string; text: string; tone: 'info' | 'warning' | 'success' }
  /** Draw attention to a spot: minimap ping, optional camera move. */
  | { type: 'ping'; x: number; y: number; tone: 'info' | 'warning'; moveCamera: boolean }
  | { type: 'outcome'; outcome: 'victory' | 'defeat'; reason: string };

export type GameEvent = SimEvent | MissionEvent;
