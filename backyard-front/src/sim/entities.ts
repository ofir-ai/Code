import { hypot } from '../shared/dmath';
import type { BuildingDef, UnitDef, WeaponDef } from '../shared/catalog';
import type { ShotKind } from '../shared/events';
import type { ConvoyDef } from '../shared/mission';
import { RIVALS, isRival, type BuildingState, type EntityId, type Faction, type MineState, type NodeState, type OrderView, type PadState, type SideId, type UnitState, type Vec2 } from '../shared/types';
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

export type AntRole = 'none' | 'guard' | 'garrison' | 'patrol' | 'group' | 'forager' | 'scout' | 'tunneler' | 'queen';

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
  /** Nest Guards keep the shield toward one enemy at a time, until this tick. */
  faceId: EntityId;
  faceUntil: number;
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
  target: 'hq' | 'gatherers' | 'squad' | { tag: string } | { hazard: string } | { id: EntityId } | Vec2;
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
  /** Flies: ignores walls, terrain and everything that walks. */
  air: boolean;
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
  /** Armies that have it in sight right now, one bit each; see eyesOf. */
  spotted: number;
  scanTick: number;
  healTarget: EntityId;
  /** Tick until which sticky feet slow it down. */
  slowUntil: number;
  /** Tick the anti-air windup began, or -1. */
  windupStart: number;
  deflectTick: number;
  /** Already falling back; cleared once it is in shape again. */
  fallingBack: boolean;
  /** Seconds until the next sticker pad is ready. */
  refill: number;
  /** Sleeping ant: tick it will wake up, or -1, and who is to blame. */
  wakeTick: number;
  wakeBy: EntityId;
  /** Hollow Ant: how often it can still get up, and the tick it does so next. */
  risesLeft: number;
  riseTick: number;
  /** Ant Queen: still strengthening the others, until this zone is taken. */
  aura: { zone: string | null } | null;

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

  /** Allies on loan: when to go home, and where that is. */
  leaveTick: number;
  homeX: number;
  homeY: number;
  /** Points an allied unit, or one of another army, walks between. */
  beat: Vec2[];
  /** Soldiers of another army with a post or orders of their own; the commander leaves them alone. */
  posted: boolean;
  /** Close to a leader of its own army: hits harder. */
  rallied: boolean;

  convoy: { def: ConvoyDef; leg: number; halted: boolean; arrived: boolean; lastEvent: number; clearSince: number; announced: boolean } | null;
  ant: AntBrain | null;
}

export interface SimBuilding extends BuildingState {
  def: BuildingDef;
  /** Current gun, refits included. */
  weapon: WeaponDef | null;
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
  /** Parking bays around the pile for wide gatherers. */
  bays: NodeSlot[];
  baysVersion: number;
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

export interface SimPad extends PadState {
  slow: number;
  /** Ants that already stepped on it. */
  caught: Set<EntityId>;
  until: number;
}

export interface SimMine extends MineState {
  armTick: number;
  /** Armies that have found it, one bit each. */
  found: number;
}

export const weaponOf = (a: Target): WeaponDef | null => (a.kind === 'unit' ? a.def.weapon : a.weapon);
/** Carries a gun and is meant to use it (Haulers only bite when cornered). */
export const isArmed = (u: SimUnit): boolean => !!u.def.weapon && !u.def.civilian;
export const flies = (t: Target): boolean => t.kind === 'unit' && t.air;

/** On its feet and minding its surroundings. */
export const isUp = (u: SimUnit): boolean => !u.asleep && u.fallen <= 0;

export const isAntSide = (f: Faction): boolean => f === 'ants';
export const isPlayerSide = (f: Faction): boolean => f === 'player' || f === 'ally';
/** Which army something belongs to; null for ants and neutrals. */
export const sideOf = (f: Faction): SideId | null => (f === 'ants' || f === 'neutral' ? null : f === 'ally' ? 'player' : f);
/** Toys that fight: ours, our friends', or another army's. */
export const isToySide = (f: Faction): boolean => sideOf(f) !== null;
/** Under direct command of one of the armies. */
export const isArmy = (f: Faction): f is SideId => f === 'player' || isRival(f);
/** The bit that stands for an army in `spotted` and `found`. Whoever has no army looks through the player's eyes. */
const EYES = Object.fromEntries(RIVALS.map((r, i) => [r, 2 << i])) as Partial<Record<Faction, number>>;
export const eyesOf = (f: Faction): number => EYES[f] ?? 1;
export const sameSide = (a: { faction: Faction }, b: { faction: Faction }): boolean => {
  const s = sideOf(a.faction);
  return s !== null && s === sideOf(b.faction);
};
/** Who gets out of whose way: the ants, each of the other armies, and everybody else. */
export const camp = (f: Faction): Faction => (f === 'ally' || f === 'neutral' ? 'player' : f);

/** Distance from a point to the outline of a target (0 inside). */
export function edgeDistance(x: number, y: number, t: Target): number {
  if (t.kind === 'unit') return Math.max(0, hypot(t.x - x, t.y - y) - t.radius);
  return rectDistance(x, y, t.tx, t.ty, t.size);
}

export function rectDistance(x: number, y: number, tx: number, ty: number, size: number): number {
  const dx = x < tx ? tx - x : x > tx + size ? x - tx - size : 0;
  const dy = y < ty ? ty - y : y > ty + size ? y - ty - size : 0;
  return hypot(dx, dy);
}
