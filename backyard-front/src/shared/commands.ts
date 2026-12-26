import type { BuildingType, EntityId, SupportId, UnitType, UpgradeId } from './types';

/**
 * Shared contracts - the only way a player (human or scripted bot) changes the
 * simulation. `queue: true` (Shift) appends instead of replacing orders.
 */
export type Command =
  | { type: 'move'; units: EntityId[]; x: number; y: number; queue?: boolean }
  | { type: 'attackMove'; units: EntityId[]; x: number; y: number; queue?: boolean }
  | { type: 'attack'; units: EntityId[]; target: EntityId; queue?: boolean }
  /** Loop between the current position and the given point, engaging on sight. */
  | { type: 'patrol'; units: EntityId[]; x: number; y: number; queue?: boolean }
  /** Follow a friendly unit and protect it (medics heal it). */
  | { type: 'follow'; units: EntityId[]; target: EntityId; queue?: boolean }
  | { type: 'gather'; units: EntityId[]; node: EntityId; queue?: boolean }
  /** Carry current cargo to the nearest depot, or to `depot` when given. */
  | { type: 'returnCargo'; units: EntityId[]; depot?: EntityId; queue?: boolean }
  /** Continue construction of, or repair, a building; workers also repair vehicles. */
  | { type: 'repair'; units: EntityId[]; target: EntityId; queue?: boolean }
  /** (tx, ty) is the top-left tile of the footprint. Cost is paid on placement. */
  | { type: 'build'; units: EntityId[]; building: BuildingType; tx: number; ty: number; queue?: boolean }
  | { type: 'stop'; units: EntityId[] }
  /** Stand ground: fire at enemies in range but never chase. */
  | { type: 'hold'; units: EntityId[] }
  | { type: 'train'; building: EntityId; unit: UnitType }
  /** Cancels the queue entry at `index` with a full refund. */
  | { type: 'cancelTrain'; building: EntityId; index: number }
  /** Rally may target a node (workers auto-gather) or ground. */
  | { type: 'setRally'; building: EntityId; x: number; y: number; target?: EntityId }
  /** Dozers shovel away a Dirt Mound or fill in a Tunnel Exit. */
  | { type: 'clear'; units: EntityId[]; target: EntityId; queue?: boolean }
  /** Sticker-Layers drive to the spot and put down one pad. */
  | { type: 'placePad'; units: EntityId[]; x: number; y: number; queue?: boolean }
  /** Whoever carries mines walks to the spot and lays one. */
  | { type: 'placeMine'; units: EntityId[]; x: number; y: number; queue?: boolean }
  /** Sweepers walk to the spot, look for mines and take apart every enemy one around it. */
  | { type: 'sweep'; units: EntityId[]; x: number; y: number; queue?: boolean }
  /** Pop-Up Bots release their foam right where they stand. */
  | { type: 'burst'; units: EntityId[] }
  /** Improve a building in place. Cost is paid at once. */
  | { type: 'upgrade'; building: EntityId; upgrade: UpgradeId }
  /** Stops the improvement under way with a full refund. */
  | { type: 'cancelUpgrade'; building: EntityId }
  /** Support call from a Command Post with a Signal Mast. */
  | { type: 'support'; support: SupportId; x: number; y: number }
  /** Unfinished: cancel with full refund. Finished: dismantle for half. */
  | { type: 'demolish'; building: EntityId };

export type FailCode =
  | 'noUnits'
  | 'notAllowed'
  | 'unreachable'
  | 'invalidTarget'
  | 'cannotAttack'
  | 'needWorker'
  | 'noCargo'
  | 'noDepot'
  | 'noPlastic'
  | 'noPower'
  | 'missingRequirement'
  | 'unitCap'
  | 'queueFull'
  | 'blockedByTerrain'
  | 'blockedByUnit'
  | 'blockedByBuilding'
  | 'outOfBounds'
  | 'notExplored'
  | 'flooded'
  | 'tooCloseToNode'
  | 'noCharges'
  | 'notReady'
  | 'incomplete';

/** `message` is a short player-facing English sentence, ready for the HUD. */
export type CommandResult =
  | { ok: true; entity?: EntityId }
  | { ok: false; code: FailCode; message: string };

/** Result of a dry-run placement, used for the ghost preview. */
export interface PlacementCheck {
  ok: boolean;
  code?: FailCode;
  message?: string;
  /** size*size entries, row-major: true where that tile is usable. */
  tiles: boolean[];
}
