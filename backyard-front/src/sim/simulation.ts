import type { Command, CommandResult, PlacementCheck } from '../shared/commands';
import type { SimEvent } from '../shared/events';
import type { BuildingSpawn, MissionDef, ScriptApi, SimOptions, Simulation, UnitSpawn } from '../shared/mission';
import type { TerrainGrid } from '../shared/terrain';
import { TICK_SECONDS, type BuildingType, type EntityId, type Faction, type SimState, type UnitType } from '../shared/types';
import { updateAnt } from './ants';
import { updateEmplacement, updateProjectiles } from './combat';
import { buildProblem, checkPlacement, issueCommand, trainProblem } from './commands';
import { updateBuilding, updateCounters } from './economy';
import { Fog } from './fog';
import { moveUnits } from './movement';
import { updateToyUnit } from './units';
import { seconds, World } from './world';

const FOG_TICKS = 4;

export class GameSimulation implements Simulation {
  readonly world: World;
  readonly state: SimState;
  readonly terrain: TerrainGrid;
  readonly script: ScriptApi;
  private readonly fog: Fog;

  constructor(mission: MissionDef, options: SimOptions) {
    const w = new World(mission, options);
    this.world = w;
    this.state = w.state;
    this.terrain = w.terrain;
    this.fog = new Fog(w);
    for (const n of mission.start.nodes) w.createNode(n);
    w.spawnBuildings(mission.start.buildings);
    for (const z of mission.zones) w.createZone(z);
    w.spawnUnits(mission.start.units, 'start');
    w.rebuildCells();
    this.fog.update();
    updateCounters(w);
    this.script = {
      spawnUnits: (s: UnitSpawn[]) => w.spawnUnits(s, 'script').map((u) => u.id),
      spawnBuildings: (s: BuildingSpawn[]) => w.spawnBuildings(s).map((b) => b.id),
      startWave: () => {},
      grant: (plastic: number, power: number) => {
        w.state.economy.plastic += plastic;
        w.state.economy.power += power;
      },
      reveal: (x: number, y: number, radius: number, secs: number) => {
        w.reveals.push({ x, y, radius, until: w.tick + seconds(secs) });
      },
      setWater: () => {},
      convertTag: (tag: string, faction: Faction) => {
        for (const u of w.unitList) if (u.tag === tag) u.faction = faction;
        for (const b of w.buildingList) if (b.tag === tag) b.faction = faction;
      },
      setZoneVisible: (id: string, visible: boolean) => {
        const z = w.zones.get(id);
        if (z) z.visible = visible;
      },
    };
  }

  issue(command: Command): CommandResult {
    const r = issueCommand(this.world, command);
    updateCounters(this.world);
    return r;
  }
  checkPlacement(building: BuildingType, tx: number, ty: number): PlacementCheck {
    return checkPlacement(this.world, building, tx, ty);
  }
  buildBlocker(building: BuildingType): { message: string } | null {
    const p = buildProblem(this.world, building);
    return p ? { message: p.message } : null;
  }
  trainBlocker(building: EntityId, unit: UnitType): { message: string } | null {
    const p = trainProblem(this.world, building, unit);
    return p ? { message: p.message } : null;
  }

  step(): void {
    const w = this.world;
    w.state.tick++;
    w.state.time = w.state.tick * TICK_SECONDS;
    w.nav.beginTick(w.tick);
    for (const u of w.unitList) {
      u.prevX = u.x;
      u.prevY = u.y;
      u.prevFacing = u.facing;
    }
    w.rebuildCells();
    for (const b of w.buildingList) {
      if (b.dead) continue;
      updateBuilding(w, b);
      updateEmplacement(w, b);
    }
    for (const u of w.unitList) {
      if (u.dead || u.stranded || u.ejecting) continue;
      if (u.cooldown > 0) u.cooldown -= TICK_SECONDS;
      u.anchored = false;
      u.lookAt = NaN;
      if (u.ant) updateAnt(w, u);
      else updateToyUnit(w, u);
    }
    moveUnits(w);
    updateProjectiles(w);
    w.sweep();
    if (w.tick % FOG_TICKS === 0) this.fog.update();
    updateCounters(w);
  }

  drainEvents(): SimEvent[] {
    return this.world.drain();
  }
}
