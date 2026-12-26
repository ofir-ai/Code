import { BUILDING_DEFS, UNIT_DEFS, isAntBuilding, isAntUnit } from '../../src/shared/catalog';
import type { SimEvent } from '../../src/shared/events';
import type { BuildingSpawn, MissionDef, Simulation, UnitSpawn } from '../../src/shared/mission';
import { rasterizeMap } from '../../src/shared/terrain';
import {
  FOG_HIDDEN,
  FOG_VISIBLE,
  TICK_SECONDS,
  type BuildingState,
  type DigState,
  type EntityId,
  type Faction,
  type HazardState,
  type NodeState,
  type PadState,
  type UnitState,
  type UpcomingWave,
  type UpgradeId,
  type ZoneState,
} from '../../src/shared/types';

/** Smallest valid mission; tests override what they exercise. */
export function testMission(patch: Partial<MissionDef> = {}): MissionDef {
  return {
    id: 1,
    title: 'Test',
    focus: 'Test',
    briefing: { situation: 'Test.', orders: ['Test'], advice: ['Test'] },
    debrief: 'Done.',
    map: { width: 40, height: 40, seed: 1, base: 'lawn', backdrop: 'fence', patches: [], hills: [], hoses: [], props: [] },
    rules: { buildings: [], units: [], unitCap: 20, lighting: 'noon' },
    start: { plastic: 0, power: 0, camera: { x: 20, y: 20 }, units: [], buildings: [], nodes: [] },
    zones: [],
    ants: { waves: [] },
    objectives: [],
    fail: [],
    triggers: [],
    parTime: 100,
    ...patch,
  };
}

/** A hand-cranked world: tests move entities and emit events themselves. */
export class FakeSim {
  readonly units = new Map<EntityId, UnitState>();
  readonly buildings = new Map<EntityId, BuildingState>();
  readonly nodes = new Map<EntityId, NodeState>();
  readonly zones = new Map<string, ZoneState>();
  readonly fog: Uint8Array;
  readonly calls: [string, ...unknown[]][] = [];
  readonly waves: UpcomingWave[] = [];
  events: SimEvent[] = [];
  readonly state;
  readonly sim: Simulation;
  private nextId = 1;

  constructor(readonly mission: MissionDef) {
    this.fog = new Uint8Array(mission.map.width * mission.map.height).fill(FOG_VISIBLE);
    this.state = {
      tick: 0,
      time: 0,
      units: this.units,
      buildings: this.buildings,
      nodes: this.nodes,
      zones: this.zones,
      economy: { plastic: 0, power: 0, plasticDelivered: 0, powerDelivered: 0, powerRate: 0, unitCount: 0, unitCap: 20 },
      stats: { unitsTrained: 0, unitsLost: 0, antsKilled: 0, buildingsBuilt: 0, buildingsLost: 0 },
      waves: this.waves,
      fog: this.fog,
      fogVersion: 0,
      waterLevel: -Infinity,
      pads: new Map<EntityId, PadState>(),
      mines: new Map(),
      digs: [] as DigState[],
      support: { airmail: 0, flare: 0 },
      hazards: [] as HazardState[],
      ambient: { lighting: mission.rules.lighting, seconds: 0, vision: 1 },
      mown: new Uint8Array(0),
      mownVersion: 0,
      rival: null,
    };
    for (const z of mission.zones) {
      this.zones.set(z.id, { ...z, capturable: !!z.capturable, owner: z.owner ?? 'neutral', control: 0, contested: false, visible: z.visible ?? true });
    }
    mission.start.buildings.forEach((b) => this.building(b));
    mission.start.units.forEach((u) => this.unit(u));
    this.events = [];
    const log = (name: string) => (...args: unknown[]) => void this.calls.push([name, ...args]);
    this.sim = {
      state: this.state,
      terrain: rasterizeMap(mission.map),
      script: {
        spawnUnits: (list) => (this.calls.push(['spawnUnits', list]), list.flatMap((u) => this.unit(u).map((x) => x.id))),
        spawnBuildings: (list) => (this.calls.push(['spawnBuildings', list]), list.map((b) => this.building(b).id)),
        startWave: log('startWave'),
        grant: log('grant'),
        reveal: log('reveal'),
        setWater: log('setWater'),
        convertTag: (tag, faction) => {
          this.calls.push(['convertTag', tag, faction]);
          for (const u of this.units.values()) if (u.tag === tag) u.faction = faction;
        },
        setZoneVisible: log('setZoneVisible'),
        setAmbient: log('setAmbient'),
        startHazard: log('startHazard'),
        wakeTag: log('wakeTag'),
      },
      issue: () => ({ ok: true }),
      checkPlacement: () => ({ ok: true, tiles: [] }),
      buildBlocker: () => null,
      trainBlocker: () => null,
      upgradeBlocker: () => null,
      supportBlocker: () => null,
      step: () => {},
      drainEvents: () => [],
    };
  }

