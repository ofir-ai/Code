import * as THREE from 'three';
import { BUILDING_DEFS, UNIT_DEFS, isAntBuilding, isAntUnit } from '../../shared/catalog';
import type { SimEvent } from '../../shared/events';
import type { GameSession } from '../../shared/mission';
import type { Sighting } from '../../shared/play';
import { FOG_EXPLORED, FOG_HIDDEN, FOG_VISIBLE, TICK_SECONDS, isRival, type BuildingState, type BuildingType, type EntityId, type Faction, type NodeState, type UnitState, type UnitType, type UpgradeId } from '../../shared/types';
import { buildingModel, cachedModel, nodeModel, scaffold, skySpitterModel, unitModel, upgradeModel } from './cache';
import type { Effects } from './effects';
import { buildingFog, fogAt } from '../sightings';
import type { Lamp } from './lamps';
import { Instance, ModelBatch, composeMatrix } from './material';
import { TOWER_DECK, stickerPad, towerLink } from './models-defences';
import { mineModel } from './models-soldiers';
import { FACTION_TINT } from './palette';
import type { ViewRect } from './scenery';
import type { WorldUniforms } from './world';

const LINKS = [[1, 0, 0], [0, 1, Math.PI / 2], [-1, 0, Math.PI], [0, -1, -Math.PI / 2]] as const;

/** Forward offset and height of each weapon's muzzle on the model. */
const MUZZLE: Partial<Record<UnitType | BuildingType, [number, number]>> = {
  worker: [0.5, 0.7],
  trooper: [1.02, 1.05],
  scout: [0.7, 1.0],
  lobber: [0.78, 1.65],
  sprayer: [0.98, 0.86],
  tank: [1.5, 1.08],
  gunnest: [1.1, 0.88],
  zapper: [0, 1.15],
  antSpitter: [0.72, 0.5],
  halftrack: [0.44, 1.29],
  helicopter: [0.8, 0.24],
  mortar: [0.42, 1.42],
  marksman: [1.45, 0.86],
  gunner: [1.1, 0.78],
  rocketeer: [0.72, 1.18],
  thumper: [0.62, 0.95],
  sprue: [1.27, 1.32],
  dash: [1.35, 1.24],
  mold: [1.12, 1.02],
  tower: [0.78, TOWER_DECK],
  bunker: [1.04, 0.84],
};
/** The same for buildings whose gun was swapped by a refit. */
const REFIT_MUZZLE: Partial<Record<UpgradeId, [number, number]>> = { arcCoil: [0, 2.92], skyZapper: [0.42, 2.95] };

/** Height of a hit on this unit, and where its health bar sits. */
export const UNIT_HEIGHT: Record<UnitType, number> = {
  worker: 1.65, trooper: 1.6, scout: 1.6, medic: 1.65, lobber: 1.9, sprayer: 1.65, tank: 1.7, truck: 1.5,
  scrapHauler: 1.7, dozer: 1.75, buggy: 1.75, halftrack: 1.6, helicopter: 1.5, stickerLayer: 1.4, popbot: 1.0, mortar: 1.65,
  marksman: 1.4, gunner: 1.6, rocketeer: 1.65, thumper: 1.5, sweeper: 1.65, sprue: 2.1, dash: 1.95, mold: 2.05,
  antWorker: 0.75, antScout: 0.9, antSoldier: 0.95, antSpitter: 1.0, antMajor: 1.6, antTunneler: 1.0, antGuard: 1.55, antWinged: 0.9, antQueen: 2.0, antHollow: 1.15,
};

interface UnitVisual {
  x: number;
  y: number;
  /** Where the model stands or flies: ground plus altitude. */
  h: number;
  facing: number;
  phase: number;
  walk: number;
  spin: number;
  opacity: number;
  /** Spitter with an anti-air sac. */
  sky: boolean;
  /** Frame stamp, to drop units that vanished. */
  seen: number;
  shown: boolean;
  seed: number;
  lastHit: number;
  flash: number;
  bank: number;
  /** 0 on its feet, 1 on its back. */
  down: number;
}

interface Corpse {
  type: UnitType;
  faction: Faction;
  x: number;
  y: number;
  h: number;
  facing: number;
  t: number;
  seed: number;
  side: number;
  /** Height it falls from. */
  drop: number;
  sky: boolean;
}

interface Ruin {
  type: BuildingType;
  faction: Faction;
  x: number;
  y: number;
  h: number;
  rot: number;
  t: number;
  burst: boolean;
  tilt: number;
}

/** Last known look of an enemy or neutral building, kept in explored fog. */
interface Memory extends Sighting {
  open: number;
}

const TOY_CHUNKS: Record<Faction, readonly (readonly [number, number, number])[]> = {
  player: [[0.2, 0.32, 0.045], [0.13, 0.21, 0.03], [0.28, 0.4, 0.08]],
  ally: [[0.69, 0.48, 0.18], [0.5, 0.34, 0.12]],
  tan: [[0.58, 0.27, 0.075], [0.4, 0.18, 0.05], [0.68, 0.36, 0.13]],
  blue: [[0.05, 0.21, 0.66], [0.03, 0.13, 0.44], [0.12, 0.32, 0.76]],
  red: [[0.6, 0.035, 0.05], [0.4, 0.02, 0.03], [0.72, 0.09, 0.1]],
  neutral: [[0.38, 0.4, 0.36]],
  ants: [[0.16, 0.03, 0.015], [0.07, 0.015, 0.01]],
};
/** What a structure is made of besides plastic in the colour of its army. */
const RUBBLE: Partial<Record<BuildingType, readonly (readonly [number, number, number])[]>> = {
  hq: [[0.48, 0.25, 0.09], [0.3, 0.15, 0.05]],
  depot: [[0.75, 0.52, 0.25], [0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]],
  barracks: [[0.57, 0.32, 0.1]],
  power: [[0.02, 0.02, 0.02], [0.55, 0.17, 0.04]],
  workshop: [[0.48, 0.04, 0.02], [0.4, 0.45, 0.47], [0.8, 0.45, 0.02]],
  barricade: [[0.75, 0.52, 0.25], [0.57, 0.32, 0.1]],
  nest: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  burrow: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  mound: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  tunnel: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  tower: [[0.75, 0.52, 0.25], [0.57, 0.32, 0.1], [0.8, 0.13, 0.01]],
  bunker: [[0.8, 0.13, 0.01]],
  sporecap: [[0.15, 0.07, 0.12], [0.62, 0.52, 0.36], [0.35, 0.9, 0.25]],
  heartcap: [[0.15, 0.02, 0.035], [0.62, 0.52, 0.36], [1.2, 0.16, 0.07]],
};

const ACTIVE_WORK = new Set(['gathering', 'building', 'repairing', 'healing', 'clearing', 'laying', 'sweeping']);
const SOIL: readonly (readonly [number, number, number])[] = [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07], [0.15, 0.07, 0.03]];
/** Seconds a shot-down flyer takes to reach the ground. */
const FALL_TIME = 0.75;

/** How far an ant's back sits above its feet when it lies on it. */
const bellyUp = (t: UnitType): number => 0.62 * UNIT_HEIGHT[t];

