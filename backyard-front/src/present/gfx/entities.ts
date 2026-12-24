import * as THREE from 'three';
import { BUILDING_DEFS, UNIT_DEFS, isAntBuilding, isAntUnit } from '../../shared/catalog';
import type { SimEvent } from '../../shared/events';
import type { GameSession } from '../../shared/mission';
import { FOG_EXPLORED, FOG_HIDDEN, FOG_VISIBLE, TICK_SECONDS, type BuildingState, type BuildingType, type EntityId, type Faction, type NodeState, type UnitState, type UnitType } from '../../shared/types';
import { buildingModel, nodeModel, scaffold, unitModel } from './cache';
import type { Effects } from './effects';
import { fogAt } from './fog';
import type { Lamp } from './lamps';
import { Instance, ModelBatch, composeMatrix } from './material';
import { FACTION_TINT } from './palette';
import type { ViewRect } from './scenery';
import type { WorldUniforms } from './world';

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
};

/** Height of a hit on this unit, and where its health bar sits. */
export const UNIT_HEIGHT: Record<UnitType, number> = {
  worker: 1.65, trooper: 1.6, scout: 1.6, medic: 1.65, lobber: 1.9, sprayer: 1.65, tank: 1.7, truck: 1.5,
  antWorker: 0.75, antScout: 0.9, antSoldier: 0.95, antSpitter: 1.0, antMajor: 1.6,
};

interface UnitVisual {
  x: number;
  y: number;
  h: number;
  facing: number;
  phase: number;
  walk: number;
  spin: number;
  opacity: number;
  /** Frame stamp, to drop units that vanished. */
  seen: number;
  shown: boolean;
  seed: number;
  lastHit: number;
  flash: number;
  bank: number;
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
interface Memory {
  type: BuildingType;
  faction: Faction;
  x: number;
  y: number;
  damage: number;
  tx: number;
  ty: number;
  size: number;
}

const TOY_CHUNKS: Record<Faction, readonly (readonly [number, number, number])[]> = {
  player: [[0.2, 0.32, 0.045], [0.13, 0.21, 0.03], [0.28, 0.4, 0.08]],
  ally: [[0.69, 0.48, 0.18], [0.5, 0.34, 0.12]],
  neutral: [[0.38, 0.4, 0.36]],
  ants: [[0.16, 0.03, 0.015], [0.07, 0.015, 0.01]],
};
const RUBBLE: Partial<Record<BuildingType, readonly (readonly [number, number, number])[]>> = {
  hq: [[0.48, 0.25, 0.09], [0.2, 0.32, 0.045], [0.3, 0.15, 0.05]],
  depot: [[0.75, 0.52, 0.25], [0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]],
  barracks: [[0.2, 0.32, 0.045], [0.57, 0.32, 0.1]],
  power: [[0.02, 0.02, 0.02], [0.55, 0.17, 0.04], [0.2, 0.32, 0.045]],
  workshop: [[0.48, 0.04, 0.02], [0.4, 0.45, 0.47], [0.8, 0.45, 0.02]],
  barricade: [[0.75, 0.52, 0.25], [0.57, 0.32, 0.1]],
  nest: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  burrow: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
  mound: [[0.25, 0.115, 0.04], [0.33, 0.17, 0.07]],
};

const ACTIVE_WORK = new Set(['gathering', 'building', 'repairing', 'healing']);

export const lerpAngle = (a: number, b: number, t: number): number => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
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
  private readonly batches = new Map<string, ModelBatch>();
  private readonly corpses: Corpse[] = [];
  private readonly ruins: Ruin[] = [];
  private readonly inst = new Instance();
  private readonly m = new THREE.Matrix4();
  private frame = 0;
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

  private units(t: UnitType): ModelBatch {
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
    const { state, terrain } = this.session;
    let best = FOG_HIDDEN;
    for (const [i, j] of [[0, 0], [b.size - 1, 0], [0, b.size - 1], [b.size - 1, b.size - 1], [b.size >> 1, b.size >> 1]]) best = Math.max(best, fogAt(state, terrain.width, b.tx + i, b.ty + j));
    return best;
  }

  buildingVisible(b: BuildingState): boolean {
    return b.faction === 'player' || b.faction === 'ally' || this.memories.has(b.id) || this.buildingFog(b) === FOG_VISIBLE;
  }

