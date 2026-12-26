import * as THREE from 'three';
import { FieldAudio } from '../audio/field';
import { BUILDING_DEFS, LIGHT_RADIUS, MINE, NODE_DEFS, SUPPORT_DEFS, UNIT_DEFS, buildingWeapon } from '../shared/catalog';
import type { GameEvent } from '../shared/events';
import type { GameSession } from '../shared/mission';
import { device, onDeviceChange } from '../shared/device';
import type { Settings } from '../shared/save';
import { surfaceAt } from '../shared/terrain';
import { FOG_VISIBLE, type BuildingState, type EntityId, type UnitState } from '../shared/types';
import type { ViewState } from '../shared/play';
import type { GameView, GameViewOptions } from '../shared/ui';
import { buildingModel } from './gfx/cache';
import { CallView } from './gfx/calls';
import { CritterView } from './gfx/critters';
import { Effects } from './gfx/effects';
import { EntityView, UNIT_HEIGHT } from './gfx/entities';
import { EyesView } from './gfx/eyes';
import { FogView } from './gfx/fog';
import { GrassView } from './gfx/grass';
import { HazardView } from './gfx/hazards';
import { LampView, type Lamp } from './gfx/lamps';
import { Instance, ModelBatch, composeMatrix } from './gfx/material';
import { DECAL, OVERLAY, Overlays } from './gfx/overlays';
import { SceneryView, type ViewRect } from './gfx/scenery';
import { Stage } from './gfx/stage';
import { TerrainView, groundAt } from './gfx/terrain';
import { createWorldUniforms, type WorldUniforms } from './gfx/world';
import { Hud } from './hud/hud';
import { Actions, type Feedback } from './input/actions';
import { CameraRig, ZOOM, footprint, pitchFor, touchZoom } from './input/camera';
import { Controls } from './input/controls';
import { Touch } from './input/touch';
import { CURSORS } from './input/cursors';
import type { MarkerKind, Target } from './input/orders';
import { fogAt } from './sightings';
import { Selection, boxSelect, capsuleDistance, isEnemy, isIdleWorker, isMine, type Point, type ScreenBox } from './input/selection';

interface Marker {
  x: number;
  y: number;
  kind: MarkerKind | 'fail';
  t: number;
}

const MARKER_LIFE = 0.75;
const FAIL_LIFE = 1.3;
/** Length of the ring pulse that confirms an order. */
const ACK_LIFE = 0.42;

/** Where the health bar of a building sits. */
export function buildingTop(b: { type: BuildingState['type']; size: number; upgrades?: readonly string[] }): number {
  if (b.type === 'tower') return 2.6;
  if (b.type === 'zapper' && b.upgrades?.length) return 3.1;
  return Math.min(buildingModel(b.type).height, 1.1 + b.size * 0.52);
}

