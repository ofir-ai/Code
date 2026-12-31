import type { AntColonyDef, HazardDef, MissionDef, NodeSpawn, BuildingSpawn, MineSpawn, RivalDef, UnitSpawn, ZoneDef } from '../../src/shared/mission';
import type { MapDef } from '../../src/shared/terrain';
import type { SimEvent } from '../../src/shared/events';
import type { UnitState, UnitType } from '../../src/shared/types';
import { SUPPORTS, UNIT_DEFS, UPGRADES } from '../../src/shared/catalog';
import type { PlayerUnitType } from '../../src/shared/types';
import { GameSimulation } from '../../src/sim/simulation';

export interface FixtureOptions {
  width?: number;
  height?: number;
  map?: Partial<MapDef>;
  units?: UnitSpawn[];
  buildings?: BuildingSpawn[];
  nodes?: NodeSpawn[];
  mines?: MineSpawn[];
  zones?: ZoneDef[];
  ants?: Partial<AntColonyDef>;
  hazards?: HazardDef[];
  tan?: RivalDef;
  blue?: RivalDef;
  red?: RivalDef;
  plastic?: number;
  power?: number;
  unitCap?: number;
  visionScale?: number;
  rules?: Partial<MissionDef['rules']>;
  seed?: number;
  difficulty?: 'easy' | 'normal' | 'hard';
  /** Skip the full-map reveal, for fog tests. */
  dark?: boolean;
}

export function mission(o: FixtureOptions = {}): MissionDef {
  return {
    id: 99,
    title: 'Fixture',
    focus: 'Test',
    briefing: { situation: '', orders: [], advice: [] },
    debrief: '',
    map: { width: o.width ?? 64, height: o.height ?? 64, seed: 5, base: 'lawn', backdrop: 'garden', patches: [], hills: [], hoses: [], props: [], ...o.map },
    rules: {
      buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
      units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank'],
      upgrades: UPGRADES,
      support: SUPPORTS,
      unitCap: o.unitCap ?? 60,
      visionScale: o.visionScale,
      lighting: 'noon',
      ...o.rules,
    },
    start: {
      plastic: o.plastic ?? 1000,
      power: o.power ?? 500,
      camera: { x: 20, y: 20 },
      units: o.units ?? [],
      buildings: o.buildings ?? [],
      nodes: o.nodes ?? [],
      mines: o.mines,
    },
    zones: o.zones ?? [],
    ants: { waves: [], ...o.ants },
    hazards: o.hazards,
    tan: o.tan,
    blue: o.blue,
    red: o.red,
    objectives: [],
    fail: [],
    triggers: [],
    parTime: 600,
  };
}

/** Every unit the player can build, for tests of the later roster. */
export const FULL_ROSTER: PlayerUnitType[] = [
  'worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'buggy', 'halftrack', 'helicopter', 'stickerLayer', 'popbot', 'mortar',
];

export interface Rig {
  sim: GameSimulation;
  events: SimEvent[];
  run(seconds: number, each?: () => void): void;
  /** Step until the condition holds; returns elapsed seconds or fails the test. */
  until(cond: () => boolean, limit: number, what?: string): number;
  units(type?: UnitType, faction?: string): UnitState[];
  count(type: SimEvent['type']): number;
  of<T extends SimEvent['type']>(type: T): Extract<SimEvent, { type: T }>[];
}

export function rig(o: FixtureOptions = {}): Rig {
  const sim = new GameSimulation(mission(o), { seed: o.seed ?? 1, difficulty: o.difficulty ?? 'normal' });
  if (!o.dark) {
    sim.script.reveal(sim.terrain.width / 2, sim.terrain.height / 2, 200, 1e6);
    sim.world.state.fog.fill(2);
  }
  const events: SimEvent[] = [...sim.drainEvents()];
  const step = () => {
    sim.step();
    events.push(...sim.drainEvents());
  };
  return {
    sim,
    events,
    run(seconds, each) {
      const n = Math.round(seconds * 20);
      for (let i = 0; i < n; i++) {
        step();
        each?.();
      }
    },
    until(cond, limit, what = 'condition') {
      const n = Math.round(limit * 20);
      for (let i = 0; i < n; i++) {
        if (cond()) return i / 20;
        step();
      }
      if (cond()) return limit;
      throw new Error(`Timed out after ${limit}s waiting for ${what}`);
    },
    units(type, faction) {
      return [...sim.state.units.values()].filter((u) => (!type || u.type === type) && (!faction || u.faction === faction));
    },
    count(type) {
      return events.filter((e) => e.type === type).length;
    },
    of(type) {
      return events.filter((e) => e.type === type) as never;
    },
  };
}

/** Vertical wall of blocks at x with an opening from gapY of the given height. */
export function wall(x: number, height: number, gapY: number, gap: number): MapDef['props'] {
  return [
    { kind: 'fence', x: x + 0.5, y: gapY / 2, w: 1, h: gapY },
    { kind: 'fence', x: x + 0.5, y: (gapY + gap + height) / 2, w: 1, h: height - gapY - gap },
  ];
}

/** Every unit body clear of solid tiles (with a hair of tolerance). */
export function overlaps(sim: GameSimulation): string[] {
  const bad: string[] = [];
  const { nav } = sim.world;
  for (const u of sim.world.unitList) {
    if (u.dead || u.ejecting || u.air) continue;
    if (nav.solid[nav.tileAt(u.x, u.y)]) bad.push(`${u.type}#${u.id} inside a solid tile at ${u.x.toFixed(2)},${u.y.toFixed(2)}`);
    else if (!nav.circleFree(u.x, u.y, UNIT_DEFS[u.type].radius * 0.9)) bad.push(`${u.type}#${u.id} touching a wall at ${u.x.toFixed(2)},${u.y.toFixed(2)}`);
    if (u.x < 1 || u.y < 1 || u.x > nav.w - 1 || u.y > nav.h - 1) bad.push(`${u.type}#${u.id} off the map`);
  }
  return bad;
}