  /** Barricades line up with their neighbours. */
  private barricadeRot(b: BuildingState): number {
    let ns = 0;
    let ew = 0;
    for (const o of this.session.state.buildings.values()) {
      if (o.type !== 'barricade' || o === b) continue;
      const dx = Math.abs(o.tx - b.tx);
      const dy = Math.abs(o.ty - b.ty);
      if (dx + dy === 1) dx ? ew++ : ns++;
    }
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
        if (!own && !seen(e.x, e.y)) return;
        const vehicle = UNIT_DEFS[e.unit].vehicle;
        const h = this.ground(e.x, e.y);
        this.corpses.push({ type: e.unit, faction: e.faction, x: v?.x ?? e.x, y: v?.y ?? e.y, h, facing: v?.facing ?? e.facing, t: 0, seed: v?.seed ?? 0, side: Math.random() < 0.5 ? -1 : 1 });
        if (this.corpses.length > 70) this.corpses.shift();
        if (vehicle) {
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
        this.effects.shatter(e.x, this.ground(e.x, e.y) + 0.7, e.y, 3, e.resource === 'power' ? [[0.55, 0.17, 0.04]] : [[0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]], 0.16, 1.6);
        break;
    }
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
    const [fwd, up] = (type && MUZZLE[type]) ?? [0.5, 0.6];
    const t = e.target !== null ? state.units.get(e.target) : undefined;
    const tb = e.target !== null && !t ? state.buildings.get(e.target) : undefined;
    const tx = (t && this.visuals.get(t.id)?.x) ?? e.to.x;
    const ty = (t && this.visuals.get(t.id)?.y) ?? e.to.y;
    const th = this.ground(tx, ty) + (t ? UNIT_HEIGHT[t.type] * 0.5 : tb ? 0.7 : 0.15);
    this.effects.shot(e.shot, x + Math.cos(a) * fwd, this.ground(x, y) + up, y + Math.sin(a) * fwd, tx, th, ty, e.travel);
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
    if (!v) {
      v = { x, y, h: this.ground(x, y), facing, phase: (u.id * 1.7) % 6, walk: 0, spin: 0, opacity: visible ? 1 : 0, seen: 0, shown: visible, seed: ((u.id * 0.618) % 1), lastHit: u.lastHitTick, flash: 0, bank: 0 };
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
    v.h += (this.ground(x, y) - v.h) * Math.min(1, dt * 14);
    v.walk += (Math.min(1, speed / def.speed) - v.walk) * Math.min(1, dt * 9);
    v.opacity += ((visible ? 1 : 0) - v.opacity) * Math.min(1, dt * 9);
    if (visible && v.opacity > 0.98) v.opacity = 1;
    if (u.lastHitTick !== v.lastHit) {
      v.lastHit = u.lastHitTick;
      if (u.lastHitTick > 0) v.flash = 1;
    }
    v.flash = Math.max(0, v.flash - dt * 6);
    if (!inView(x, y, 3) || v.opacity < 0.02) return;
    if ((u.faction !== 'ants' && u.faction !== 'neutral') || visible) {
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
    } else if (def.vehicle) {
      v.spin -= (moved / 0.24) * Math.sign(speed || 1);
      hop = v.walk * Math.sin(t * 21) * 0.012;
      pitch = u.type === 'tank' ? recoil * 0.05 : 0;
      inst.action = recoil;
      if (emit && v.walk > 0.5 && Math.random() < 0.5) this.effects.dust(x - Math.cos(facing) * 0.9, y - Math.sin(facing) * 0.9, 1, 0.24);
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
    if (u.activity === 'stranded') {
      hop = Math.max(0, Math.sin(t * 3.4)) * 0.06;
      roll = Math.sin(t * 3.4) * 0.05;
    }
    inst.walk = v.walk;
    inst.walkPhase = v.phase;
    inst.spin = v.spin;
    inst.aim = u.type === 'tank' ? lerpAngle(0, u.aim - facing, 1) : 0;
    const slope = def.vehicle || ant ? this.slopeAlong(x, y, facing) : 0;
    this.units(u.type).push(composeMatrix(m, px, v.h + hop, py, facing, pitch + slope, roll), inst);

    const hurt = u.hp / u.maxHp;
    if (emit && def.vehicle && hurt < 0.45 && Math.random() < 0.6) this.effects.smoke(x, v.h + 0.9, y, 0.35);
  }

  private slopeAlong(x: number, y: number, facing: number): number {
    const c = Math.cos(facing) * 0.6;
    const s = Math.sin(facing) * 0.6;
    return Math.atan2(this.ground(x + c, y + s) - this.ground(x - c, y - s), 1.2);
  }

  private workEffect(u: UnitState, x: number, y: number): void {
    const fx = x + Math.cos(u.facing) * 0.7;
    const fy = y + Math.sin(u.facing) * 0.7;
    const h = this.ground(fx, fy);
    if (u.activity === 'gathering') this.effects.shatter(fx, h + 0.5, fy, 1, [[0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52]].slice(Math.floor(Math.random() * 3)) as [number, number, number][], 0.09, 1.8);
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
      else this.memories.set(b.id, { type: b.type, faction: b.faction, x: b.x, y: b.y, damage, tx: b.tx, ty: b.ty, size: b.size });
    }
    if (!inView(b.x, b.y, b.size + 4)) return;
    void dt;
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
    inst.spin = b.type === 'workshop' ? (b.queue.length && b.complete ? this.time * 3 : 0) : 0;
    this.buildings(b.type).push(composeMatrix(m, b.x, h, b.y, rot), inst);
    if (!b.complete) {
      inst.reset();
      this.batch(`s:${b.size}`, () => new ModelBatch(scaffold(b.size), this.world, { capacity: 4 })).push(composeMatrix(m, b.x, h, b.y, 0), inst);
    } else if (emit && hurt > 0.4 && b.type !== 'barricade' && b.type !== 'mound' && Math.random() < hurt * 0.9) {
      const r = b.size * 0.28;
      this.effects.smoke(b.x + (Math.random() - 0.5) * r, h + 0.9 + b.size * 0.2, b.y + (Math.random() - 0.5) * r, 0.35 + hurt * 0.5);
      if (hurt > 0.7) this.effects.emit({ x: b.x + (Math.random() - 0.5) * r * 2, y: h + 0.9, z: b.y + (Math.random() - 0.2) * r * 2, vy: 1.4, life: 0.5, size: 0.35, grow: -0.4, color: [1.8, 0.7, 0.12], add: 1, shape: 1 });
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
    if (vehicle) {
      inst.damage = 1;
      roll = c.side * 0.14 * Math.min(1, c.t * 4);
      lift = -Math.max(0, c.t - 3.4) * 0.3;
      if (Math.random() < 0.12) this.effects.smoke(c.x, c.h + 0.8, c.y, 0.5);
    } else if (ant) {
      const t = Math.min(1, c.t * 3.2);
      const e = 1 - (1 - t) * (1 - t);
      roll = c.side * Math.PI * e;
      lift = Math.sin(t * Math.PI) * 0.45 + e * (c.type === 'antMajor' ? 1.0 : 0.55);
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
    this.units(c.type).push(composeMatrix(m, c.x, c.h + lift, c.y, c.facing, pitch, roll), inst);
    return true;
  }

  private drawRuin(r: Ruin): boolean {
    const { inst, m } = this;
    const size = BUILDING_DEFS[r.type].size;
    const end = 0.75 + size * 0.09;
    if (!r.burst && r.t > end * 0.45) {
      r.burst = true;
      const c = RUBBLE[r.type] ?? TOY_CHUNKS[r.faction];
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

  /** Light pools thrown by finished structures. */
  lamps(base: readonly Lamp[], out: Lamp[]): Lamp[] {
    out.length = 0;
    for (const l of base) out.push(l);
    for (const b of this.session.state.buildings.values()) {
      if (!b.complete || b.faction === 'ants') continue;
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
          out.push({ x: b.x, y: b.y, radius: 6.5, color: '#9a7bff', strength: 0.7 });
          break;
        case 'barracks':
        case 'workshop':
        case 'depot':
          out.push({ x: b.x, y: b.y + 1.4, radius: 6.5, color: '#ffc98a', strength: 0.5 });
          break;
        case 'gunnest':
          out.push({ x: b.x, y: b.y, radius: 4.5, color: '#ffc98a', strength: 0.4 });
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