/** Altitude of a unit's feet above the ground. */
const lift = (u: UnitState): number => UNIT_DEFS[u.type].air ?? 0;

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
  private readonly calls: CallView;
  private readonly hazards: HazardView;
  /** Only where the mission wants to be watched back. */
  private readonly eyes: EyesView | null;
  private critters: CritterView;
  private readonly eerie: boolean;
  private readonly ghosts = new Map<string, ModelBatch>();
  private readonly rig: CameraRig;
  private readonly selection = new Selection();
  private readonly actions: Actions;
  private readonly controls: Controls;
  private readonly touch: Touch;
  private readonly offDevice: () => void;
  /** Whether the camera is set up for fingers at the moment. */
  private fingers = false;
  /** Where a mission opens, until the panels are laid out and their size is known. */
  private opening: Point | null = null;
  private readonly audio: FieldAudio;
  private readonly hud: Hud;
  private readonly markers: Marker[] = [];
  private readonly acks = new Map<EntityId, { kind: MarkerKind; t: number }>();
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

  constructor(private readonly host: HTMLElement, readonly session: GameSession, options: GameViewOptions) {
    const { mission, terrain } = session;
    this.settings = { ...options.settings };
    const quality = this.settings.quality;
    this.root.className = 'bf-view';
    this.canvas.className = 'bf-canvas';
    this.root.append(this.canvas);
    host.append(this.root);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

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
    this.calls = new CallView(this.world, this.effects, this.ground);
    this.hazards = new HazardView(session.state, this.world, this.effects, this.ground);
    this.eerie = !!mission.rules.eerie;
    this.eyes = this.eerie ? new EyesView(session.state, terrain, this.ground) : null;
    if (this.eyes) scene.add(this.eyes.mesh);
    this.critters = new CritterView(mission, session.state, terrain, this.ground, quality);
    scene.add(this.critters.group);
    scene.add(this.hazards.group, this.terrain.group, this.grass.group, this.scenery.group, this.entities.group, this.effects.group, this.calls.group, this.overlays.group);

    this.rig = new CameraRig(this.stage.camera, terrain, this.ground, mission.start.camera);

    this.audio = new FieldAudio(session, this.rig);
    const feedback: Feedback = {
      selected: id => this.audio.select(id),
      order: (type, id) => this.audio.order(type, id),
      refused: (code, cost) => this.audio.refuse(code, cost),
      marker: (x, y, kind) => this.markers.push({ x, y, kind, t: 0 }),
      flash: (id) => this.entities.flashes.set(id, 0.6),
      toast: (message, tone) => this.hud.toast(message, tone),
      short: (cost) => this.hud.short(cost),
      acknowledge: (ids, kind) => {
        for (const id of ids) this.acks.set(id, { kind, t: 0 });
      },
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
      environment: scene.environment,
      touch: () => this.touch,
      settings: () => this.settings,
      project: (x, h, y, out) => this.rig.project(x, h, y, this.width, this.height, out),
      ground: this.ground,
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

    this.touch = new Touch({
      canvas: this.canvas,
      rig: this.rig,
      actions: this.actions,
      pick: (x, y) => this.pick(x, y),
      box: (b) => this.boxIds(b),
      sameType: (id) => this.sameType(id),
      ground: (x, y) => this.rig.pick((x / this.width) * 2 - 1, 1 - (y / this.height) * 2),
      screen: (x, y) => this.worldToScreen(x, y),
      clear: () => this.hud.clear(),
      uiEvent: (e) => options.onUiEvent(e),
    });
    this.offDevice = onDeviceChange(() => {
      this.width = 0;
      this.measure();
    });

    this.resize = new ResizeObserver(() => this.measure());
    this.resize.observe(host);
    this.measure();
    this.rig.lookAt(mission.start.camera.x, mission.start.camera.y, true);
    if (options.resume) this.resume(options.resume);
    else this.opening = mission.start.camera;
    this.rig.update(1);
    this.fog.update(session.state, 1, true);
  }

  /** Puts back what a saved game knows about the screen. */
  private resume({ view, sightings }: NonNullable<GameViewOptions['resume']>): void {
    for (const [id, s] of sightings) this.entities.memories.set(id, { ...s, open: 0 });
    for (let g = 0; g < this.selection.groups.length; g++) this.selection.groups[g] = [...(view.groups[g] ?? [])];
    this.selection.version++;
    if (view.span) this.rig.show(view.x, view.y, view.span);
  }

  toast(message: string): void {
    this.hud.toast(message);
  }

  snapshot(): ViewState {
    return { x: this.rig.x, y: this.rig.y, span: this.rig.span, groups: this.selection.groups.map((g) => [...g]) };
  }

  private readonly ground = (x: number, y: number): number => groundAt(this.session.terrain, x, y);

  private measure(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    if (w === this.width && h === this.height && this.frames) return;
    const { rig } = this;
    if (device.touch) {
      // Turning a phone around shows more or less ground, not smaller soldiers.
      const zoom = touchZoom(w, h);
      rig.setRange(zoom, this.width && this.fingers ? (rig.span * w) / this.width : zoom.start);
      rig.reserve = 2;
    } else if (this.fingers) {
      rig.setRange(ZOOM, ZOOM.start);
      rig.reserve = 2;
      rig.raise = 0;
    }
    this.fingers = device.touch;
    this.width = w;
    this.height = h;
    this.stage.resize(w, h);
  }

  /** On a small screen the panels hide a good part of the ground: the camera allows for it. */
  private clearHud(): void {
    if (!device.touch) return;
    const { rig } = this;
    const c = this.hud.clear();
    const tiles = rig.span / this.width / Math.sin(pitchFor(rig.span, rig.zoomRange));
    rig.raise = (this.height / 2 - (c.y0 + c.y1) / 2) * tiles;
    rig.reserve = Math.max(rig.reserve, (this.height - c.y1) * tiles - 2);
    if (!this.opening || this.frames < 2) return;
    rig.lookAt(this.opening.x, this.opening.y, true);
    this.opening = null;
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
    // A finger is wider than a pointer. With units at hand it is more likely to mean an enemy.
    const finger = device.touch;
    const crew = finger && this.selection.commandable(state).length > 0;
    let miss = 0;
    for (const u of state.units.values()) {
      const v = this.entities.visuals.get(u.id);
      if (!v || !this.entities.unitVisible(u)) continue;
      const def = UNIT_DEFS[u.type];
      const foot = this.screenOf(v.x, lift(u) + 0.05, v.y, this.p0);
      if (Math.abs(foot.x - px) > 160 || Math.abs(foot.y - py) > 200) continue;
      const head = this.screenOf(v.x, lift(u) + UNIT_HEIGHT[u.type] * 0.8, v.y, this.p1);
      const d = capsuleDistance(px, py, foot, head);
      const tolerance = Math.max(finger ? 24 : 15, this.scaleAt(v.x, v.y) * def.radius * 1.25);
      const s = d / tolerance - (crew ? (isEnemy(u) ? 0.3 : 0) : isMine(u) ? 0.12 : 0);
      if (d <= tolerance && s < score) {
        score = s;
        best = u;
        miss = d;
      }
    }
    // A finger next to a unit but squarely on something else means the other thing.
    const unit: Target = best;
    if (unit && (!finger || miss < 13 || (crew && isEnemy(unit)))) return unit;
    best = null;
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
    return best ?? unit;
  }

  private boxIds(box: ScreenBox): EntityId[] {
    return boxSelect(this.session.state, box, (e) => {
      const v = e.kind === 'unit' ? this.entities.visuals.get(e.id) : undefined;
      return this.screenOf(v?.x ?? e.x, 0.6 + (e.kind === 'unit' ? lift(e) : 0), v?.y ?? e.y, { x: 0, y: 0 });
    });
  }

  private sameType(id: EntityId): EntityId[] {
    const { state } = this.session;
    const u = state.units.get(id);
    if (!u) return [];
    const out = [id];
    for (const o of state.units.values()) {
      if (o === u || o.type !== u.type || !isMine(o)) continue;
      const p = this.screenOf(o.x, 0.5 + lift(o), o.y, this.p0);
      if (p.x >= 0 && p.y >= 0 && p.x <= this.width && p.y <= this.height) out.push(o.id);
    }
    return out;
  }

  // -- Events ---------------------------------------------------------------

  private onEvent(e: GameEvent): void {
    switch (e.type) {
      case 'objectiveAdded':
      case 'objectiveProgress':
      case 'objectiveCompleted':
      case 'objectiveFailed':
      case 'message':
      case 'outcome':
        break;
      case 'ping':
        if (e.moveCamera) this.rig.lookAt(e.x, e.y);
        this.setAlert(e.x, e.y);
        break;
      default:
        this.entities.onEvent(e);
        this.calls.onEvent(e);
        this.hazards.onEvent(e);
    }
    switch (e.type) {
      case 'impact':
        if (e.shot === 'cannon' && fogAt(this.session.state, this.session.terrain.width, e.x, e.y) === FOG_VISIBLE) this.rig.bump(0.1);
        break;
      case 'buildingDestroyed':
        if (e.faction === 'player') {
          this.setAlert(e.x, e.y);
          this.rig.bump(0.35);
        }
        break;
      case 'unitRetreating':
        if (e.faction === 'player') this.setAlert(e.x, e.y);
        break;
      case 'mineBlown':
        if (fogAt(this.session.state, this.session.terrain.width, e.x, e.y) === FOG_VISIBLE) this.rig.bump(0.14);
        break;
      case 'underAttack':
      case 'waveWarning':
      case 'soilDisturbed':
      case 'tunnelOpened':
        this.setAlert(e.x, e.y);
        break;
      case 'hazardWarning':
      case 'hazardHalted':
      case 'antWoke':
        this.setAlert(e.x, e.y);
        break;
      case 'ambientChanged':
        this.ambience(e.seconds);
        break;
      case 'crushed':
        if (!e.unit) this.rig.bump(0.45);
        break;
      case 'orderFailed':
        this.markers.push({ x: e.x, y: e.y, kind: 'fail', t: 0 });
        break;
    }
  }

  private ambience(seconds: number): void {
    const { lighting } = this.session.state.ambient;
    this.stage.setLighting(lighting, seconds);
    this.scenery.setBenchLight(lighting === 'lamplight');
  }

  private setAlert(x: number, y: number): void {
    this.alert = { x, y, time: this.time };
  }

  // -- Frame ----------------------------------------------------------------

  frame(realDt: number, alpha: number, events: readonly GameEvent[], paused: boolean, covered = paused): void {
    if (this.disposed) return;
    const dt = Math.min(0.1, Math.max(0, realDt));
    const { state } = this.session;
    this.frames++;
    this.time += dt;
    if (!this.width || this.frames % 30 === 0) this.measure();
    for (const e of events) this.onEvent(e);
    const over = this.session.runtime.outcome !== 'playing';
    this.controls.setEnabled(!covered);
    this.touch.setEnabled(!covered);
    this.selection.prune(state);
    this.controls.update(dt);
    this.clearHud();
    this.touch.update(dt);
    this.rig.update(dt);
    this.updateRect();
    if (!covered && !over) this.audio.frame(events);

    const live = paused ? 0 : dt;
    this.world.uTime.value += live;
    this.stage.update(live);
    this.fog.update(state, dt);
    this.terrain.setWater(state.waterLevel, live);
    if (this.frames % 12 === 1) this.updateSlow();
    this.entities.update(live, alpha, this.rect);
    // Lamps on helmets move with their owners.
    if (this.eerie && this.frames % 2) this.updateLamps();
    this.calls.update(live);
    const rumble = this.hazards.update(live, alpha, this.rig.x, this.rig.y);
    if (rumble > 0) this.rig.bump(rumble * live * 2.4);
    this.eyes?.update(live, this.rect);
    this.critters.update(live, this.rect, this.lampList, this.entities.watch, this.entities.watchCount);
    this.crushGrass();
    this.grass.update(this.rect.x0, this.rect.y0, this.rect.x1, this.rect.y1);
    this.scenery.update(this.rect, this.world.uTime.value, dt, this.entities.watch, this.entities.watchCount);
    this.effects.update(live);
    this.drawOverlays(dt, over);
    this.stage.render();
    if (device.touch && !covered) this.stage.adapt(realDt);
    this.hud.update(dt, paused, events, this.touch.band ?? this.controls.band, this.controls.mouse);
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
    this.grass.setMown(state.mown, state.mownVersion);
    this.updateLamps();
  }

  private updateLamps(): void {
    const lamps = this.entities.lamps(this.scenery.lamps, this.lampList, this.eerie);
    this.calls.lamps(lamps);
    this.hazards.lamps(lamps);
    this.lamps.set(lamps);
  }

  private crushGrass(): void {
    this.grass.beginCrush();
    const { watch, watchCount } = this.entities;
    for (let i = 0; i < watchCount; i += 2) {
      const s = surfaceAt(this.session.terrain, watch[i], watch[i + 1]);
      if (s === 'tallgrass' || s === 'lawn') this.grass.crush(watch[i], watch[i + 1]);
    }
  }

  private drawOverlays(dt: number, over: boolean): void {
    const { overlays: o, session, entities, selection } = this;
    const { state } = session;
    const blob = this.settings.quality === 'low' ? 0.62 : 0.45;
    const always = this.settings.healthBars === 'always';
    const hover = this.controls.hover;
    const black = [0.02, 0.03, 0.01] as const;

    this.hazards.marks(o);
    for (const u of state.units.values()) {
      const v = entities.visuals.get(u.id);
      if (!v || v.opacity < 0.05 || v.x < this.rect.x0 - 2 || v.x > this.rect.x1 + 2 || v.y < this.rect.y0 - 2 || v.y > this.rect.y1 + 2) continue;
      const def = UNIT_DEFS[u.type];
      // A flyer's shadow tells where it is over the ground, so it stays small and dark.
      o.decal(DECAL.blob, v.x, v.y, def.radius * (def.air ? 1.35 : 1.7), black, blob * v.opacity * (def.air ? 1.25 : 1));
      if (!v.shown) continue;
      if (u.slowed) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.16, OVERLAY.sticker, 0.75, 0, 0.045);
      const aura = def.aura && !entities.quietQueens.has(u.id) ? def.aura : null;
      if (aura) o.decal(DECAL.dashed, v.x, v.y, aura.radius, OVERLAY.royal, 0.55 + 0.15 * Math.sin(this.time * 2.2), 60, 0.07);
      else if (u.empowered) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.12, OVERLAY.royal, 0.5, 0, 0.035);
      if (u.windup > 0) o.decal(DECAL.capture, v.x, v.y, def.radius + 0.75, OVERLAY.build, 0.9, u.windup, 0.05);
      const chosen = selection.has(u.id);
      const color = u.faction === 'player' ? OVERLAY.select : u.faction === 'ally' ? OVERLAY.ally : isEnemy(u) ? OVERLAY.attack : OVERLAY.neutral;
      if (def.rally && isMine(u)) o.decal(DECAL.dashed, v.x, v.y, def.rally.radius, OVERLAY.gather, chosen ? 0.75 : 0.3, 48, 0.05);
      if (chosen && def.detects && isMine(u)) o.decal(DECAL.dashed, v.x, v.y, def.detects, OVERLAY.sticker, 0.5, 48, 0.04);
      if (chosen) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.24, color, 1, 0, 0.05);
      else if (hover === u) o.decal(DECAL.ring, v.x, v.y, def.radius + 0.24, color, 0.55, 0, 0.035);
      this.tagUnit(u, v.x, v.h, v.y, chosen, hover === u, always);
    }
    for (const b of state.buildings.values()) this.tagBuilding(b, selection.has(b.id), hover === b, always);
    for (const d of state.digs) {
      if (fogAt(state, session.terrain.width, d.x, d.y) === 0) continue;
      const pulse = 0.65 + 0.35 * Math.sin(this.time * (5 + d.progress * 9));
      o.decal(DECAL.capture, d.x, d.y, 1.75, OVERLAY.soil, pulse, d.progress, 0.07);
      o.tags.glyph(d.x, this.ground(d.x, d.y) + 1.5, d.y, 30, 'dig', 0, Math.sin(this.time * 6) * 3);
    }
    for (const n of state.nodes.values()) {
      const chosen = selection.has(n.id);
      if (chosen || hover === n) o.decal(DECAL.ring, n.x, n.y, n.radius + 0.3, OVERLAY.gather, chosen ? 1 : 0.6, 0, 0.05);
    }

    for (const [id, a] of this.acks) {
      a.t += dt;
      const e = state.units.get(id) ?? state.buildings.get(id);
      if (!e || a.t >= ACK_LIFE) {
        this.acks.delete(id);
        continue;
      }
      const v = entities.visuals.get(id);
      const t = a.t / ACK_LIFE;
      const r = e.kind === 'unit' ? UNIT_DEFS[e.type].radius : e.size * 0.6;
      o.decal(DECAL.ring, v?.x ?? e.x, v?.y ?? e.y, r + 0.24 + t * 0.55, OVERLAY[a.kind], 1 - t * t, 0, 0.085 * (1 - t * 0.6));
    }
    this.drawOrders();
    this.drawPlacement();
    this.drawAim();

    for (const z of state.zones.values()) {
      if (!z.visible) continue;
      const own = z.owner === 'player' ? OVERLAY.move : z.owner !== 'neutral' ? OVERLAY.ants : OVERLAY.neutral;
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
      const life = k.kind === 'fail' ? FAIL_LIFE : MARKER_LIFE;
      if (k.t >= life) continue;
      this.markers[n++] = k;
      const t = k.t / life;
      // The failure mark lands with a small bounce so the eye catches it.
      if (k.kind === 'fail') o.decal(DECAL.cross, k.x, k.y, 0.85 + 0.5 * Math.max(0, 1 - k.t * 7), OVERLAY.attack, 1, t);
      else o.decal(DECAL.chevrons, k.x, k.y, k.kind === 'move' ? 0.95 : 1.25, OVERLAY[k.kind], 1, t);
    }
    this.markers.length = n;
    o.end(dt, this.width, this.height);
  }

  private tagUnit(u: UnitState, x: number, ground: number, y: number, chosen: boolean, hovered: boolean, always: boolean): void {
    const { tags } = this.overlays;
    const h = ground + UNIT_HEIGHT[u.type] + 0.32;
    const zoom = Math.max(0.75, 28 / this.rig.span);
    if (this.entities.startled.has(u.id)) tags.glyph(x, h, y, 30 * zoom, 'wake', 0, 16);
    if (u.asleep) {
      tags.glyph(x, h, y, 21 * zoom, 'sleep', Math.sin(this.time * 1.1 + u.id) * 2, 10 + Math.sin(this.time * 1.7 + u.id) * 3);
      if (!chosen && !hovered) return;
    }
    if (u.fallen > 0 && !chosen && !hovered) return;
    if (u.activity === 'retreating' && u.faction === 'player') tags.glyph(x, h, y, 20 * Math.max(0.75, 28 / this.rig.span), 'home', 0, 17);
    const f = u.hp / u.maxHp;
    const k = Math.max(0.75, Math.min(1.35, 28 / this.rig.span));
    // On a phone the ring says who is picked; bars are for the wounded.
    if (((chosen || hovered) && !this.hud.phone) || always || f < 0.999) {
      const c = isEnemy(u) ? OVERLAY.ants : f > 0.6 ? OVERLAY.move : f > 0.3 ? OVERLAY.gather : OVERLAY.attack;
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
    if (isIdleWorker(u) && !chosen && !this.hud.phone) tags.glyph(x, h, y, 17 * k, 'idle', 0, 13 * k);
  }

  private tagBuilding(b: BuildingState, chosen: boolean, hovered: boolean, always: boolean): void {
    const { overlays: o } = this;
    if (!this.entities.buildingVisible(b)) return;
    const own = b.faction === 'player';
    const c = own ? OVERLAY.select : isEnemy(b) ? OVERLAY.attack : OVERLAY.ally;
    if (chosen || hovered) o.decal(DECAL.corners, b.x, b.y, b.size / 2 + 0.22, c, chosen ? 1 : 0.6);
    if (chosen) {
      const w = buildingWeapon(b);
      if (w && own) o.decal(DECAL.dashed, b.x, b.y, w.range, OVERLAY.attack, 0.55, 40, 0.05);
      if (own && b.rally) {
        o.line(b.x, b.y, b.rally.x, b.rally.y, OVERLAY.move, 0.75);
        o.decal(DECAL.pulse, b.rally.x, b.rally.y, 0.8, b.rally.target !== null ? OVERLAY.gather : OVERLAY.move, 0.9, 0, 0.05);
      }
    }
    if (isEnemy(b) && !this.entities.memories.has(b.id)) return;
    const h = this.ground(b.x, b.y) + buildingTop(b) + 0.25;
    const f = b.hp / b.maxHp;
    const w = 26 + b.size * 14;
    if (!b.complete) {
      o.tags.bar(b.x, h, b.y, w, b.progress, OVERLAY.build, 7);
      return;
    }
    if (((chosen || hovered) && !this.hud.phone) || (always && b.type !== 'barricade') || f < 0.999) o.tags.bar(b.x, h, b.y, w, f, isEnemy(b) ? OVERLAY.ants : f > 0.6 ? OVERLAY.move : f > 0.3 ? OVERLAY.gather : OVERLAY.attack, 7);
    if (own && b.queue.length) o.tags.bar(b.x, h, b.y, w, b.queue[0].progress, b.queue[0].blocked ? OVERLAY.attack : OVERLAY.gather, 5, -8);
    if (own && b.upgrading) o.tags.bar(b.x, h, b.y, w, b.upgrading.progress, OVERLAY.build, 5, b.queue.length ? -15 : -8);
  }

  /** How far the thing you are about to place will reach. */
  private drawAim(): void {
    const { mode } = this.actions;
    if (mode.kind !== 'target' || !this.controls.mouse.over || device.touch) return;
    const r = mode.order === 'placePad' ? UNIT_DEFS.stickerLayer.pads!.radius : mode.order === 'placeMine' ? MINE.weapon.splash! : mode.order === 'sweep' ? 8 : mode.order === 'support:flare' ? SUPPORT_DEFS.flare.reveal!.radius : 0;
    if (!r) return;
    const at = this.rig.pick((this.controls.mouse.x / this.width) * 2 - 1, 1 - (this.controls.mouse.y / this.height) * 2);
    this.overlays.decal(DECAL.dashed, at.x, at.y, r, OVERLAY.sticker, 0.9, mode.order === 'placePad' || mode.order === 'placeMine' ? 16 : 64, 0.06);
  }

  private drawOrders(): void {
    const { state } = this.session;
    let shown = 0;
    for (const id of this.selection.ids) {
      const u = state.units.get(id);
      if (!u || !isMine(u) || !u.orders.length) continue;
      if (u.orders.length < 2 && u.orders[0].kind !== 'patrol') continue;
      if (++shown > 6) break;
      const v = this.entities.visuals.get(id);
      let x = v?.x ?? u.x;
      let y = v?.y ?? u.y;
      for (const q of u.orders) {
        const t = q.target !== undefined ? (state.units.get(q.target) ?? state.buildings.get(q.target) ?? state.nodes.get(q.target)) : undefined;
        const nx = t?.x ?? q.x;
        const ny = t?.y ?? q.y;
        if (nx === undefined || ny === undefined) continue;
        const c = q.kind === 'attack' || q.kind === 'attackMove' ? OVERLAY.attack : q.kind === 'gather' || q.kind === 'return' ? OVERLAY.gather : q.kind === 'build' || q.kind === 'repair' || q.kind === 'clear' ? OVERLAY.build : q.kind === 'pad' || q.kind === 'mine' || q.kind === 'sweep' ? OVERLAY.sticker : OVERLAY.move;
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
      const at = this.touch.ghost ?? this.rig.pick((this.controls.mouse.x / this.width) * 2 - 1, 1 - (this.controls.mouse.y / this.height) * 2);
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
      // Walls and towers join up: show where.
      if (mode.building === 'barricade' || mode.building === 'tower')
        for (const o of this.session.state.buildings.values()) {
          if (o.type !== 'barricade' && o.type !== 'tower') continue;
          for (const s of spots) if (Math.abs(o.tx - s.tx) + Math.abs(o.ty - s.ty) === 1) this.overlays.line(s.tx + 0.5, s.ty + 0.5, o.x, o.y, OVERLAY.build, 0.9);
        }
      const first = spots[0];
      // In the dark it matters how far the light carries.
      if (first && mode.building === 'lightpost' && this.eerie) this.overlays.decal(DECAL.dashed, first.tx + def.size / 2, first.ty + def.size / 2, LIGHT_RADIUS, OVERLAY.gather, 0.9, 44, 0.07);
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
    if (!quality) return;
    this.stage.setQuality(settings.quality);
    this.stage.resize(this.width, this.height);
    this.grass.dispose();
    this.grass = new GrassView(this.terrain, this.world, settings.quality);
    this.critters.dispose();
    this.critters = new CritterView(this.session.mission, this.session.state, this.session.terrain, this.ground, settings.quality);
    this.stage.scene.add(this.critters.group);
    this.stage.scene.add(this.grass.group);
    this.grass.setMown(this.session.state.mown, this.session.state.mownVersion);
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
    this.offDevice();
    this.controls.dispose();
    this.touch.dispose();
    this.hud.dispose();
    for (const b of this.ghosts.values()) b.dispose();
    this.overlays.dispose();
    this.calls.dispose();
    this.hazards.dispose();
    this.eyes?.dispose();
    this.critters.dispose();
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
