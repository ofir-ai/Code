import * as THREE from 'three';
import { BUILDING_DEFS, NODE_DEFS, UNIT_DEFS } from '../shared/catalog';
import type { GameEvent } from '../shared/events';
import type { GameSession } from '../shared/mission';
import type { Settings } from '../shared/save';
import { surfaceAt } from '../shared/terrain';
import { FOG_VISIBLE, type BuildingState, type EntityId, type UnitState } from '../shared/types';
import type { GameView, GameViewOptions } from '../shared/ui';
import { GameAudio, type SoundName } from './audio/audio';
import { buildingModel } from './gfx/cache';
import { Effects } from './gfx/effects';
import { EntityView, UNIT_HEIGHT } from './gfx/entities';
import { FogView, fogAt } from './gfx/fog';
import { GrassView } from './gfx/grass';
import { LampView, type Lamp } from './gfx/lamps';
import { Instance, ModelBatch, composeMatrix } from './gfx/material';
import { DECAL, OVERLAY, Overlays } from './gfx/overlays';
import { SceneryView, type ViewRect } from './gfx/scenery';
import { Stage } from './gfx/stage';
import { TerrainView, groundAt } from './gfx/terrain';
import { createWorldUniforms, type WorldUniforms } from './gfx/world';
import { Hud } from './hud/hud';
import { Actions, type Feedback } from './input/actions';
import { CameraRig, footprint } from './input/camera';
import { Controls } from './input/controls';
import { CURSORS } from './input/cursors';
import type { MarkerKind, Target } from './input/orders';
import { Selection, boxSelect, capsuleDistance, isMine, type Point, type ScreenBox } from './input/selection';

interface Marker {
  x: number;
  y: number;
  kind: MarkerKind | 'fail';
  t: number;
}

const MARKER_LIFE = 0.75;

/** Where the health bar of a building sits. */
export const buildingTop = (b: { type: BuildingState['type']; size: number }): number => Math.min(buildingModel(b.type).height, 1.1 + b.size * 0.52);

