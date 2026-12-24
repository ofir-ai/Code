import type { FailCode } from './commands';
import type { BuildingType, EntityId, Faction, ResourceKind, UnitType, Vec2 } from './types';

export type ShotKind = 'rifle' | 'mg' | 'lob' | 'cannon' | 'spray' | 'zap' | 'bite' | 'acid';

/** Emitted by the simulation; drained once per tick by the session. */
export type SimEvent =
  | { type: 'unitSpawned'; id: EntityId; unit: UnitType; faction: Faction; source: 'start' | 'trained' | 'script' | 'wave' | 'nest' }
  | { type: 'unitTrained'; id: EntityId; unit: UnitType; building: EntityId; x: number; y: number }
  | { type: 'unitDied'; id: EntityId; unit: UnitType; faction: Faction; x: number; y: number; facing: number; tag: string | null }
  /** A stranded neutral unit joined the player. */
  | { type: 'unitRescued'; id: EntityId; unit: UnitType; tag: string | null; x: number; y: number }
  | { type: 'buildingPlaced'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number }
  | { type: 'buildingCompleted'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number }
  | { type: 'buildingDestroyed'; id: EntityId; building: BuildingType; faction: Faction; x: number; y: number; size: number; tag: string | null }
  | { type: 'buildingRemoved'; id: EntityId; building: BuildingType; x: number; y: number; size: number }
  | { type: 'resourceDelivered'; worker: EntityId; depot: EntityId; resource: ResourceKind; amount: number; x: number; y: number }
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
  | { type: 'zoneCaptured'; zone: string; owner: 'player' | 'ants' | 'neutral' }
  | { type: 'convoyArrived'; id: EntityId; tag: string | null }
  | { type: 'convoyHalted'; id: EntityId; reason: 'noEscort' | 'enemies' }
  | { type: 'convoyResumed'; id: EntityId };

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
