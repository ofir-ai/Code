import type { BuildingDef, UnitDef, WeaponDef } from '../shared/catalog';
import type { ShotKind } from '../shared/events';
import type { ConvoyDef } from '../shared/mission';
import type { BuildingState, EntityId, Faction, NodeState, OrderView, UnitState, Vec2 } from '../shared/types';
import type { Profile } from './nav';

/** Internal side of the public state objects. The extra fields never leave src/sim. */

export interface Order extends OrderView {
  /** Shared path field of the whole group (its common goal), or -1. */
  shared: number;
  /** Patrol: the other end of the loop. */
  bx?: number;
  by?: number;
  /** Return: deliver to this depot only. */
  depot?: EntityId;
  started?: boolean;
  /** The player has been told once why this order is waiting. */
  warned?: boolean;
  /** Units ordered together may trade places at the goal. */
  batch?: number;
}

export type AntRole = 'none' | 'guard' | 'garrison' | 'patrol' | 'group' | 'forager' | 'scout';

export interface AntBrain {
  role: AntRole;
  homeX: number;
  homeY: number;
  homeId: EntityId;
  leash: number;
  group: AntGroup | null;
  route: Vec2[];
  leg: number;
  /** Free-running timer whose meaning depends on the role. */
  timer: number;
  /** Tick until which the ant runs away instead of fighting. */
  fleeUntil: number;
  report: Vec2 | null;
  /** Tick of the last useful hit, to break off hopeless chases. */
  chaseStart: number;
  /** Only fight back at arm's length until this tick (after a failed chase). */
  ignoreUntil: number;
  /** Structure currently being chewed through because it blocks the way. */
  breach: EntityId;
  breachUntil: number;
  /** In place and waiting for the rest of the group; foragers: time to go home. */
  waiting: boolean;
}

export interface AntGroup {
  id: number;
  /** Wave or raid id used in events. */
  wave: string;
  label: string;
  major: boolean;
  isRaid: boolean;
  via: Vec2[];
  leg: number;
  target: 'hq' | { tag: string } | { id: EntityId } | Vec2;
  targetId: EntityId;
  alive: number;
  toSpawn: number;
  released: boolean;
  /** Tick when waiting for stragglers ends. */
  waitUntil: number;
  speed: number;
  engagedTick: number;
  /** Shared path goal of the current leg. */
  node: number;
  nodeProfile: Profile;
  legStart: number;
  /** Reached the point it was sent to and may roam. */
  arrived: boolean;
  arrivedTick: number;
  retargetTick: number;
  /** Targets that turned out to be unreachable. */
  givenUp: EntityId[];
}

export interface SimUnit extends UnitState {
  def: UnitDef;
  radius: number;
  profile: Profile;
  dead: boolean;
  orders: Order[];
  source: 'start' | 'trained' | 'script' | 'wave' | 'nest';
  stranded: boolean;
  vulnerable: boolean;

  // movement
  vx: number;
  vy: number;
  moving: boolean;
  goalX: number;
  goalY: number;
  goalField: number;
  goalKind: number;
  goalId: number;
  speedScale: number;
  /** Close enough to have left the group's shared path for a personal one. */
  ownPath: boolean;
  wpX: number;
  wpY: number;
  wpFinal: boolean;
  wpTick: number;
  pathDist: number;
  pathState: 'ok' | 'pending' | 'unreachable' | 'arrived';
  breach: EntityId;
  checkX: number;
  checkY: number;
  checkTick: number;
  stuck: number;
  ghostUntil: number;
  ejectX: number;
  ejectY: number;
  ejecting: boolean;
  /** Angle to turn toward while standing, or NaN. */
  lookAt: number;
  /** Holds its spot against pushes (attacking, building, holding). */
  anchored: boolean;

  // combat
  cooldown: number;
  attacker: EntityId;
  attackerTick: number;
  engaged: boolean;
  anchorX: number;
  anchorY: number;
  /** Group order this unit last completed. */
  batch: number;
  /** Seen by the opposing side right now. */
  spotted: boolean;
  scanTick: number;
  healTarget: EntityId;

  // work
  cargoAcc: number;
  slotNode: EntityId;
  slot: number;
  lastNode: EntityId;
  lastResource: 'plastic' | 'power' | 'food' | null;
  lastNodeX: number;
  lastNodeY: number;
  workTimer: number;
  spotX: number;
  spotY: number;
  spotFor: EntityId;
  depotId: EntityId;

  convoy: { def: ConvoyDef; leg: number; halted: boolean; arrived: boolean; lastEvent: number; clearSince: number; announced: boolean } | null;
  ant: AntBrain | null;
}

export interface SimBuilding extends BuildingState {
  def: BuildingDef;
  dead: boolean;
  tiles: number[];
  builders: number;
  buildersLast: number;
  cooldown: number;
  attacker: EntityId;
  attackerTick: number;
  flooded: boolean;
  powerAcc: number;
  repairAcc: number;
  scanTick: number;
}

export interface NodeSlot {
  x: number;
  y: number;
  usable: boolean;
  holder: EntityId;
}

export interface SimNode extends NodeState {
  tiles: number[];
  slots: NodeSlot[];
  slotsVersion: number;
  flooded: boolean;
}

export type Target = SimUnit | SimBuilding;

export interface Projectile {
  shot: ShotKind;
  weapon: WeaponDef;
  source: EntityId;
  faction: Faction;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  target: EntityId;
  impactTick: number;
}

export const isAntSide = (f: Faction): boolean => f === 'ants';
export const isPlayerSide = (f: Faction): boolean => f === 'player' || f === 'ally';

/** Distance from a point to the outline of a target (0 inside). */
export function edgeDistance(x: number, y: number, t: Target): number {
  if (t.kind === 'unit') return Math.max(0, Math.hypot(t.x - x, t.y - y) - t.radius);
  return rectDistance(x, y, t.tx, t.ty, t.size);
}

export function rectDistance(x: number, y: number, tx: number, ty: number, size: number): number {
  const dx = x < tx ? tx - x : x > tx + size ? x - tx - size : 0;
  const dy = y < ty ? ty - y : y > ty + size ? y - ty - size : 0;
  return Math.hypot(dx, dy);
}
