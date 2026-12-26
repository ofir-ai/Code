import type { GameEvent } from '../shared/events';
import type { GameSession, MissionDef } from '../shared/mission';
import { rasterizeMap } from '../shared/terrain';
import { FOG_VISIBLE, type BuildingState, type Faction, type SimState, type UnitActivity, type UnitState, type UnitType, type UpgradeId } from '../shared/types';
import { BUILDING_DEFS, UNIT_DEFS } from '../shared/catalog';

let nextId = 1;

export interface StillUnit {
  type: UnitType;
  x: number;
  y: number;
  facing?: number;
  faction?: Faction;
  activity?: UnitActivity;
  skyward?: boolean;
}

export function stillUnit(u: StillUnit): UnitState {
  const def = UNIT_DEFS[u.type];
  const facing = u.facing ?? 0;
  return {
    kind: 'unit', id: nextId++, type: u.type, faction: u.faction ?? (u.type.startsWith('ant') ? 'ants' : 'player'), x: u.x, y: u.y, prevX: u.x, prevY: u.y,
    facing, prevFacing: facing, aim: facing, hp: def.hp, maxHp: def.hp, activity: u.activity ?? 'idle', orders: [], target: null, carrying: null, inCover: false,
    concealed: false, lastHitTick: -999, lastAttackTick: -999, tag: null,
    charges: def.pads ? { left: def.pads.max, max: def.pads.max } : null, skyward: u.skyward ?? false, windup: 0, empowered: false, slowed: false, asleep: false, fallen: 0,
  };
}

export function stillBuilding(type: BuildingState['type'], tx: number, ty: number, faction: Faction = 'player', upgrades: UpgradeId[] = []): BuildingState {
  const def = BUILDING_DEFS[type];
  return {
    kind: 'building', id: nextId++, type, faction, x: tx + def.size / 2, y: ty + def.size / 2, tx, ty, size: def.size, hp: def.hp, maxHp: def.hp, complete: true, progress: 1,
    queue: [], rally: null, upgrades, upgrading: null, shut: false, target: null, aim: 0, lastHitTick: -999, lastAttackTick: -999, tag: null,
  };
}

/** A session-shaped object without any rules, for dioramas and visual checks. */
export function stillSession(mission: Pick<MissionDef, 'map'> & Partial<Pick<MissionDef, 'rules'>>, units: UnitState[], buildings: BuildingState[] = []): GameSession {
  const terrain = rasterizeMap(mission.map);
  const state: SimState = {
    tick: 0, time: 0,
    units: new Map(units.map((u) => [u.id, u])),
    buildings: new Map(buildings.map((b) => [b.id, b])),
    nodes: new Map(), zones: new Map(), mines: new Map(), rival: null,
    economy: { plastic: 0, power: 0, plasticDelivered: 0, powerDelivered: 0, powerRate: 0, unitCount: 0, unitCap: 0 },
    stats: { unitsTrained: 0, unitsLost: 0, antsKilled: 0, buildingsBuilt: 0, buildingsLost: 0 },
    waves: [], pads: new Map(), digs: [], support: { airmail: 0, flare: 0 }, fog: new Uint8Array(terrain.width * terrain.height).fill(FOG_VISIBLE), fogVersion: 1, waterLevel: -Infinity,
    hazards: [], ambient: { lighting: mission.rules?.lighting ?? 'noon', seconds: 0, vision: 1 }, mown: new Uint8Array(terrain.width * terrain.height), mownVersion: 0,
  };
  return { mission, terrain, state, tick: (): GameEvent[] => [] } as unknown as GameSession;
}
