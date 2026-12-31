import type { Command, CommandResult, PlacementCheck } from '../shared/commands';
import type { SimEvent } from '../shared/events';
import type { BuildingSpawn, MissionDef, ScriptApi, SimOptions, Simulation, UnitSpawn } from '../shared/mission';
import type { TerrainGrid } from '../shared/terrain';
import { TICK_SECONDS, type BuildingType, type EntityId, type Faction, type Lighting, type SideId, type SimState, type SupportId, type UnitType, type UpgradeId } from '../shared/types';
import { updateAnt } from './ants';
import { Colony } from './colony';
import { Commander } from './commander';
import { updateEmplacement, updateProjectiles } from './combat';
import { buildProblem, checkPlacement, issueCommand, supportProblem, trainProblem, upgradeProblem } from './commands';
import { updateBuilding, updateCounters } from './economy';
import { Fog, updateSpotted } from './fog';
import { startHazard, updateHazards } from './hazards';
import { isLit } from './light';
import { buryMine, updateMines } from './mines';
import { moveUnits } from './movement';
import { updateSleepers } from './sleepers';
import { convertTag, convoyTick, updateAuras, updatePads, updateRuins, updateStranded, updateSupport, updateZones, Water } from './special';
import { updateToyUnit } from './units';
import { seconds, World } from './world';

const FOG_TICKS = 4;

export class GameSimulation implements Simulation {
  readonly world: World;
  readonly state: SimState;
  readonly terrain: TerrainGrid;
  readonly script: ScriptApi;
  private readonly fogs: Fog[];
  private readonly colony: Colony;
  private readonly water: Water;
  private readonly commanders: Commander[];

  constructor(mission: MissionDef, options: SimOptions) {
    const w = new World(mission, options);
    this.world = w;
    this.state = w.state;
    this.terrain = w.terrain;
    this.fogs = w.sides.map((s) => new Fog(w, s));
    for (const n of mission.start.nodes) w.createNode(n);
    w.spawnBuildings(mission.start.buildings);
    for (const z of mission.zones) w.createZone(z);
    w.spawnUnits(mission.start.units, 'start');
    for (const m of mission.start.mines ?? []) buryMine(w, m.faction ?? 'tan', m.x, m.y);
    this.water = new Water(w);
    this.colony = new Colony(w);
    this.commanders = w.rivals.flatMap((side, i) => {
      const lead = mission[side.id]?.commander;
      return lead ? [new Commander(w, side, lead, options.difficulty, (options.seed ^ 0x5a17) + i * 0x1f35)] : [];
    });
    w.rebuildCells();
    this.look();
    updateCounters(w);
    this.script = {
      spawnUnits: (s: UnitSpawn[]) => w.spawnUnits(s, 'script').map((u) => u.id),
      spawnBuildings: (s: BuildingSpawn[]) => {
        const built = w.spawnBuildings(s);
        this.water.refreshObjects();
        return built.map((b) => b.id);
      },
      startWave: (id: string) => this.colony.startWave(id),
      grant: (plastic: number, power: number) => {
        w.state.economy.plastic += plastic;
        w.state.economy.power += power;
      },
      reveal: (x: number, y: number, radius: number, secs: number) => {
        w.reveals.push({ x, y, radius, until: w.tick + seconds(secs), side: 'player' });
        this.look();
      },
      setWater: (level: number, secs: number) => this.water.set(level, secs),
      convertTag: (tag: string, faction: Faction) => convertTag(w, tag, faction),
      setZoneVisible: (id: string, visible: boolean) => {
        const z = w.zones.get(id);
        if (z) z.visible = visible;
      },
      setAmbient: (lighting: Lighting, secs: number, vision?: number) => {
        w.state.ambient = { lighting, seconds: secs, vision: vision ?? w.state.ambient.vision };
        w.emit({ type: 'ambientChanged', seconds: secs });
        this.look();
      },
      startHazard: (id: string) => startHazard(w, id),
      wakeTag: (tag: string, hunt?: boolean) => this.colony.wakeTag(tag, !!hunt),
    };
  }

  private look(): void {
    for (const f of this.fogs) f.update();
    updateSpotted(this.world);
  }

  issue(command: Command, side: SideId = 'player'): CommandResult {
    const army = this.world.side(side);
    if (!army) return { ok: false, code: 'notAllowed', message: 'That army is not here.' };
    const r = issueCommand(this.world, command, army);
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

  upgradeBlocker(building: EntityId, upgrade: UpgradeId): { message: string } | null {
    const p = upgradeProblem(this.world, building, upgrade);
    return p ? { message: p.message } : null;
  }
  supportBlocker(support: SupportId): { message: string } | null {
    const p = supportProblem(this.world, support);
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
    for (const c of this.commanders) c.update();
    this.colony.update();
    w.rebuildCells();
    updateSleepers(w);
    this.water.update();
    updateSupport(w);
    updatePads(w);
    updateMines(w);
    updateAuras(w);
    for (const b of w.buildingList) {
      if (b.dead) continue;
      if (b.def.opensInLight && w.tick % 4 === 0) b.shut = !isLit(w, b.x, b.y);
      updateBuilding(w, b);
      updateEmplacement(w, b);
    }
    for (const u of w.unitList) {
      if (u.dead || u.stranded || u.ejecting) continue;
      if (u.cooldown > 0) u.cooldown -= TICK_SECONDS;
      u.anchored = false;
      u.lookAt = NaN;
      if (u.ant) updateAnt(w, this.colony, u);
      else if (u.convoy) convoyTick(w, u);
      else updateToyUnit(w, u);
    }
    moveUnits(w);
    updateHazards(w);
    updateProjectiles(w);
    updateStranded(w);
    updateZones(w);
    updateRuins(w);
    w.sweep();
    if (w.tick % FOG_TICKS === 0) this.look();
    updateCounters(w);
  }

  drainEvents(): SimEvent[] {
    return this.world.drain();
  }
}
