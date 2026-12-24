import type { Command, CommandResult, PlacementCheck } from '../shared/commands';
import type { SimEvent } from '../shared/events';
import type { MissionDef, ScriptApi, SimOptions, Simulation, UnitSpawn, BuildingSpawn } from '../shared/mission';
import { BUILDING_DEFS, NODE_DEFS, UNIT_DEFS, isAntBuilding, isAntUnit } from '../shared/catalog';
import { rasterizeMap, type TerrainGrid } from '../shared/terrain';
import { FOG_VISIBLE, TICK_SECONDS, type BuildingState, type EntityId, type NodeState, type UnitState, type ZoneState } from '../shared/types';

/** Placeholder so the app runs before the real simulation lands: spawns and straight-line moves only. */
export class StubSimulation implements Simulation {
  readonly terrain: TerrainGrid;
  readonly units = new Map<EntityId, UnitState>();
  readonly buildings = new Map<EntityId, BuildingState>();
  readonly nodes = new Map<EntityId, NodeState>();
  readonly zones = new Map<string, ZoneState>();
  readonly state: any;
  private events: SimEvent[] = [];
  private nextId = 1;

  constructor(mission: MissionDef, _options: SimOptions) {
    this.terrain = rasterizeMap(mission.map);
    this.state = {
      tick: 0, time: 0, units: this.units, buildings: this.buildings, nodes: this.nodes, zones: this.zones,
      economy: { plastic: mission.start.plastic, power: mission.start.power, plasticDelivered: 0, powerDelivered: 0, powerRate: 0, unitCount: 0, unitCap: mission.rules.unitCap },
      stats: { unitsTrained: 0, unitsLost: 0, antsKilled: 0, buildingsBuilt: 0, buildingsLost: 0 },
      waves: [], fog: new Uint8Array(mission.map.width * mission.map.height).fill(FOG_VISIBLE), fogVersion: 1, waterLevel: -Infinity,
    };
    this.script.spawnBuildings(mission.start.buildings);
    this.script.spawnUnits(mission.start.units);
    for (const n of mission.start.nodes) {
      const id = this.nextId++;
      const def = NODE_DEFS[n.node];
      this.nodes.set(id, { kind: 'node', id, type: n.node, resource: def.resource, x: n.x, y: n.y, radius: def.radius, amount: n.amount, maxAmount: n.amount, tag: n.tag ?? null });
    }
    for (const z of mission.zones) this.zones.set(z.id, { id: z.id, label: z.label, x: z.x, y: z.y, radius: z.radius, capturable: !!z.capturable, owner: z.owner ?? 'neutral', control: 0, contested: false, visible: z.visible ?? true });
  }

  readonly script: ScriptApi = {
    spawnUnits: (spawns: UnitSpawn[]) => spawns.flatMap((s) => Array.from({ length: s.count ?? 1 }, (_, i) => {
      const id = this.nextId++;
      const def = UNIT_DEFS[s.unit];
      const x = s.x + (i % 4) * 0.9;
      const y = s.y + Math.floor(i / 4) * 0.9;
      this.units.set(id, { kind: 'unit', id, type: s.unit, faction: s.faction ?? (isAntUnit(s.unit) ? 'ants' : 'player'), x, y, prevX: x, prevY: y, facing: 0, prevFacing: 0, aim: 0, hp: def.hp, maxHp: def.hp, activity: 'idle', orders: [], target: null, carrying: null, inCover: false, concealed: false, lastHitTick: -999, lastAttackTick: -999, tag: s.tag ?? null });
      return id;
    })),
    spawnBuildings: (spawns: BuildingSpawn[]) => spawns.map((s) => {
      const id = this.nextId++;
      const def = BUILDING_DEFS[s.building];
      this.buildings.set(id, { kind: 'building', id, type: s.building, faction: s.faction ?? (isAntBuilding(s.building) ? 'ants' : 'player'), x: s.tx + def.size / 2, y: s.ty + def.size / 2, tx: s.tx, ty: s.ty, size: def.size, hp: def.hp, maxHp: def.hp, complete: true, progress: 1, queue: [], rally: null, target: null, aim: 0, lastHitTick: -999, lastAttackTick: -999, tag: s.tag ?? null });
      return id;
    }),
    startWave: () => {}, grant: () => {}, reveal: () => {}, setWater: () => {}, convertTag: () => {}, setZoneVisible: () => {},
  };

  issue(c: Command): CommandResult {
    if (c.type === 'move' || c.type === 'attackMove') {
      for (const id of c.units) {
        const u = this.units.get(id);
        if (u) u.orders = [{ kind: c.type, x: c.x, y: c.y }];
      }
      return { ok: true };
    }
    return { ok: false, code: 'notAllowed', message: 'Not available in the stub simulation.' };
  }
  checkPlacement(building: keyof typeof BUILDING_DEFS): PlacementCheck {
    return { ok: true, tiles: new Array(BUILDING_DEFS[building].size ** 2).fill(true) };
  }
  buildBlocker() { return null; }
  trainBlocker() { return null; }
  step(): void {
    this.state.tick++;
    this.state.time = this.state.tick * TICK_SECONDS;
    for (const u of this.units.values()) {
      u.prevX = u.x; u.prevY = u.y; u.prevFacing = u.facing;
      const o = u.orders[0];
      u.activity = o ? 'moving' : 'idle';
      if (!o || o.x === undefined || o.y === undefined) continue;
      const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy), s = UNIT_DEFS[u.type].speed * TICK_SECONDS;
      if (d < s) { u.x = o.x; u.y = o.y; u.orders = []; continue; }
      u.facing = u.aim = Math.atan2(dy, dx);
      u.x += (dx / d) * s; u.y += (dy / d) * s;
    }
  }
  drainEvents(): SimEvent[] { const e = this.events; this.events = []; return e; }
}