/** The live battlefield: owns the scene, the input and the HUD of one mission. */
export class BattleView implements GameView {
  private readonly root = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly world: WorldUniforms;
  private readonly stage: Stage;
  private readonly terrain: TerrainView;
  private grass: GrassView;
  private readonly scenery: SceneryView;
  private readonly fog: FogView;
  private readonly lamps: LampView;
  private readonly lampList: Lamp[] = [];
  private readonly effects: Effects;
  private readonly entities: EntityView;
  private readonly overlays: Overlays;
  private readonly ghosts = new Map<string, ModelBatch>();
  private readonly rig: CameraRig;
  private readonly selection = new Selection();
  private readonly actions: Actions;
  private readonly controls: Controls;
  private readonly hud: Hud;
  private readonly audio: GameAudio;
  private readonly markers: Marker[] = [];
  private settings: Settings;
  private width = 1;
  private height = 1;
  private frames = 0;
  private time = 0;
  private cursor = '';
  private alert: { x: number; y: number; time: number } | null = null;
  private readonly rect: ViewRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** Ground corners of the view: nw, ne, se, sw. Drawn on the minimap. */
  readonly corners: Point[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  private readonly resize: ResizeObserver;
  private readonly m = new THREE.Matrix4();
  private readonly inst = new Instance();
  private readonly p0: Point = { x: 0, y: 0 };
  private readonly p1: Point = { x: 0, y: 0 };
  private disposed = false;

  constructor(private readonly host: HTMLElement, readonly session: GameSession, private readonly options: GameViewOptions) {
    const { mission, terrain } = session;
    this.settings = { ...options.settings };
    const quality = this.settings.quality;
    this.root.className = 'bf-view';
    this.canvas.className = 'bf-canvas';
    this.root.append(this.canvas);
    host.append(this.root);

    this.world = createWorldUniforms(terrain.width, terrain.height);
    this.stage = new Stage(this.canvas, this.world, quality, mission.rules.lighting);
    const { scene, renderer } = this.stage;
    this.terrain = new TerrainView(mission.map, terrain, this.world, quality, renderer.capabilities.getMaxAnisotropy());
    this.grass = new GrassView(this.terrain, this.world, quality);
    this.scenery = new SceneryView(mission.map, terrain, this.world);
    this.fog = new FogView(terrain.width, terrain.height, this.world);
    this.lamps = new LampView(terrain.width, terrain.height, this.world);
    this.effects = new Effects(this.world, this.ground);
    this.entities = new EntityView(session, this.world, this.effects, this.ground);
    this.overlays = new Overlays(this.terrain.heights);
    scene.add(this.terrain.group, this.grass.group, this.scenery.group, this.entities.group, this.effects.group, this.overlays.group);

    this.rig = new CameraRig(this.stage.camera, terrain, this.ground, mission.start.camera);
    this.audio = new GameAudio(this.settings, mission.rules.lighting === 'night' || mission.rules.lighting === 'dusk');

    const feedback: Feedback = {
      marker: (x, y, kind) => this.markers.push({ x, y, kind, t: 0 }),
      flash: (id) => this.entities.flashes.set(id, 0.6),
      toast: (message, tone) => this.hud.toast(message, tone),
      sound: (name) => this.audio.play(name),
      ui: (event) => options.onUiEvent(event),
      lookAt: (x, y) => this.rig.lookAt(x, y),
    };
    this.actions = new Actions(session, this.selection, feedback);
    this.hud = new Hud(this.root, {
      session,
      selection: this.selection,
      actions: this.actions,
      rig: this.rig,
      entities: this.entities,
      corners: this.corners,
      renderer,
      settings: () => this.settings,
      project: (x, h, y, out) => this.rig.project(x, h, y, this.width, this.height, out),
      ground: this.ground,
      sound: (n) => this.audio.play(n),
      uiEvent: (e) => options.onUiEvent(e),
      pauseRequested: () => options.onPauseRequested(),
    });
    this.controls = new Controls({
      canvas: this.canvas,
      rig: this.rig,
      actions: this.actions,
      settings: () => this.settings,
      pick: (x, y) => this.pick(x, y),
      box: (b) => this.boxIds(b),
      sameType: (id) => this.sameType(id),
      ground: (x, y) => this.rig.pick((x / this.width) * 2 - 1, 1 - (y / this.height) * 2),
      setCursor: (c) => {
        if (c === this.cursor) return;
        this.cursor = c;
        this.canvas.style.cursor = CURSORS[c];
      },
      lastAlert: () => (this.alert && this.time - this.alert.time < 25 ? this.alert : null),
      home: () => this.home(),
      uiEvent: (e) => options.onUiEvent(e),
      pauseRequested: () => options.onPauseRequested(),
    });

    this.resize = new ResizeObserver(() => this.measure());
    this.resize.observe(host);
    this.measure();
    this.rig.lookAt(mission.start.camera.x, mission.start.camera.y, true);
    this.rig.update(1);
    this.fog.update(session.state, 1, true);
  }

  private readonly ground = (x: number, y: number): number => groundAt(this.session.terrain, x, y);

  private measure(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    if (w === this.width && h === this.height && this.frames) return;
    this.width = w;
    this.height = h;
    this.stage.resize(w, h);
  }

  private home(): Point | null {
    for (const b of this.session.state.buildings.values()) if (b.type === 'hq' && b.faction === 'player') return b;
    for (const u of this.session.state.units.values()) if (isMine(u)) return u;
    return null;
  }

  // -- Picking --------------------------------------------------------------

  private screenOf(x: number, h: number, y: number, out: Point): Point {
    return this.rig.project(x, this.ground(x, y) + h, y, this.width, this.height, out);
  }

  /** Pixels per tile at a ground position. */
  private scaleAt(x: number, y: number): number {
    const a = this.screenOf(x - 0.5, 0, y, this.p0).x;
    const b = this.screenOf(x + 0.5, 0, y, this.p1).x;
    return Math.abs(b - a);
  }

  private pick(px: number, py: number): Target {
    const { state } = this.session;
    let best: Target = null;
    let score = 1;
    for (const u of state.units.values()) {
      const v = this.entities.visuals.get(u.id);
      if (!v || !this.entities.unitVisible(u)) continue;
      const def = UNIT_DEFS[u.type];
      const foot = this.screenOf(v.x, 0.05, v.y, this.p0);
      if (Math.abs(foot.x - px) > 160 || Math.abs(foot.y - py) > 200) continue;
      const head = this.screenOf(v.x, UNIT_HEIGHT[u.type] * 0.8, v.y, this.p1);
      const d = capsuleDistance(px, py, foot, head);
      const tolerance = Math.max(15, this.scaleAt(v.x, v.y) * def.radius * 1.25);
      const s = d / tolerance - (isMine(u) ? 0.12 : 0);
      if (d <= tolerance && s < score) {
        score = s;
        best = u;
      }
    }
    if (best) return best;
    const nx = (px / this.width) * 2 - 1;
    const ny = 1 - (py / this.height) * 2;
    const at = this.rig.pick(nx, ny);
    // Leaning toward the camera: a point at height h appears h / tan(pitch) further north.
    const lean = 1 / Math.tan(-this.stage.camera.rotation.x);
    let depth = -Infinity;
    for (const b of state.buildings.values()) {
      if (!this.entities.buildingVisible(b)) continue;
      const top = buildingTop(b);
      for (let k = 0; k <= 3; k++) {
        const y = at.y + (k / 3) * top * lean;
        if (at.x > b.tx - 0.1 && at.x < b.tx + b.size + 0.1 && y > b.ty - 0.1 && y < b.ty + b.size + 0.1) {
          if (b.y > depth) {
            depth = b.y;
            best = b;
          }
          break;
        }
      }
    }
    for (const n of state.nodes.values()) {
      if (fogAt(state, this.session.terrain.width, n.x, n.y) === 0) continue;
      const r = NODE_DEFS[n.type].radius + 0.25;
      for (const h of [0, 0.6, 1.2]) {
        if (Math.hypot(at.x - n.x, at.y + h * lean - n.y) < r && n.y > depth) {
          depth = n.y;
          best = n;
          break;
        }
      }
    }
    return best;
  }

  private boxIds(box: ScreenBox): EntityId[] {
    return boxSelect(this.session.state, box, (e) => {
      const v = e.kind === 'unit' ? this.entities.visuals.get(e.id) : undefined;
      return this.screenOf(v?.x ?? e.x, 0.6, v?.y ?? e.y, { x: 0, y: 0 });
    });
  }

  private sameType(id: EntityId): EntityId[] {
    const { state } = this.session;
    const u = state.units.get(id);
    if (!u) return [];
    const out = [id];
    for (const o of state.units.values()) {
      if (o === u || o.type !== u.type || !isMine(o)) continue;
      const p = this.screenOf(o.x, 0.5, o.y, this.p0);
      if (p.x >= 0 && p.y >= 0 && p.x <= this.width && p.y <= this.height) out.push(o.id);
    }
    return out;
  }

  // -- Events ---------------------------------------------------------------

  private soundAt(name: SoundName, x: number, y: number, gain = 1): void {
    if (fogAt(this.session.state, this.session.terrain.width, x, y) === FOG_VISIBLE) this.audio.play(name, x, y, gain);
  }

  private onEvent(e: GameEvent): void {
    const { audio } = this;
    switch (e.type) {
      case 'objectiveAdded':
      case 'objectiveProgress':
      case 'objectiveCompleted':
      case 'objectiveFailed':
      case 'message':
      case 'ping':
      case 'outcome':
        break;
      default:
        this.entities.onEvent(e);
    }
    switch (e.type) {
      case 'shot':
        this.soundAt(e.shot, e.from.x, e.from.y, e.shot === 'bite' ? 0.5 : e.shot === 'rifle' ? 0.55 : e.shot === 'mg' ? 0.5 : 0.8);
        break;
      case 'impact':
        this.soundAt(e.shot === 'cannon' ? 'boom' : e.shot === 'lob' ? 'pop' : 'splat', e.x, e.y, 0.8);
        if (e.shot === 'cannon' && fogAt(this.session.state, this.session.terrain.width, e.x, e.y) === FOG_VISIBLE) this.rig.bump(0.1);
        break;
      case 'unitDied':
        if (e.faction === 'ants') this.soundAt('antDeath', e.x, e.y, 0.7);
        else if (UNIT_DEFS[e.unit].vehicle) this.soundAt('boom', e.x, e.y);
        else this.soundAt('toyDeath', e.x, e.y);
        break;
      case 'unitTrained':
        audio.play('trained', e.x, e.y, 0.9);
        break;
      case 'unitRescued':
        audio.play('rescue');
        break;
      case 'buildingCompleted':
        if (e.faction === 'player') audio.play('complete', e.x, e.y);
        break;
      case 'buildingDestroyed':
        this.soundAt('collapse', e.x, e.y);
        if (e.faction === 'player') {
          this.setAlert(e.x, e.y);
          this.rig.bump(0.35);
        }
        break;
      case 'resourceDelivered':
        if (e.resource !== 'food') audio.play('deliver', e.x, e.y, 0.55);
        break;
      case 'underAttack':
        this.setAlert(e.x, e.y);
        audio.play('alarm');
        break;
      case 'waveWarning':
        audio.play('horn');
        this.setAlert(e.x, e.y);
        break;
      case 'zoneCaptured':
        audio.play(e.owner === 'player' ? 'capture' : 'lost');
        break;
      case 'orderFailed':
        this.markers.push({ x: e.x, y: e.y, kind: 'fail', t: 0 });
        audio.play('error');
        break;
      case 'objectiveCompleted':
        audio.play('objective');
        break;
      case 'message':
        audio.play('message');
        break;
      case 'ping':
        if (e.moveCamera) this.rig.lookAt(e.x, e.y);
        this.setAlert(e.x, e.y);
        break;
      case 'outcome':
        audio.play(e.outcome === 'victory' ? 'victory' : 'defeat');
        break;
    }
  }

  private setAlert(x: number, y: number): void {
    this.alert = { x, y, time: this.time };
  }

  // -- Frame ----------------------------------------------------------------

  frame(realDt: number, alpha: number, events: readonly GameEvent[], paused: boolean): void {
    if (this.disposed) return;
    const dt = Math.min(0.1, Math.max(0, realDt));
    const { state } = this.session;
    this.frames++;
    this.time += dt;
    if (!this.width || this.frames % 30 === 0) this.measure();
    for (const e of events) this.onEvent(e);
    const over = this.session.runtime.outcome !== 'playing';
    this.controls.setEnabled(!paused);
    this.selection.prune(state);
    this.controls.update(dt);
    this.rig.update(dt);
    this.updateRect();

    const live = paused ? 0 : dt;
    this.world.uTime.value += live;
    this.fog.update(state, dt);
    this.terrain.setWater(state.waterLevel, live);
    if (this.frames % 12 === 1) this.updateSlow();
    this.entities.update(live, alpha, this.rect);
    this.crushGrass();
    this.grass.update(this.rect.x0, this.rect.y0, this.rect.x1, this.rect.y1);
    this.scenery.update(this.rect, this.world.uTime.value, dt, this.entities.watch, this.entities.watchCount);
    this.effects.update(live);
    this.drawOverlays(dt, over);
    this.stage.render();
    this.audio.listen(this.rig.x, this.rig.y, this.rig.span);
    this.audio.update(dt, paused);
    if (!paused) this.workSounds();
    this.hud.update(dt, paused, events, this.controls.band, this.controls.mouse);
  }

  private updateRect(): void {
    const c = this.corners;
    const top = 1;
    [[-1, top], [1, top], [1, -1], [-1, -1]].forEach(([nx, ny], i) => {
      const p = this.rig.pick(nx, ny);
      c[i].x = p.x;
      c[i].y = p.y;
    });
    const r = this.rect;
    r.x0 = Math.min(c[0].x, c[3].x) - 2;
    r.x1 = Math.max(c[1].x, c[2].x) + 2;
    r.y0 = Math.min(c[0].y, c[1].y) - 2;
    // Tall things just south of the view still reach into it.
    r.y1 = Math.max(c[2].y, c[3].y) + 3;
    const cx = (r.x0 + r.x1) / 2;
    const cy = (r.y0 + r.y1) / 2;
    this.stage.fitShadow(cx, this.ground(this.rig.x, this.rig.y), cy, Math.hypot(r.x1 - r.x0, r.y1 - r.y0) * 0.5);
  }

  private updateSlow(): void {
    const { state, terrain } = this.session;
    const bare = new Set<number>();
    const mark = (x: number, y: number) => {
      if (x >= 0 && y >= 0 && x < terrain.width && y < terrain.height) bare.add(y * terrain.width + x);
    };
    for (const b of state.buildings.values()) for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) mark(b.tx + i, b.ty + j);
    for (const n of state.nodes.values()) {
      const r = n.radius;
      for (let j = Math.floor(n.y - r); j <= n.y + r; j++) for (let i = Math.floor(n.x - r); i <= n.x + r; i++) if (Math.hypot(i + 0.5 - n.x, j + 0.5 - n.y) < r) mark(i, j);
    }
    this.grass.setCleared(bare);
    this.lamps.set(this.entities.lamps(this.scenery.lamps, this.lampList));
  }