export const lerpAngle = (a: number, b: number, t: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

/** Two quick swells and a pause, 0..1. */
const heartbeat = (time: number, rate: number): number => {
  const t = (time * 0.85 * rate) % 1;
  return Math.exp(-(((t - 0.12) / 0.055) ** 2)) + 0.65 * Math.exp(-(((t - 0.34) / 0.06) ** 2));
};

/** Draws every live entity plus the short afterlife of dead ones. */
export class EntityView {
  readonly group = new THREE.Group();
  /** x, y pairs of units that scenery must not hide. */
  readonly watch: number[] = [];
  watchCount = 0;
  readonly visuals = new Map<EntityId, UnitVisual>();
  readonly memories = new Map<EntityId, Memory>();
  /** Set by the controls: entities outlined for hover or attack feedback. */
  readonly flashes = new Map<EntityId, number>();
  /** Sleepers that were just disturbed, with the seconds left to say so. */
  readonly startled = new Map<EntityId, number>();
  /** Queens whose influence has ended. */
  readonly quietQueens = new Set<EntityId>();
  private readonly batches = new Map<string, ModelBatch>();
  private readonly corpses: Corpse[] = [];
  private readonly ruins: Ruin[] = [];
  /** How far each Spore Cap has opened, 0..1. */
  private readonly blooms = new Map<EntityId, number>();
  private squashed: { x: number; y: number } | null = null;
  private readonly inst = new Instance();
  private readonly m = new THREE.Matrix4();
  private frame = 0;
  private wallFrame = -1;
  private readonly wallTiles = new Set<number>();
  private time = 0;
  private emitClock = 0;

  constructor(
    private readonly session: GameSession,
    private readonly world: WorldUniforms,
    private readonly effects: Effects,
    private readonly ground: (x: number, y: number) => number,
  ) {}

  private batch(key: string, make: () => ModelBatch): ModelBatch {
    let b = this.batches.get(key);
    if (!b) {
      this.batches.set(key, (b = make()));
      this.group.add(b.group);
      b.begin();
    }
    return b;
  }

  private units(t: UnitType, sky = false): ModelBatch {
    if (sky && t === 'antSpitter') return this.batch('u:sky', () => new ModelBatch(skySpitterModel(), this.world, { capacity: 8, contour: true }));
    return this.batch(`u:${t}`, () => new ModelBatch(unitModel(t), this.world, { capacity: 16, contour: true }));
  }
  private buildings(t: BuildingType): ModelBatch {
    return this.batch(`b:${t}`, () => new ModelBatch(buildingModel(t), this.world, { capacity: 8 }));
  }

  /** Enemies count as visible only in sight and not hidden in tall grass. */
  unitVisible(u: UnitState): boolean {
    if (u.faction === 'player' || u.faction === 'ally') return true;
    return !u.concealed && fogAt(this.session.state, this.session.terrain.width, u.x, u.y) === FOG_VISIBLE;
  }

  buildingFog(b: { tx: number; ty: number; size: number }): number {
    return buildingFog(this.session, b);
  }

  buildingVisible(b: BuildingState): boolean {
    return b.faction === 'player' || b.faction === 'ally' || this.memories.has(b.id) || this.buildingFog(b) === FOG_VISIBLE;
  }

  /** Index only when a visible fence needs it. The extra column prevents row wrap. */
  private wallAt(tx: number, ty: number): boolean {
    const stride = this.session.terrain.width + 1;
    if (this.wallFrame !== this.frame) {
      this.wallFrame = this.frame;
      this.wallTiles.clear();
      for (const b of this.session.state.buildings.values()) {
        if (b.type === 'barricade' || b.type === 'tower') this.wallTiles.add(b.tx + b.ty * stride);
      }
    }
    return this.wallTiles.has(tx + ty * stride);
  }

  /** Barricades line up with their neighbours. */
  private barricadeRot({ tx, ty }: BuildingState): number {
    const ns = Number(this.wallAt(tx, ty - 1)) + Number(this.wallAt(tx, ty + 1));
    const ew = Number(this.wallAt(tx - 1, ty)) + Number(this.wallAt(tx + 1, ty));
    return ns > ew ? Math.PI / 2 : 0;
  }

  onEvent(e: SimEvent): void {
    const { state, terrain } = this.session;
    const seen = (x: number, y: number) => fogAt(state, terrain.width, x, y) === FOG_VISIBLE;
    switch (e.type) {
      case 'unitDied': {
        const v = this.visuals.get(e.id);
        this.visuals.delete(e.id);
        const own = e.faction === 'player' || e.faction === 'ally';
        const flat = this.squashed?.x === e.x && this.squashed.y === e.y;
        this.squashed = null;
        // The mower leaves nothing to bury.
        if (flat || (!own && !seen(e.x, e.y))) return;
        const { vehicle, air = 0 } = UNIT_DEFS[e.unit];
        const h = this.ground(e.x, e.y);
        this.corpses.push({
          type: e.unit, faction: e.faction, x: v?.x ?? e.x, y: v?.y ?? e.y, h, facing: v?.facing ?? e.facing, t: 0, seed: v?.seed ?? 0, side: Math.random() < 0.5 ? -1 : 1,
          drop: air ? Math.max(0, (v?.h ?? h + air) - h) : 0, sky: v?.sky ?? false,
        });
        if (this.corpses.length > 70) this.corpses.shift();
        if (air) {
          // It breaks up in the sky first; the crash follows when it lands.
          this.effects.shatter(e.x, h + air, e.y, vehicle ? 9 : 4, TOY_CHUNKS[e.faction], vehicle ? 0.2 : 0.11, 2.6);
          if (vehicle) for (let i = 0; i < 4; i++) this.effects.smoke(e.x, h + air, e.y, 0.6);
        } else if (e.unit === 'popbot') {
          this.effects.shatter(e.x, h + 0.4, e.y, 8, TOY_CHUNKS[e.faction], 0.14, 3);
          this.effects.dust(e.x, e.y, 4, 0.3);
        } else if (vehicle) {
          this.effects.impact('cannon', e.x, e.y, 1.6);
          this.effects.shatter(e.x, h + 0.6, e.y, 16, TOY_CHUNKS[e.faction], 0.3, 4);
          for (let i = 0; i < 6; i++) this.effects.smoke(e.x + Math.random() - 0.5, h + 0.7, e.y + Math.random() - 0.5, 0.8);
        } else {
          this.effects.shatter(e.x, h + 0.7, e.y, isAntUnit(e.unit) ? 3 : 5, TOY_CHUNKS[e.faction], 0.11, 2.4);
          this.effects.dust(e.x, e.y, 3, 0.26);
        }
        break;
      }
      case 'buildingDestroyed': {
        const remembered = this.memories.delete(e.id);
        const own = e.faction === 'player' || e.faction === 'ally';
        if (!own && !remembered && !seen(e.x, e.y)) return;
        this.ruins.push({ type: e.building, faction: e.faction, x: e.x, y: e.y, h: this.ground(e.x, e.y), rot: 0, t: 0, burst: false, tilt: (Math.random() - 0.5) * 0.5 });
        break;
      }
      case 'buildingRemoved':
        this.memories.delete(e.id);
        this.effects.dust(e.x, e.y, 10, 0.5);
        break;
      case 'buildingCompleted':
        if (e.faction === 'player') {
          const h = this.ground(e.x, e.y);
          this.effects.dust(e.x, e.y, 12, 0.5, undefined, 2.6);
          this.effects.ring(e.x, h + 0.4, e.y, BUILDING_DEFS[e.building].size * 0.9, [0.9, 1.1, 0.35], 0.5);
        }
        break;
      case 'buildingPlaced':
        if (e.faction === 'player') this.effects.dust(e.x, e.y, 6, 0.4);
        break;
      case 'nodeDepleted':
        this.effects.dust(e.x, e.y, 12, 0.6);
        break;
      case 'upgradeCompleted': {
        if (e.faction !== 'player' && !seen(e.x, e.y)) break;
        const size = state.buildings.get(e.id)?.size ?? 2;
        this.effects.dust(e.x, e.y, 10, 0.45, undefined, 2.2);
        this.effects.ring(e.x, this.ground(e.x, e.y) + 1.6, e.y, size * 1.0, [1.3, 0.95, 0.25], 0.6);
        break;
      }
      case 'deflected':
        if (seen(e.x, e.y)) {
          const px = e.x + Math.cos(e.facing) * 1.05;
          const py = e.y + Math.sin(e.facing) * 1.05;
          this.effects.sparks(px, this.ground(px, py) + 0.9, py, 4, [1.7, 1.2, 0.5], 2.4);
          this.effects.ring(px, this.ground(px, py) + 0.9, py, 0.5, [1.3, 0.9, 0.35], 0.2);
        }
        break;
      case 'padPlaced':
        this.effects.ring(e.x, this.ground(e.x, e.y) + 0.15, e.y, 2, [1.0, 0.85, 0.25], 0.35, 0.6);
        break;
      case 'padSpent':
        this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.1, e.y, 5, [[0.9, 0.66, 0.07], [0.8, 0.76, 0.66]], 0.14, 1.6);
        break;
      case 'minePlaced':
        if (e.faction === 'player') this.effects.dust(e.x, e.y, 5, 0.25);
        break;
      case 'mineFound':
        if (e.by === 'player') this.effects.ring(e.x, this.ground(e.x, e.y) + 0.2, e.y, 1.6, [1.8, 0.4, 0.2], 0.5);
        break;
      case 'mineCleared':
        if (e.faction === 'player' ? seen(e.x, e.y) : true) this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.15, e.y, 5, TOY_CHUNKS[e.faction], 0.12, 1.8);
        break;
      case 'soilDisturbed':
        this.effects.dust(e.x, e.y, 6, 0.4);
        break;
      case 'tunnelOpened':
        this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.2, e.y, 16, SOIL, 0.2, 4);
        this.effects.dust(e.x, e.y, 12, 0.6, undefined, 2.6);
        break;
      case 'tunnelClosed':
        this.effects.dust(e.x, e.y, 10, 0.5, undefined, 1.8);
        break;
      case 'unitLeft':
        this.visuals.delete(e.id);
        if (e.unit === 'popbot') this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.4, e.y, 9, [...TOY_CHUNKS[e.faction], [0.58, 0.04, 0.02]], 0.14, 3.4);
        else if (seen(e.x, e.y)) this.effects.dust(e.x, e.y, e.unit === 'antQueen' ? 18 : 5, e.unit === 'antQueen' ? 0.7 : 0.3);
        break;
      case 'crushed':
        if (e.unit) this.squashed = { x: e.x, y: e.y };
        break;
      case 'antWoke':
        this.startled.set(e.id, 1.4);
        break;
      case 'antFell':
        if (seen(e.x, e.y)) this.effects.dust(e.x, e.y, 4, 0.3);
        break;
      case 'antRose':
        if (seen(e.x, e.y)) {
          this.effects.dust(e.x, e.y, 5, 0.35);
          for (let i = 0; i < 10; i++) this.spore(e.x, this.ground(e.x, e.y) + 0.5, e.y, 0.5, 1.4);
        }
        break;
      case 'capShut':
        if (seen(e.x, e.y)) this.effects.ring(e.x, this.ground(e.x, e.y) + 1.4, e.y, 2.1, [0.7, 0.4, 0.8], 0.3);
        break;
      case 'auraEnded':
        this.quietQueens.add(e.id);
        this.effects.ring(e.x, this.ground(e.x, e.y) + 0.6, e.y, 7, [1.1, 0.35, 1.5], 0.9);
        break;
      case 'unitSpawned':
        if ((e.source === 'nest' || e.source === 'wave') && isAntUnit(e.unit)) {
          const u = state.units.get(e.id);
          if (u && seen(u.x, u.y)) this.effects.dust(u.x, u.y, 4, 0.35);
        }
        break;
      case 'unitRescued':
        this.effects.ring(e.x, this.ground(e.x, e.y) + 0.8, e.y, 1.6, [0.8, 1.2, 0.4], 0.6);
        break;
      case 'shot': {
        if (!seen(e.from.x, e.from.y) && !seen(e.to.x, e.to.y)) return;
        this.shoot(e);
        break;
      }
      case 'impact':
        if (seen(e.x, e.y)) this.effects.impact(e.shot, e.x, e.y, e.splash);
        break;
      case 'resourceDelivered':
        if (seen(e.x, e.y)) this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.7, e.y, 3, e.resource === 'power' ? [[0.55, 0.17, 0.04]] : [[0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]], 0.16, 1.6);
        break;
    }
  }

  /** A mote of glowing dust that drifts up and away. */
  private spore(x: number, h: number, y: number, spread: number, speed = 0.5): void {
    const a = Math.random() * 6.28;
    const r = Math.sqrt(Math.random()) * spread;
    this.effects.emit({ x: x + Math.cos(a) * r, y: h, z: y + Math.sin(a) * r, vx: Math.cos(a) * 0.3 * speed, vy: (0.4 + Math.random() * 0.6) * speed, vz: Math.sin(a) * 0.3 * speed, drag: 0.3, life: 1.6 + Math.random() * 1.6, size: 0.05 + Math.random() * 0.06, color: [0.4, 1.2, 0.3], add: 0.9, alpha: 0.85 });
  }

  private shoot(e: Extract<SimEvent, { type: 'shot' }>): void {
    const { state } = this.session;
    const u = state.units.get(e.source);
    const b = u ? undefined : state.buildings.get(e.source);
    const type = u?.type ?? b?.type;
    const v = u && this.visuals.get(e.source);
    const x = v?.x ?? e.from.x;
    const y = v?.y ?? e.from.y;
    const a = Math.atan2(e.to.y - y, e.to.x - x);
    const refit = b?.upgrades.find((id) => REFIT_MUZZLE[id]);
    const [fwd, up] = (refit && REFIT_MUZZLE[refit]) ?? (type && MUZZLE[type]) ?? [0.5, 0.6];
    const t = e.target !== null ? state.units.get(e.target) : undefined;
    const tb = e.target !== null && !t ? state.buildings.get(e.target) : undefined;
    const tx = (t && this.visuals.get(t.id)?.x) ?? e.to.x;
    const ty = (t && this.visuals.get(t.id)?.y) ?? e.to.y;
    const base = (id: EntityId, unit: UnitType, bx: number, by: number) => this.visuals.get(id)?.h ?? this.ground(bx, by) + (UNIT_DEFS[unit].air ?? 0);
    const th = t ? base(t.id, t.type, tx, ty) + UNIT_HEIGHT[t.type] * 0.5 : this.ground(tx, ty) + (tb ? 0.7 : 0.15);
    const sh = (u ? base(u.id, u.type, x, y) : this.ground(x, y)) + up;
    this.effects.shot(e.shot, x + Math.cos(a) * fwd, sh, y + Math.sin(a) * fwd, tx, th, ty, e.travel);
  }

  update(dt: number, alpha: number, view: ViewRect): void {
    const { session, inst, m } = this;
    const { state } = session;
    this.frame++;
    this.time += dt;
    this.emitClock += dt;
    const emit = this.emitClock > 0.12;
    if (emit) this.emitClock = 0;
    for (const b of this.batches.values()) b.begin();
    this.watchCount = 0;
    const now = state.tick + alpha;
    const inView = (x: number, y: number, r: number) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;

    for (const u of state.units.values()) this.drawUnit(u, dt, alpha, now, inView, emit);
    for (const [id, v] of this.visuals) if (v.seen !== this.frame) this.visuals.delete(id);
    for (const b of state.buildings.values()) this.drawBuilding(b, dt, now, inView, emit);
    this.drawMemories(inView);
    for (const n of state.nodes.values()) this.drawNode(n, inView);
    this.drawPads(inView);
    this.drawMines(inView, emit);
    this.drawDigs(inView, emit);

    let k = 0;
    for (const c of this.corpses) {
      c.t += dt;
      if (this.drawCorpse(c)) this.corpses[k++] = c;
    }
    this.corpses.length = k;
    k = 0;
    for (const r of this.ruins) {
      r.t += dt;
      if (this.drawRuin(r)) this.ruins[k++] = r;
    }
    this.ruins.length = k;
    for (const [id, t] of this.flashes) {
      if (t - dt <= 0) this.flashes.delete(id);
      else this.flashes.set(id, t - dt);
    }
    for (const [id, t] of this.startled) {
      if (t - dt <= 0) this.startled.delete(id);
      else this.startled.set(id, t - dt);
    }
    inst.reset();
    m.identity();
    for (const b of this.batches.values()) b.end();
  }

  private flashOf(id: EntityId): number {
    const t = this.flashes.get(id);
    return t ? 0.45 * (0.5 + 0.5 * Math.sin(t * 26)) : 0;
  }

  private drawUnit(u: UnitState, dt: number, alpha: number, now: number, inView: (x: number, y: number, r: number) => boolean, emit: boolean): void {
    const { inst, m } = this;
    const def = UNIT_DEFS[u.type];
    let v = this.visuals.get(u.id);
    const x = u.prevX + (u.x - u.prevX) * alpha;
    const y = u.prevY + (u.y - u.prevY) * alpha;
    const facing = lerpAngle(u.prevFacing, u.facing, alpha);
    const visible = this.unitVisible(u);
    const air = def.air ?? 0;
    if (!v) {
      v = { x, y, h: this.ground(x, y) + air, sky: u.skyward, facing, phase: (u.id * 1.7) % 6, walk: 0, spin: 0, opacity: visible ? 1 : 0, seen: 0, shown: visible, seed: ((u.id * 0.618) % 1), lastHit: u.lastHitTick, flash: 0, bank: 0, down: u.fallen > 0 ? 1 : 0 };
      this.visuals.set(u.id, v);
    }
    v.seen = this.frame;
    v.shown = visible;
    const speed = Math.hypot(u.x - u.prevX, u.y - u.prevY) / TICK_SECONDS;
    const moved = Math.hypot(x - v.x, y - v.y);
    v.bank += (Math.max(-0.5, Math.min(0.5, lerpAngle(0, facing - v.facing, 1) / Math.max(dt, 0.001) * 0.1)) - v.bank) * Math.min(1, dt * 8);
    v.x = x;
    v.y = y;
    v.facing = facing;
    v.h += (this.ground(x, y) + air - v.h) * Math.min(1, dt * (air ? 4 : 14));
    v.walk += (Math.min(1, speed / def.speed) - v.walk) * Math.min(1, dt * 9);
    v.opacity += ((visible ? 1 : 0) - v.opacity) * Math.min(1, dt * 9);
    if (visible && v.opacity > 0.98) v.opacity = 1;
    if (u.lastHitTick !== v.lastHit) {
      v.lastHit = u.lastHitTick;
      if (u.lastHitTick > 0) v.flash = 1;
    }
    v.flash = Math.max(0, v.flash - dt * 6);
    if (!inView(x, y, 3) || v.opacity < 0.02) return;
    // Goes over fast, gets up slowly.
    v.down += ((u.fallen > 0.14 ? 1 : 0) - v.down) * Math.min(1, dt * (u.fallen > 0.14 ? 9 : 4));
    if (!air && ((u.faction !== 'ants' && u.faction !== 'neutral') || visible)) {
      this.watch[this.watchCount++] = x;
      this.watch[this.watchCount++] = y;
    }

    const ant = isAntUnit(u.type);
    inst.reset();
    const tint = FACTION_TINT[u.faction];
    if (!ant) {
      inst.r = tint[0];
      inst.g = tint[1];
      inst.b = tint[2];
    }
    inst.seed = v.seed;
    inst.flash = v.flash * 0.35 + this.flashOf(u.id);
    inst.opacity = v.opacity * (u.concealed && u.faction === 'player' ? 0.62 : 1);
    inst.cargo = u.carrying && u.carrying.amount > 0 ? (u.carrying.resource === 'plastic' ? 1 : u.carrying.resource === 'power' ? 2 : 3) : 0;
    const since = (now - u.lastAttackTick) * TICK_SECONDS;
    const recoil = since >= 0 && since < 1.5 ? Math.exp(-since * 9) : 0;
    const t = this.time + v.seed * 10;
    let hop = 0;
    let pitch = 0;
    let roll = 0;
    let px = x;
    let py = y;

    if (ant) {
      v.phase += moved * (u.type === 'antMajor' ? 3.6 : 6.4);
      hop = Math.abs(Math.sin(v.phase)) * 0.03 * v.walk + Math.sin(t * 1.8) * 0.008;
      const lunge = recoil * (u.type === 'antSpitter' ? -0.12 : 0.34);
      px += Math.cos(facing) * lunge;
      py += Math.sin(facing) * lunge;
      pitch = u.type === 'antSpitter' ? recoil * 0.25 : -recoil * 0.12;
      inst.action = Math.max(recoil, u.activity === 'gathering' ? 0.5 + 0.5 * Math.sin(t * 9) : 0);
      if (air) {
        // Hovers and bobs, then stoops on whatever it bites.
        hop = Math.sin(t * 3.1) * 0.16 - (u.activity === 'attacking' ? 0.55 : 0) - recoil * 0.55;
        pitch = -0.1 * v.walk - recoil * 0.35;
        roll = -v.bank * 0.8;
      } else if (u.windup > 0) {
        // Rears up on its hind legs while the sac fills: the warning a pilot gets.
        pitch = 0.75 * Math.sin(Math.min(1, u.windup * 1.6) * Math.PI * 0.5);
        hop += 0.3 * u.windup;
        inst.action = u.windup;
        inst.flash += u.windup * 0.4 * (0.6 + 0.4 * Math.sin(t * 24));
        if (emit) this.effects.emit({ x: px + Math.cos(facing) * 0.5, y: v.h + 1.0 + u.windup * 0.4, z: py + Math.sin(facing) * 0.5, vy: 0.6, life: 0.35, size: 0.14 + u.windup * 0.22, color: [0.25, 1.2, 1.5], add: 0.8, alpha: 0.8 });
      } else if (u.activity === 'digging') {
        pitch = -0.42;
        hop = -0.12 + Math.abs(Math.sin(t * 11)) * 0.05;
        inst.action = 0.5 + 0.5 * Math.sin(t * 15);
        if (emit) {
          this.effects.shatter(px + Math.cos(facing) * 0.7, v.h + 0.2, py + Math.sin(facing) * 0.7, 2, SOIL, 0.13, 2.4);
          this.effects.dust(px, py, 1, 0.35);
        }
      }
      if (u.asleep) {
        // Folded up, breathing slowly.
        hop = -0.15 * UNIT_HEIGHT[u.type] + Math.sin(t * 1.3) * 0.035;
        pitch = -0.05 + Math.sin(t * 1.3) * 0.02;
        roll = (v.seed - 0.5) * 0.12;
        inst.action = 0;
      } else if (v.down > 0.01) {
        // On its back, legs in the air, until the light in the spores comes up again.
        const up = u.fallen > 0 ? 1 - u.fallen : 1;
        const twitch = up > 0.45 ? (up - 0.45) * 1.8 : 0;
        roll = (v.seed < 0.5 ? -1 : 1) * Math.PI * v.down + Math.sin(t * 23) * 0.13 * twitch;
        hop = v.down * bellyUp(u.type) + Math.sin(v.down * Math.PI) * 0.3;
        pitch = Math.sin(t * 17) * 0.06 * twitch;
        inst.action = 0;
        inst.lamp = 0.25 + 1.7 * up * up * (0.75 + 0.25 * Math.sin(t * (6 + up * 22)));
        if (emit && Math.random() < 0.15 + up * 0.5) this.spore(x, v.h + 0.4, y, 0.5);
      } else if (u.type === 'antHollow') {
        // Drags itself along, never quite level.
        roll = Math.sin(v.phase * 0.5 + v.seed * 6) * 0.14;
        pitch += Math.sin(v.phase * 0.5) * 0.07;
        inst.lamp = 0.8 + 0.25 * Math.sin(t * 2.4);
        if (emit && Math.random() < 0.07) this.spore(x, v.h + 0.9, y, 0.25);
      }
      if (u.empowered && emit && Math.random() < 0.3) this.effects.emit({ x: px + (Math.random() - 0.5) * 0.6, y: v.h + 0.5, z: py + (Math.random() - 0.5) * 0.6, vy: 0.9, life: 0.7, size: 0.1, color: [1.0, 0.35, 1.5], add: 1, shape: 4 });
    } else if (def.vehicle) {
      v.spin -= (moved / 0.24) * Math.sign(speed || 1);
      hop = v.walk * Math.sin(t * 21) * 0.012;
      pitch = u.type === 'tank' ? recoil * 0.05 : u.type === 'mortar' ? recoil * 0.12 : 0;
      inst.action = recoil;
      if (air) {
        hop = Math.sin(t * 2.3) * 0.09;
        pitch = -0.17 * v.walk;
        roll = -v.bank * 0.55;
      } else if (ACTIVE_WORK.has(u.activity) && v.walk < 0.4) {
        const s = Math.sin(t * (u.activity === 'gathering' ? 4.4 : 5.6));
        inst.action = Math.max(0, s);
        if (emit && (s > 0.6 || u.type === 'buggy')) this.workEffect(u, x, y);
      } else if (u.type === 'popbot') {
        // Clockwork never quite sits still.
        roll = Math.sin(t * 11) * 0.05 * (0.4 + v.walk);
      }
      if (!air && emit && v.walk > 0.5 && Math.random() < 0.5) this.effects.dust(x - Math.cos(facing) * 0.9, y - Math.sin(facing) * 0.9, 1, 0.24);
    } else if (u.type === 'scout') {
      v.spin -= moved / 0.12;
      roll = -v.bank * 0.9;
      pitch = v.walk * Math.sin(t * 13) * 0.02;
      hop = v.walk * Math.abs(Math.sin(t * 9)) * 0.02;
      inst.action = recoil;
      if (emit && v.walk > 0.7 && Math.random() < 0.35) this.effects.dust(x - Math.cos(facing) * 0.5, y - Math.sin(facing) * 0.5, 1, 0.16);
    } else {
      // A stiff toy waddle: hop from foot to foot, leaning into the walk.
      v.phase += moved * 4.4;
      hop = Math.abs(Math.sin(v.phase)) * 0.085 * v.walk;
      roll = Math.sin(v.phase) * 0.095 * v.walk;
      pitch = -0.07 * v.walk;
      if (ACTIVE_WORK.has(u.activity) && v.walk < 0.4) {
        const s = Math.sin(t * (u.activity === 'healing' ? 5 : 8.5));
        inst.action = Math.max(0, s);
        pitch -= Math.max(0, s) * 0.09;
        if (emit && s > 0.75) this.workEffect(u, x, y);
      } else inst.action = recoil;
    }
    if (u.asleep && !ant && !def.vehicle) {
      // Flat on the back, boots up, breathing slowly.
      pitch = Math.PI / 2 - 0.04;
      hop = 0.24 + Math.sin(t * 1.3) * 0.03;
      roll = (v.seed - 0.5) * 0.5;
      inst.action = 0;
    }
    if (u.activity === 'stranded') {
      hop = Math.max(0, Math.sin(t * 3.4)) * 0.06;
      roll = Math.sin(t * 3.4) * 0.05;
    }
    inst.walk = air ? 0 : v.down > 0.3 ? 0.35 * Math.max(0, 0.6 - u.fallen) : v.walk;
    inst.walkPhase = v.down > 0.3 ? t * 20 : v.phase;
    inst.spin = air ? this.time * 26 + v.seed * 6 : v.spin;
    inst.aim = def.turret ? lerpAngle(0, u.aim - facing, 1) : 0;
    const slope = (def.vehicle || ant) && !air ? this.slopeAlong(x, y, facing) : 0;
    this.units(u.type, u.skyward).push(composeMatrix(m, px, v.h + hop, py, facing, pitch + slope, roll), inst);

    const hurt = u.hp / u.maxHp;
    if (emit && def.vehicle && hurt < 0.45 && Math.random() < 0.6) this.effects.smoke(x, v.h + 0.9, y, 0.35);
  }

  private slopeAlong(x: number, y: number, facing: number): number {
    const c = Math.cos(facing) * 0.6;
    const s = Math.sin(facing) * 0.6;
    return Math.atan2(this.ground(x + c, y + s) - this.ground(x - c, y - s), 1.2);
  }

  private workEffect(u: UnitState, x: number, y: number): void {
    const reach = UNIT_DEFS[u.type].vehicle ? 1.25 : 0.7;
    const fx = x + Math.cos(u.facing) * reach;
    const fy = y + Math.sin(u.facing) * reach;
    const h = this.ground(fx, fy);
    if (u.type === 'buggy') {
      // A jet of glue from the brush to whatever is broken; green stars over the infantry it heals.
      const t = u.target !== null ? (this.visuals.get(u.target) ?? this.session.state.buildings.get(u.target)) : undefined;
      if (!t) return;
      const d = Math.max(0.6, Math.hypot(t.x - x, t.y - y));
      for (let i = 0; i < 2; i++) {
        const k = 0.75 + Math.random() * 0.3;
        this.effects.emit({ x: x + Math.cos(u.facing) * 0.7, y: this.ground(x, y) + 0.95, z: y + Math.sin(u.facing) * 0.7, vx: ((t.x - x) / d) * d * 1.7 * k, vy: 2.2, vz: ((t.y - y) / d) * d * 1.7 * k, gravity: 7, life: 0.55, size: 0.09, color: [0.95, 0.93, 0.82], shape: 5 });
      }
      this.effects.emit({ x: t.x + (Math.random() - 0.5) * 0.9, y: this.ground(t.x, t.y) + 0.8 + Math.random() * 0.6, z: t.y + (Math.random() - 0.5) * 0.9, vy: 0.8, life: 0.7, size: 0.15, color: [0.5, 1.3, 0.5], add: 0.6, shape: 4 });
    } else if (u.activity === 'clearing') {
      this.effects.shatter(fx, h + 0.3, fy, 3, SOIL, 0.17, 2.6);
      this.effects.dust(fx, fy, 2, 0.4);
    } else if (u.activity === 'laying' && !UNIT_DEFS[u.type].vehicle) this.effects.dust(fx, fy, 2, 0.22);
    else if (u.activity === 'sweeping') this.effects.sparks(fx, h + 0.15, fy, 3, [1.4, 0.9, 0.3], 1.2);
    else if (u.activity === 'laying') this.effects.emit({ x: x - Math.cos(u.facing) * 0.9, y: this.ground(x, y) + 0.25, z: y - Math.sin(u.facing) * 0.9, vy: 0.4, life: 0.4, size: 0.16, color: [1.0, 0.8, 0.2], shape: 4, add: 0.5 });
    else if (u.activity === 'gathering') this.effects.shatter(fx, h + 0.5, fy, 1, [[0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]].slice(Math.floor(Math.random() * 3)) as [number, number, number][], 0.09, 1.8);
    else if (u.activity === 'healing') {
      const t = u.target !== null ? this.visuals.get(u.target) : undefined;
      const hx = t?.x ?? fx;
      const hy = t?.y ?? fy;
      this.effects.emit({ x: hx + (Math.random() - 0.5) * 0.5, y: this.ground(hx, hy) + 0.7 + Math.random() * 0.5, z: hy, vy: 0.9, life: 0.8, size: 0.14, color: [0.5, 1.3, 0.5], add: 0.6, shape: 4 });
    } else this.effects.sparks(fx, h + 0.6, fy, 2, [1.4, 0.9, 0.3], 1.6);
  }

  private drawBuilding(b: BuildingState, dt: number, now: number, inView: (x: number, y: number, r: number) => boolean, emit: boolean): void {
    const { inst, m } = this;
    const own = b.faction === 'player' || b.faction === 'ally';
    if (!own) {
      const f = this.buildingFog(b);
      if (f !== FOG_VISIBLE) return; // drawn from memory instead
      const mem = this.memories.get(b.id);
      const damage = 1 - b.hp / b.maxHp;
      if (mem) mem.damage = damage;
      else this.memories.set(b.id, { type: b.type, faction: b.faction, x: b.x, y: b.y, damage, tx: b.tx, ty: b.ty, size: b.size, open: 0 });
    }
    if (!inView(b.x, b.y, b.size + 4)) return;
    const hurt = b.complete ? 1 - b.hp / b.maxHp : 0;
    const h = this.floorOf(b);
    const rot = b.type === 'barricade' ? this.barricadeRot(b) : 0;
    this.styleBuilding(b.type, b.faction, hurt);
    inst.flash = (now - b.lastHitTick < 3 && b.lastHitTick > 0 ? 0.12 : 0) + this.flashOf(b.id);
    inst.build = b.complete ? 1 : 0.06 + 0.94 * b.progress;
    inst.lamp = b.complete ? (hurt > 0.6 ? 0.4 + 0.6 * Math.abs(Math.sin(this.time * 17) * Math.sin(this.time * 5.3)) : 1) : 0;
    const since = (now - b.lastAttackTick) * TICK_SECONDS;
    inst.action = since >= 0 && since < 1 ? Math.exp(-since * 10) : 0;
    if (b.type === 'zapper' && b.complete) inst.lamp *= 0.75 + inst.action * 3 + 0.1 * Math.sin(this.time * 40);
    inst.aim = b.aim;
    inst.spin = b.type === 'workshop' ? ((b.queue.length || b.upgrading) && b.complete ? this.time * 3 : 0) : 0;
    if (b.type === 'sporecap' || b.type === 'heartcap') this.fungus(b, h, dt, inView, emit);
    this.buildings(b.type).push(composeMatrix(m, b.x, h, b.y, rot), inst);
    // Parts that upgrades bolted on, and the one going up right now.
    for (const id of b.upgrades) this.kit(id).push(m, inst);
    if (b.upgrading) {
      const kit = upgradeModel(b.upgrading.id);
      if (!kit.geometry.boundingBox) kit.geometry.computeBoundingBox();
      const floor = Math.max(0, kit.geometry.boundingBox!.min.y);
      inst.build = (floor + (kit.height - floor) * (0.05 + 0.95 * b.upgrading.progress)) / kit.height;
      inst.lamp = 0;
      this.kit(b.upgrading.id).push(m, inst);
      if (emit && Math.random() < 0.6) this.effects.sparks(b.x + (Math.random() - 0.5) * b.size * 0.6, h + kit.height * inst.build, b.y + (Math.random() - 0.5) * b.size * 0.6, 2, [1.4, 0.9, 0.3], 1.8);
    }
    if (b.type === 'tower') this.linkTower(b, h, hurt);
    if (!b.complete) {
      inst.reset();
      this.batch(`s:${b.size}`, () => new ModelBatch(scaffold(b.size), this.world, { capacity: 4 })).push(composeMatrix(m, b.x, h, b.y, 0), inst);
    } else if (emit && hurt > 0.4 && b.type !== 'barricade' && !isAntBuilding(b.type) && Math.random() < hurt * 0.9) {
      const r = b.size * 0.28;
      this.effects.smoke(b.x + (Math.random() - 0.5) * r, h + 0.9 + b.size * 0.2, b.y + (Math.random() - 0.5) * r, 0.35 + hurt * 0.5);
      if (hurt > 0.7) this.effects.emit({ x: b.x + (Math.random() - 0.5) * r * 2, y: h + 0.9, z: b.y + (Math.random() - 0.2) * r * 2, vy: 1.4, life: 0.5, size: 0.35, grow: -0.4, color: [1.8, 0.7, 0.12], add: 1, shape: 1 });
    }
  }

  private fungus(b: BuildingState, h: number, dt: number, inView: (x: number, y: number, r: number) => boolean, emit: boolean): void {
    const { inst } = this;
    if (b.type === 'heartcap') {
      // Two beats and a rest, faster when it is hurt or something is coming for it.
      const beat = heartbeat(this.time, 1 + (1 - b.hp / b.maxHp) * 0.8);
      inst.action = beat;
      inst.lamp = 0.35 + 1.1 * beat;
      if (emit && Math.random() < 0.5) this.spore(b.x, h + 4, b.y, 2.2, 0.8);
      return;
    }
    const open = this.blooms.get(b.id) ?? (b.shut ? 0 : 1);
    const next = open + ((b.shut ? 0 : 1) - open) * Math.min(1, dt * 2.6);
    this.blooms.set(b.id, next);
    const mem = this.memories.get(b.id);
    if (mem) mem.open = next;
    inst.action = next;
    inst.lamp = 0.45 + 0.5 * next + 0.15 * Math.sin(this.time * 1.7 + b.id);
    if (emit && inView(b.x, b.y, 3) && Math.random() < 0.3 + next * 0.6) this.spore(b.x, h + 2.2 - next * 0.6, b.y, 0.5 + next * 0.5, 1);
  }

  private kit(id: UpgradeId): ModelBatch {
    const model = upgradeModel(id);
    if (!model.geometry.boundingBox) model.geometry.computeBoundingBox();
    return this.batch(`k:${id}`, () => new ModelBatch(model, this.world, { capacity: 4 }));
  }

  /** Rails from a tower to every wall piece or tower next to it. */
  private linkTower(b: BuildingState, h: number, hurt: number): void {
    const { inst, m } = this;
    for (const [dx, dy, angle] of LINKS) {
      if (!this.wallAt(b.tx + dx, b.ty + dy)) continue;
      this.styleBuilding('tower', b.faction, hurt);
      inst.build = b.complete ? 1 : 0.06 + 0.94 * b.progress;
      this.batch('b:link', () => new ModelBatch(cachedModel('b:link', towerLink), this.world, { capacity: 8 })).push(composeMatrix(m, b.x, h, b.y, angle), inst);
    }
  }

  private drawPads(inView: (x: number, y: number, r: number) => boolean): void {
    const { inst, m } = this;
    for (const p of this.session.state.pads.values()) {
      if (!inView(p.x, p.y, p.radius)) continue;
      inst.reset();
      // Used up from the outside in, and blinking before it dries out.
      const worn = p.left / p.max;
      inst.opacity = 0.55 + 0.45 * worn;
      if (p.expires < 8) inst.opacity *= 0.7 + 0.3 * Math.sin(this.time * 7);
      const s = p.radius * (0.72 + 0.28 * worn);
      const batch = this.batch('fx:pad', () => new ModelBatch(cachedModel('fx:pad', stickerPad), this.world, { capacity: 8, castShadow: false }));
      batch.push(composeMatrix(m, p.x, this.ground(p.x, p.y) + 0.03, p.y, 0, 0, 0, s, 1, s), inst);
    }
  }

  /** Own mines and those of others that a Sweeper has found. */
  private drawMines(inView: (x: number, y: number, r: number) => boolean, emit: boolean): void {
    const { inst, m } = this;
    for (const p of this.session.state.mines.values()) {
      if ((p.faction !== 'player' && !p.known) || !inView(p.x, p.y, 1)) continue;
      const tint = FACTION_TINT[p.faction];
      inst.reset();
      inst.r = tint[0];
      inst.g = tint[1];
      inst.b = tint[2];
      inst.opacity = p.armed ? 1 : 0.6;
      if (p.faction !== 'player') inst.flash = 0.25 + 0.25 * Math.sin(this.time * 6 + p.id);
      const batch = this.batch('fx:mine', () => new ModelBatch(cachedModel('fx:mine', mineModel), this.world, { capacity: 8 }));
      batch.push(composeMatrix(m, p.x, this.ground(p.x, p.y) + 0.01, p.y, p.id * 1.3), inst);
      if (emit && p.armed && Math.sin(this.time * 2.4 + p.id) > 0.93) this.effects.emit({ x: p.x, y: this.ground(p.x, p.y) + 0.26, z: p.y, life: 0.3, size: 0.22, color: [2, 0.35, 0.2], add: 1 });
    }
  }

  /** Soil that heaves and cracks where a tunnel is about to open. */
  private drawDigs(inView: (x: number, y: number, r: number) => boolean, emit: boolean): void {
    const { inst, m } = this;
    const { state, terrain } = this.session;
    for (const d of state.digs) {
      if (!inView(d.x, d.y, 3) || fogAt(state, terrain.width, d.x, d.y) === FOG_HIDDEN) continue;
      inst.reset();
      const shake = 0.05 + 0.05 * d.progress;
      const s = 0.42 + 0.4 * d.progress;
      const batch = this.buildings('mound');
      batch.push(composeMatrix(m, d.x + Math.sin(this.time * 31) * shake, this.ground(d.x, d.y) - 0.12, d.y + Math.cos(this.time * 27) * shake, d.id, 0, 0, s, s * (0.3 + 0.55 * d.progress), s), inst);
      if (emit) {
        if (Math.random() < 0.35 + d.progress * 0.5) this.effects.shatter(d.x, this.ground(d.x, d.y) + 0.25, d.y, 2, SOIL, 0.13, 1.6 + d.progress * 1.8);
        if (Math.random() < 0.5) this.effects.dust(d.x, d.y, 2, 0.4);
      }
    }
  }

  /** Footprints on a slope rest on their lowest corner. */
  private floorOf(b: { x: number; y: number; size: number }): number {
    const r = b.size * 0.42;
    const g = this.ground;
    const c = g(b.x, b.y);
    const low = Math.min(g(b.x - r, b.y - r), g(b.x + r, b.y - r), g(b.x - r, b.y + r), g(b.x + r, b.y + r));
    return Math.max(low, c - 0.25);
  }

  private styleBuilding(type: BuildingType, faction: Faction, damage: number): void {
    const { inst } = this;
    inst.reset();
    const tint = FACTION_TINT[faction];
    if (!isAntBuilding(type)) {
      inst.r = tint[0];
      inst.g = tint[1];
      inst.b = tint[2];
    }
    inst.damage = Math.max(0, damage - 0.12) * 1.1;
  }

  private drawMemories(inView: (x: number, y: number, r: number) => boolean): void {
    const { state } = this.session;
    for (const [id, mem] of this.memories) {
      const f = this.buildingFog(mem);
      if (f === FOG_VISIBLE) {
        const b = state.buildings.get(id);
        if (!b || b.faction === 'player') this.memories.delete(id);
        continue; // the live building was drawn
      }
      if (!inView(mem.x, mem.y, mem.size + 4)) continue;
      this.styleBuilding(mem.type, mem.faction, mem.damage);
      this.inst.action = mem.open;
      this.buildings(mem.type).push(composeMatrix(this.m, mem.x, this.floorOf(mem), mem.y, 0), this.inst);
    }
  }

  private drawNode(n: NodeState, inView: (x: number, y: number, r: number) => boolean): void {
    const { inst, m } = this;
    if (!inView(n.x, n.y, 4)) return;
    const { state, terrain } = this.session;
    if (fogAt(state, terrain.width, n.x, n.y) < FOG_EXPLORED) return;
    inst.reset();
    inst.flash = this.flashOf(n.id);
    // Piles shrink as they are stripped.
    const left = Math.max(0, n.amount / n.maxAmount);
    const s = 0.62 + 0.38 * Math.sqrt(left);
    const model = this.batch(`n:${n.type}`, () => new ModelBatch(nodeModel(n.type), this.world, { capacity: 4 }));
    model.push(composeMatrix(m, n.x, this.ground(n.x, n.y) - 0.04, n.y, (n.id * 2.4) % 6.283, 0, 0, s, s * (0.7 + 0.3 * left), s), inst);
  }

  private drawCorpse(c: Corpse): boolean {
    const { inst, m } = this;
    const ant = isAntUnit(c.type);
    const vehicle = UNIT_DEFS[c.type].vehicle;
    const end = vehicle ? 5 : ant ? 4.2 : 3.6;
    if (c.t >= end) return false;
    inst.reset();
    inst.seed = c.seed;
    if (!ant) {
      const tint = FACTION_TINT[c.faction];
      const dark = vehicle ? 0.35 : 1;
      inst.r = tint[0] * dark;
      inst.g = tint[1] * dark;
      inst.b = tint[2] * dark;
    }
    inst.opacity = Math.min(1, (end - c.t) * 1.6);
    let pitch = 0;
    let roll = 0;
    let lift = 0;
    if (c.drop && c.t < FALL_TIME) {
      const k = c.t / FALL_TIME;
      inst.damage = vehicle ? 0.7 : 0;
      inst.spin = c.t * 14;
      this.units(c.type).push(composeMatrix(m, c.x, c.h + c.drop * (1 - k * k), c.y, c.facing + c.t * 5 * c.side, -0.5 * k, c.side * k * (vehicle ? 0.5 : 2.6)), inst);
      if (vehicle && Math.random() < 0.6) this.effects.smoke(c.x, c.h + c.drop * (1 - k * k) + 0.5, c.y, 0.5);
      return true;
    }
    if (c.drop) {
      // Touchdown: carry on as if it had died on the ground.
      c.facing += FALL_TIME * 5 * c.side;
      c.t = 0.2;
      c.drop = 0;
      if (vehicle) this.effects.impact('cannon', c.x, c.y, 1.4);
      this.effects.dust(c.x, c.y, vehicle ? 8 : 4, 0.4);
    }
    if (vehicle) {
      inst.damage = 1;
      roll = c.side * 0.14 * Math.min(1, c.t * 4);
      lift = -Math.max(0, c.t - 3.4) * 0.3;
      if (Math.random() < 0.12) this.effects.smoke(c.x, c.h + 0.8, c.y, 0.5);
    } else if (ant) {
      const t = Math.min(1, c.t * 3.2);
      const e = 1 - (1 - t) * (1 - t);
      roll = c.side * Math.PI * e;
      lift = Math.sin(t * Math.PI) * 0.45 + e * bellyUp(c.type);
      inst.walk = c.t < 1.6 ? 0.5 * (1 - c.t / 1.6) : 0;
      inst.walkPhase = c.t * 26;
      lift -= Math.max(0, c.t - 3.2) * 0.4;
    } else {
      const t = Math.min(1, c.t * 2.9);
      const bounce = c.t > 0.345 && c.t < 0.6 ? Math.sin(((c.t - 0.345) / 0.255) * Math.PI) * 0.07 : 0;
      pitch = c.side * (Math.PI / 2) * (t * t) - c.side * bounce;
      lift = 0.12 * t;
      // Then the plastic sags into a puddle.
      const melt = Math.max(0, Math.min(1, (c.t - 0.9) / 1.7));
      if (melt > 0) {
        this.units(c.type).push(composeMatrix(m, c.x, c.h + lift * (1 - melt) + 0.02, c.y, c.facing, pitch, 0, 1 + melt * 0.25, 1, 1 + melt * 0.25), inst);
        const s = 1 - melt * 0.86;
        // Squash along world up regardless of how the figure fell.
        const el = m.elements;
        el[1] *= s;
        el[5] *= s;
        el[9] *= s;
        const batch = this.units(c.type);
        batch.count--;
        batch.push(m, inst);
        return true;
      }
    }
    this.units(c.type, c.sky).push(composeMatrix(m, c.x, c.h + lift, c.y, c.facing, pitch, roll), inst);
    return true;
  }

  private drawRuin(r: Ruin): boolean {
    const { inst, m } = this;
    const size = BUILDING_DEFS[r.type].size;
    const end = 0.75 + size * 0.09;
    if (!r.burst && r.t > end * 0.45) {
      r.burst = true;
      const c = isAntBuilding(r.type) ? RUBBLE[r.type]! : [...(RUBBLE[r.type] ?? []), ...TOY_CHUNKS[r.faction].slice(0, 2)];
      this.effects.shatter(r.x, r.h + size * 0.25, r.y, 8 + size * 7, c, 0.2 + size * 0.045, 2.4 + size * 0.5);
      this.effects.dust(r.x, r.y, 8 + size * 4, 0.45 + size * 0.12, undefined, 1.6 + size * 0.7);
      for (let i = 0; i < size * 2; i++) this.effects.smoke(r.x + (Math.random() - 0.5) * size * 0.7, r.h + 0.5, r.y + (Math.random() - 0.5) * size * 0.7, 0.5 + size * 0.12);
    }
    if (r.t > end) return false;
    const t = r.t / end;
    this.styleBuilding(r.type, r.faction, 1);
    inst.opacity = Math.min(1, (1 - t) * 4);
    const sag = 1 - t * t * 0.9;
    this.buildings(r.type).push(composeMatrix(m, r.x + Math.sin(r.t * 60) * 0.04, r.h - t * 0.2, r.y, r.rot, r.tilt * t, r.tilt * t * 0.6, 1 + t * 0.12, sag, 1 + t * 0.12), inst);
    return true;
  }

  /** Light pools thrown by finished structures and, in the dark missions, by everybody's own small lamp. */
  lamps(base: readonly Lamp[], out: Lamp[], eerie: boolean): Lamp[] {
    out.length = 0;
    for (const l of base) out.push(l);
    if (eerie)
      for (const u of this.session.state.units.values()) {
        const v = this.visuals.get(u.id);
        if (!v || !v.shown) continue;
        if (u.type === 'antHollow') out.push({ x: v.x, y: v.y, radius: 2.4, color: '#4f9a3a', strength: v.down > 0.5 ? 0.3 : 0.6 });
        else if ((u.faction === 'player' || u.faction === 'ally') && !isAntUnit(u.type) && u.activity !== 'stranded') {
          const big = UNIT_DEFS[u.type].vehicle;
          const ahead = big ? 2.6 : 1.5;
          out.push({ x: v.x + Math.cos(v.facing) * ahead, y: v.y + Math.sin(v.facing) * ahead, radius: big ? 6 : 4, color: '#dbe4ff', strength: big ? 0.8 : 0.7 });
        }
      }
    for (const b of this.session.state.buildings.values()) {
      if (b.type === 'sporecap' && this.memories.has(b.id)) out.push({ x: b.x, y: b.y, radius: 6, color: '#58a840', strength: 0.4 + 0.35 * (this.blooms.get(b.id) ?? 0) });
      if (b.type === 'heartcap' && this.memories.has(b.id)) out.push({ x: b.x, y: b.y, radius: 9, color: '#e0432e', strength: 0.45 + 0.4 * heartbeat(this.time, 1 + (1 - b.hp / b.maxHp) * 0.8) });
      if (!b.complete || b.faction === 'ants' || (isRival(b.faction) && this.buildingFog(b) !== FOG_VISIBLE)) continue;
      switch (b.type) {
        case 'lightpost':
          out.push({ x: b.x, y: b.y, radius: 13, color: '#ffe2a6', strength: 0.95 });
          break;
        case 'hq':
          out.push({ x: b.x, y: b.y + 1.2, radius: 10, color: '#ffc98a', strength: 0.72 });
          break;
        case 'outpost':
          out.push({ x: b.x, y: b.y + 1, radius: 8, color: '#ffc98a', strength: 0.65 });
          break;
        case 'power':
          out.push({ x: b.x, y: b.y, radius: 5, color: '#7fd4ff', strength: 0.6 });
          break;
        case 'zapper':
          out.push({ x: b.x, y: b.y, radius: 6.5, color: b.upgrades.includes('skyZapper') ? '#7fe0ff' : '#9a7bff', strength: 0.7 });
          break;
        case 'barracks':
        case 'workshop':
        case 'depot':
          out.push({ x: b.x, y: b.y + 1.4, radius: 6.5, color: '#ffc98a', strength: 0.5 });
          break;
        case 'gunnest':
        case 'bunker':
          out.push({ x: b.x, y: b.y, radius: 4.5, color: '#ffc98a', strength: 0.4 });
          break;
        case 'tower':
          out.push({ x: b.x, y: b.y, radius: 7, color: '#ffe2a6', strength: 0.55 });
          break;
      }
    }
    return out;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
  }
}