  unit(s: UnitSpawn): UnitState[] {
    return Array.from({ length: s.count ?? 1 }, () => {
      const id = this.nextId++;
      const def = UNIT_DEFS[s.unit];
      const u: UnitState = {
        kind: 'unit', id, type: s.unit, faction: s.faction ?? (s.stranded ? 'neutral' : isAntUnit(s.unit) ? 'ants' : 'player'),
        x: s.x, y: s.y, prevX: s.x, prevY: s.y, facing: 0, prevFacing: 0, aim: 0, hp: def.hp, maxHp: def.hp,
        activity: s.stranded ? 'stranded' : 'idle', orders: [], target: null, carrying: null, inCover: false, concealed: false,
        lastHitTick: -999, lastAttackTick: -999, tag: s.tag ?? null,
        charges: null, skyward: false, windup: 0, empowered: false, slowed: false, asleep: false, fallen: 0,
      };
      this.units.set(id, u);
      this.events.push({ type: 'unitSpawned', id, unit: s.unit, faction: u.faction, source: 'script' });
      return u;
    });
  }

  building(s: BuildingSpawn): BuildingState {
    const id = this.nextId++;
    const def = BUILDING_DEFS[s.building];
    const faction: Faction = s.faction ?? (isAntBuilding(s.building) ? 'ants' : 'player');
    const b: BuildingState = {
      kind: 'building', id, type: s.building, faction, x: s.tx + def.size / 2, y: s.ty + def.size / 2, tx: s.tx, ty: s.ty, size: def.size,
      hp: def.hp, maxHp: def.hp, complete: true, progress: 1, queue: [], rally: null, target: null, aim: 0,
      lastHitTick: -999, lastAttackTick: -999, tag: s.tag ?? null, upgrades: [...(s.upgrades ?? [])], upgrading: null, shut: false,
    };
    this.buildings.set(id, b);
    return b;
  }

  /** A building the player just finished. */
  playerBuilds(s: BuildingSpawn): BuildingState {
    const b = this.building(s);
    this.events.push({ type: 'buildingPlaced', id: b.id, building: b.type, faction: 'player', x: b.x, y: b.y });
    this.events.push({ type: 'buildingCompleted', id: b.id, building: b.type, faction: 'player', x: b.x, y: b.y });
    return b;
  }

  /** An improvement the player paid for has just been fitted. */
  fits(b: BuildingState, upgrade: UpgradeId): void {
    b.upgrades.push(upgrade);
    this.events.push({ type: 'upgradeCompleted', id: b.id, faction: 'player', upgrade, x: b.x, y: b.y });
  }

  trains(type: UnitState['type']): void {
    const [u] = this.unit({ unit: type, x: 5, y: 5 });
    this.events.push({ type: 'unitTrained', id: u.id, unit: type, faction: 'player', building: 0, x: 5, y: 5 });
  }

  kill(u: UnitState): void {
    this.units.delete(u.id);
    this.events.push({ type: 'unitDied', id: u.id, unit: u.type, faction: u.faction, x: u.x, y: u.y, facing: 0, tag: u.tag });
  }

  raze(b: BuildingState): void {
    this.buildings.delete(b.id);
    this.events.push({ type: 'buildingDestroyed', id: b.id, building: b.type, faction: b.faction, x: b.x, y: b.y, size: b.size, tag: b.tag });
  }

  deliver(depot: BuildingState, amount: number, resource: 'plastic' | 'power' = 'plastic'): void {
    if (resource === 'plastic') this.state.economy.plasticDelivered += amount;
    else this.state.economy.powerDelivered += amount;
    this.events.push({ type: 'resourceDelivered', worker: 0, faction: 'player', depot: depot.id, resource, amount, x: depot.x, y: depot.y });
  }

  rescue(u: UnitState): void {
    u.faction = 'player';
    u.activity = 'idle';
    this.events.push({ type: 'unitRescued', id: u.id, unit: u.type, tag: u.tag, x: u.x, y: u.y });
  }

  hide(x: number, y: number): void {
    this.fog[Math.floor(y) * this.mission.map.width + Math.floor(x)] = FOG_HIDDEN;
  }

  tick(): SimEvent[] {
    this.state.tick++;
    this.state.time = this.state.tick * TICK_SECONDS;
    const e = this.events;
    this.events = [];
    return e;
  }
}