  private crushGrass(): void {
    this.grass.beginCrush();
    const { watch, watchCount } = this.entities;
    for (let i = 0; i < watchCount; i += 2) if (surfaceAt(this.session.terrain, watch[i], watch[i + 1]) === 'tallgrass') this.grass.crush(watch[i], watch[i + 1]);
  }

  /** Soft repeated noises from workers near the camera. */
  private workSounds(): void {
    if (this.frames % 9) return;
    for (const u of this.session.state.units.values()) {
      if (u.type !== 'worker' || (u.activity !== 'building' && u.activity !== 'repairing' && u.activity !== 'gathering')) continue;
      if ((u.id * 7 + this.frames) % 3) continue;
      if (Math.hypot(u.x - this.rig.x, u.y - this.rig.y) > this.rig.span * 0.6) continue;
      this.audio.play(u.activity === 'gathering' ? 'scrape' : 'hammer', u.x, u.y, 0.35);
      return;
    }
  }

  private drawOverlays(dt: number, over: boolean): void {
    const { overlays: o, session, entities, selection } = this;
    const { state } = session;
    const blob = this.settings.quality === 'low' ? 0.5 : 0.26;
    const always = this.settings.healthBars === 'always';
    const hover = this.controls.hover;
    const black = [0.02, 0.03, 0.01] as const;
    const shift = false;

    for (const u of state.units.values()) {
      const v = entities.visuals.get(u.id);
      if (!v || v.opacity < 0.05 || v.x < this.rect.x0 - 2 || v.x > this.rect.x1 + 2 || v.y < this.rect.y0 - 2 || v.y > this.rect.y1 + 2) continue;
      const def = UNIT_DEFS[u.type];
      o.decal(DECAL.blob, v.x, v.y, def.radius * 1.7, black, blob * v.opacity);
      if (!v.shown) continue;
      const chosen = selection.has(u.id);
      const color = u.faction === 'player' ? OVERLAY.select : u.faction === 'ally' ? OVERLAY.ally : u.faction === 'ants' ? OVERLAY.attack : OVERLAY.neutral;
      if (chosen) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.24, color, 1, 0, 0.05);
      else if (hover === u) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.24, color, 0.55, 0, 0.035);
      this.tagUnit(u, v.x, v.h, v.y, chosen, hover === u, always);
    }
    for (const b of state.buildings.values()) this.tagBuilding(b, selection.has(b.id), hover === b, always);
    for (const n of state.nodes.values()) {
      const chosen = selection.has(n.id);
      if (chosen || hover === n) o.decal(DECAL.ring, n.x, n.y, n.radius + 0.3, OVERLAY.gather, chosen ? 1 : 0.6, 0, 0.05);
    }

    this.drawOrders(shift);
    this.drawPlacement();

    for (const z of state.zones.values()) {
      if (!z.visible) continue;
      const own = z.owner === 'player' ? OVERLAY.move : z.owner === 'ants' ? OVERLAY.ants : OVERLAY.neutral;
      if (z.capturable) {
        const c = z.control > 0 ? OVERLAY.move : z.control < 0 ? OVERLAY.ants : OVERLAY.neutral;
        const pulse = z.contested ? 0.6 + 0.4 * Math.sin(this.time * 9) : 1;
        o.decal(DECAL.capture, z.x, z.y, z.radius, Math.abs(z.control) > 0.02 ? c : own, 0.9 * pulse, Math.abs(z.control), 0.08);
      } else o.decal(DECAL.dashed, z.x, z.y, z.radius, OVERLAY.objective, 0.7, 28, 0.06);
    }
    if (!over)
      for (const ob of session.runtime.objectives) {
        if (ob.status !== 'active') continue;
        for (const p of ob.markers) {
          o.decal(DECAL.pulse, p.x, p.y, 1.7, OVERLAY.objective, 0.85, 0, 0.05);
          o.beacons.push(p.x, this.ground(p.x, p.y), p.y, 0.55, 7);
        }
      }

    let n = 0;
    for (const k of this.markers) {
      k.t += dt;
      if (k.t >= MARKER_LIFE) continue;
      this.markers[n++] = k;
      const t = k.t / MARKER_LIFE;
      if (k.kind === 'fail') o.decal(DECAL.cross, k.x, k.y, 0.55, OVERLAY.attack, 1, t);
      else o.decal(DECAL.chevrons, k.x, k.y, k.kind === 'move' ? 0.75 : 1.15, OVERLAY[k.kind], 1, t);
    }
    this.markers.length = n;
    o.end(dt, this.width, this.height);
  }

  private tagUnit(u: UnitState, x: number, ground: number, y: number, chosen: boolean, hovered: boolean, always: boolean): void {
    const { tags } = this.overlays;
    const h = ground + UNIT_HEIGHT[u.type] + 0.32;
    const f = u.hp / u.maxHp;
    const k = Math.max(0.75, Math.min(1.35, 28 / this.rig.span));
    if (chosen || hovered || always || f < 0.999) {
      const c = u.faction === 'ants' ? OVERLAY.ants : f > 0.6 ? OVERLAY.move : f > 0.3 ? OVERLAY.gather : OVERLAY.attack;
      tags.bar(x, h, y, (UNIT_DEFS[u.type].radius > 0.6 ? 46 : 30) * k, f, c, Math.round(5 * k) + 1);
    }
    if (u.activity === 'stranded') tags.glyph(x, h, y, 24 * k, 'help', 0, 17 * k + Math.sin(this.time * 4) * 2);
    if (u.faction !== 'player') return;
    let ox = -(UNIT_DEFS[u.type].radius > 0.6 ? 32 : 24) * k;
    const group = this.selection.groupOf(u.id);
    if (group && (chosen || hovered)) {
      tags.glyph(x, h, y, 14 * k, String(group) as '1', ox);
      ox -= 14 * k;
    }
    if (chosen && u.concealed) tags.glyph(x, h, y, 15 * k, 'hidden', ox);
    else if (chosen && u.inCover) tags.glyph(x, h, y, 15 * k, 'cover', ox);
    if (u.type === 'worker' && u.activity === 'idle' && !u.orders.length && !chosen) tags.glyph(x, h, y, 17 * k, 'idle', 0, 13 * k);
  }

  private tagBuilding(b: BuildingState, chosen: boolean, hovered: boolean, always: boolean): void {
    const { overlays: o } = this;
    if (!this.entities.buildingVisible(b)) return;
    const own = b.faction === 'player';
    const c = own ? OVERLAY.select : b.faction === 'ants' ? OVERLAY.attack : OVERLAY.ally;
    if (chosen || hovered) o.decal(DECAL.corners, b.x, b.y, b.size / 2 + 0.22, c, chosen ? 1 : 0.6);
    if (chosen) {
      const w = BUILDING_DEFS[b.type].weapon;
      if (w && own) o.decal(DECAL.dashed, b.x, b.y, w.range, OVERLAY.attack, 0.55, 40, 0.05);
      if (own && b.rally) {
        o.line(b.x, b.y, b.rally.x, b.rally.y, OVERLAY.move, 0.75);
        o.decal(DECAL.pulse, b.rally.x, b.rally.y, 0.8, b.rally.target !== null ? OVERLAY.gather : OVERLAY.move, 0.9, 0, 0.05);
      }
    }
    if (b.faction === 'ants' && !this.entities.memories.has(b.id)) return;
    const h = this.ground(b.x, b.y) + buildingTop(b) + 0.25;
    const f = b.hp / b.maxHp;
    const w = 26 + b.size * 14;
    if (!b.complete) {
      o.tags.bar(b.x, h, b.y, w, b.progress, OVERLAY.build, 7);
      return;
    }
    if (chosen || hovered || (always && b.type !== 'barricade') || f < 0.999) o.tags.bar(b.x, h, b.y, w, f, b.faction === 'ants' ? OVERLAY.ants : f > 0.6 ? OVERLAY.move : f > 0.3 ? OVERLAY.gather : OVERLAY.attack, 7);
    if (own && b.queue.length) o.tags.bar(b.x, h, b.y, w, b.queue[0].progress, b.queue[0].blocked ? OVERLAY.attack : OVERLAY.gather, 5, -8);
  }

  private drawOrders(force: boolean): void {
    const { state } = this.session;
    let shown = 0;
    for (const id of this.selection.ids) {
      const u = state.units.get(id);
      if (!u || !isMine(u) || !u.orders.length) continue;
      if (u.orders.length < 2 && !force && u.orders[0].kind !== 'patrol') continue;
      if (++shown > 6) break;
      const v = this.entities.visuals.get(id);
      let x = v?.x ?? u.x;
      let y = v?.y ?? u.y;
      for (const q of u.orders) {
        const t = q.target !== undefined ? (state.units.get(q.target) ?? state.buildings.get(q.target) ?? state.nodes.get(q.target)) : undefined;
        const nx = t?.x ?? q.x;
        const ny = t?.y ?? q.y;
        if (nx === undefined || ny === undefined) continue;
        const c = q.kind === 'attack' || q.kind === 'attackMove' ? OVERLAY.attack : q.kind === 'gather' || q.kind === 'return' ? OVERLAY.gather : q.kind === 'build' || q.kind === 'repair' ? OVERLAY.build : OVERLAY.move;
        this.overlays.line(x, y, nx, ny, c, 0.75);
        this.overlays.decal(DECAL.ring, nx, ny, 0.26, c, 0.9, 0, 0.05);
        x = nx;
        y = ny;
      }
    }
  }

  private drawPlacement(): void {
    const { mode } = this.actions;
    for (const b of this.ghosts.values()) b.begin();
    if (mode.kind === 'place') {
      const def = BUILDING_DEFS[mode.building];
      const at = this.rig.pick((this.controls.mouse.x / this.width) * 2 - 1, 1 - (this.controls.mouse.y / this.height) * 2);
      const spots = this.actions.ghostSpots(at.x, at.y);
      let batch = this.ghosts.get(mode.building);
      if (!batch) {
        batch = new ModelBatch(buildingModel(mode.building), this.world, { transparent: true, castShadow: false, receiveShadow: false, renderOrder: 8, capacity: 4 });
        this.ghosts.set(mode.building, batch);
        this.stage.scene.add(batch.group);
        batch.begin();
      }
      let reason: string | null = null;
      let allOk = true;
      const horizontal = spots.length < 2 || spots[0].ty === spots[1].ty;
      for (const s of spots) {
        const check = this.session.sim.checkPlacement(mode.building, s.tx, s.ty);
        if (!check.ok) {
          allOk = false;
          reason ??= check.message ?? 'It cannot go there.';
        }
        for (let j = 0; j < def.size; j++)
          for (let i = 0; i < def.size; i++) this.overlays.decal(DECAL.tile, s.tx + i + 0.5, s.ty + j + 0.5, 0.5, check.tiles[j * def.size + i] && (check.ok || check.tiles.some((t) => !t)) ? OVERLAY.move : OVERLAY.attack, 0.85);
        const inst = this.inst.reset();
        inst.r = check.ok ? 0.35 : 0.9;
        inst.g = check.ok ? 0.62 : 0.2;
        inst.b = check.ok ? 0.18 : 0.12;
        inst.opacity = 0.62;
        inst.lamp = 0;
        const x = s.tx + def.size / 2;
        const y = s.ty + def.size / 2;
        batch.push(composeMatrix(this.m, x, this.ground(x, y) + 0.03, y, horizontal ? 0 : Math.PI / 2), inst);
      }
      (batch.material.userData.uniforms as { uGhost: { value: THREE.Color } }).uGhost.value.setRGB(allOk ? 0.02 : 0.24, allOk ? 0.1 : 0.0, 0);
      const first = spots[0];
      if (first && (def.weapon || def.vision > 11)) {
        const r = def.weapon?.range ?? def.vision;
        this.overlays.decal(DECAL.dashed, first.tx + def.size / 2, first.ty + def.size / 2, r, def.weapon ? OVERLAY.attack : OVERLAY.gather, 0.6, 44, 0.05);
      }
      this.hud.placement(this.controls.mouse, allOk, reason, spots.length);
    } else this.hud.placement(null, true, null, 0);
    for (const b of this.ghosts.values()) b.end();
  }

  // -- GameView -------------------------------------------------------------

  applySettings(settings: Settings): void {
    const quality = settings.quality !== this.settings.quality;
    this.settings = { ...settings };
    this.audio.setVolumes(this.settings);
    if (!quality) return;
    this.stage.setQuality(settings.quality);
    this.stage.resize(this.width, this.height);
    this.grass.dispose();
    this.grass = new GrassView(this.terrain, this.world, settings.quality);
    this.stage.scene.add(this.grass.group);
    this.updateSlow();
  }

  /** Test hook: ground position to CSS pixels. */
  worldToScreen(x: number, y: number): Point {
    return this.screenOf(x, 0, y, { x: 0, y: 0 });
  }

  /** Test hook: jump the camera. */
  lookAt(x: number, y: number): void {
    this.rig.lookAt(x, y, true);
    this.rig.update(1);
  }

  /** Test hook: what the player has selected. */
  get selectedIds(): readonly EntityId[] {
    return this.selection.ids;
  }

  /** Renderer statistics for the performance check. */
  get stats(): { calls: number; triangles: number; geometries: number; textures: number; programs: number } {
    const i = this.stage.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resize.disconnect();
    this.controls.dispose();
    this.hud.dispose();
    this.audio.dispose();
    for (const b of this.ghosts.values()) b.dispose();
    this.overlays.dispose();
    this.effects.dispose();
    this.entities.dispose();
    this.fog.dispose();
    this.lamps.dispose();
    this.grass.dispose();
    this.scenery.dispose();
    this.terrain.dispose();
    this.stage.dispose();
    this.root.remove();
  }
}

/** Ground tiles visible at a given zoom; re-exported for the minimap tests. */
export { footprint };
