import type { Settings } from '../shared/save';
import type { MapDef } from '../shared/terrain';
import type { UnitState } from '../shared/types';
import type { MenuBackdrop } from '../shared/ui';
import { CritterView } from './gfx/critters';
import { Effects } from './gfx/effects';
import { EntityView } from './gfx/entities';
import { GrassView } from './gfx/grass';
import { DECAL, Overlays } from './gfx/overlays';
import { SceneryView, type ViewRect } from './gfx/scenery';
import { Stage } from './gfx/stage';
import { TerrainView, groundAt } from './gfx/terrain';
import { createWorldUniforms } from './gfx/world';
import { stillBuilding, stillSession, stillUnit } from './still';
import './hud.css';

/** Corner of the yard: a toy squad on the sandbox rim, the tan army on its way, and ants who mind their own business. */
const MAP: MapDef = {
  width: 52, height: 40, seed: 5, base: 'lawn', backdrop: 'fence',
  patches: [
    { surface: 'sand', shape: 'circle', x: 25, y: 23, r: 12, rough: 1.4 },
    { surface: 'dirt', shape: 'path', points: [{ x: 33, y: 20 }, { x: 40, y: 15 }, { x: 52, y: 12 }], width: 4 },
    { surface: 'dirt', shape: 'path', points: [{ x: 52, y: 5.4 }, { x: 43, y: 7.4 }, { x: 35, y: 7.2 }, { x: 25, y: 5.6 }], width: 1.6 },
    { surface: 'tallgrass', shape: 'circle', x: 11, y: 11, r: 5 },
  ],
  hills: [{ x: 14, y: 26, r: 9, height: 0.9 }],
  hoses: [{ points: [{ x: 0, y: 33 }, { x: 12, y: 35.5 }, { x: 24, y: 33.5 }, { x: 35, y: 36 }, { x: 52, y: 33 }], color: 'green' }],
  props: [
    { kind: 'flowerpotTipped', x: 39, y: 27, rot: 2.75 },
    { kind: 'flowerpot', x: 21, y: 9, variant: 0 },
    { kind: 'bucket', x: 31, y: 11.5, variant: 0 },
    { kind: 'toyBlock', x: 28, y: 18, rot: 0.3, variant: 0 },
    { kind: 'blockTower', x: 14, y: 18, rot: -0.3, variant: 1 },
    { kind: 'crayon', x: 24, y: 28.4, rot: 0.25, variant: 3 },
    { kind: 'marble', x: 29.5, y: 27.5, variant: 1 },
    { kind: 'dice', x: 21.5, y: 18, rot: 0.6 },
    { kind: 'rock', x: 41, y: 20, variant: 2 },
    { kind: 'pinecone', x: 17, y: 30, rot: 1 },
    { kind: 'trowel', x: 35, y: 31, rot: -0.35 },
    { kind: 'leaf', x: 26.5, y: 24, rot: 0.7, variant: 2 }, { kind: 'leaf', x: 16, y: 22, rot: 2.2, variant: 0 },
    { kind: 'daisy', x: 38, y: 10, variant: 0 }, { kind: 'daisy', x: 9, y: 20, variant: 1 }, { kind: 'daisy', x: 44, y: 26, variant: 0 }, { kind: 'daisy', x: 27, y: 6.5, variant: 2 },
    { kind: 'clover', x: 12, y: 29 }, { kind: 'clover', x: 42, y: 24 }, { kind: 'grassTuft', x: 36, y: 14 }, { kind: 'grassTuft', x: 9, y: 25 },
    { kind: 'bottleCap', x: 24, y: 19, variant: 0 }, { kind: 'mushroom', x: 10, y: 15.5 }, { kind: 'mushroom', x: 45, y: 19 },
  ],
};

interface Marcher {
  unit: UnitState;
  trail: Trail;
  offset: number;
  lane: number;
}

/** The part of the scene next to the menu sheet. */
const YARD: ViewRect = { x0: 17, y0: 10, x1: 40, y1: 32 };

interface Trail {
  points: readonly { x: number; y: number }[];
  /** Seconds from one end to the other. */
  loop: number;
}
const ROAD: Trail = { points: [{ x: 56, y: 11 }, { x: 46, y: 13.5 }, { x: 39, y: 16.5 }, { x: 35.5, y: 19.5 }], loop: 34 };
const ANT_ROAD: Trail = { points: [{ x: 56, y: 4.6 }, { x: 43, y: 7.4 }, { x: 35, y: 7.2 }, { x: 24, y: 5.4 }], loop: 46 };

function along({ points }: Trail, t: number): { x: number; y: number; a: number } {
  const n = points.length - 1;
  const k = Math.min(n - 1, Math.floor(t * n));
  const f = t * n - k;
  const p = points[k];
  const q = points[k + 1];
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, a: Math.atan2(q.y - p.y, q.x - p.x) };
}

/** Slow drift over a small staged scene, built from the same assets as the game. */
export class Diorama implements MenuBackdrop {
  private readonly root = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly world = createWorldUniforms(MAP.width, MAP.height);
  private readonly stage: Stage;
  private readonly terrain: TerrainView;
  private readonly grass: GrassView;
  private readonly scenery: SceneryView;
  private readonly effects: Effects;
  private readonly entities: EntityView;
  private readonly overlays: Overlays;
  private readonly critters: CritterView;
  private readonly marchers: Marcher[] = [];
  private readonly session;
  private readonly rect: ViewRect = { x0: -14, y0: -14, x1: MAP.width + 14, y1: MAP.height + 8 };
  private time = 0;
  private width = 0;
  private height = 0;

  constructor(private readonly host: HTMLElement, settings: Settings) {
    this.root.className = 'bf-view';
    this.canvas.className = 'bf-canvas';
    this.root.append(this.canvas);
    host.append(this.root);
    const quality = settings.quality;
    this.stage = new Stage(this.canvas, this.world, quality, 'afternoon');
    // The low camera looks further, so distance needs more haze.
    this.world.uHazeRange.value.set(30, 78, 0.6);

    const units: UnitState[] = [
      stillUnit({ type: 'trooper', x: 27.5, y: 21.4, facing: -0.35 }),
      stillUnit({ type: 'trooper', x: 26.2, y: 22.8, facing: -0.3 }),
      stillUnit({ type: 'trooper', x: 27.6, y: 24.0, facing: -0.42 }),
      stillUnit({ type: 'lobber', x: 24.2, y: 21.6, facing: -0.35 }),
      stillUnit({ type: 'medic', x: 23.6, y: 24.0, facing: -0.1 }),
      stillUnit({ type: 'sprayer', x: 29.2, y: 22.6, facing: -0.4 }),
      stillUnit({ type: 'scout', x: 30.8, y: 25.2, facing: -0.6 }),
      stillUnit({ type: 'tank', x: 21.4, y: 25.8, facing: -0.25 }),
      stillUnit({ type: 'worker', x: 19.2, y: 22.4, facing: 2.7, activity: 'building' }),
    ];
    const column: [Trail, UnitState['type'], number, number][] = [
      [ROAD, 'trooper', 0.0, 0.4], [ROAD, 'trooper', 0.09, -0.9], [ROAD, 'trooper', 0.15, 0.9], [ROAD, 'lobber', 0.26, -0.6], [ROAD, 'trooper', 0.34, 0.8], [ROAD, 'tank', 0.5, 0],
      [ROAD, 'trooper', 0.65, -1.0], [ROAD, 'medic', 0.7, 0.8], [ROAD, 'trooper', 0.84, 0.3], [ROAD, 'trooper', 0.92, -0.8],
      [ANT_ROAD, 'antWorker', 0.0, 0.1], [ANT_ROAD, 'antWorker', 0.12, -0.2], [ANT_ROAD, 'antSoldier', 0.27, 0.2], [ANT_ROAD, 'antWorker', 0.4, 0], [ANT_ROAD, 'antWorker', 0.55, -0.1],
      [ANT_ROAD, 'antWorker', 0.67, 0.2], [ANT_ROAD, 'antMajor', 0.82, 0],
    ];
    for (const [trail, type, offset, lane] of column) {
      const unit = stillUnit({ type, x: 0, y: 0, faction: trail === ROAD ? 'tan' : 'ants' });
      units.push(unit);
      this.marchers.push({ unit, trail, offset, lane });
    }
    this.session = stillSession({ map: MAP }, units, [stillBuilding('gunnest', 17, 20), stillBuilding('barricade', 32, 21), stillBuilding('barricade', 32, 22), stillBuilding('barricade', 32, 23)]);
    const { terrain } = this.session;
    const ground = (x: number, y: number): number => groundAt(terrain, x, y);
    this.terrain = new TerrainView(MAP, terrain, this.world, quality, this.stage.renderer.capabilities.getMaxAnisotropy());
    this.grass = new GrassView(this.terrain, this.world, quality);
    this.scenery = new SceneryView(MAP, terrain, this.world);
    this.effects = new Effects(this.world, ground);
    this.entities = new EntityView(this.session, this.world, this.effects, ground);
    this.overlays = new Overlays(this.terrain.heights);
    this.critters = new CritterView({ map: MAP, rules: { lighting: 'afternoon' } }, this.session.state, terrain, ground, quality);
    this.stage.scene.add(this.critters.group, this.terrain.group, this.grass.group, this.scenery.group, this.entities.group, this.effects.group, this.overlays.group);
    const bare = new Set<number>();
    for (const b of this.session.state.buildings.values()) for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) bare.add((b.ty + j) * MAP.width + b.tx + i);
    this.grass.setCleared(bare);
    this.march(0);
    this.measure();
  }

  private march(dt: number): void {
    for (const m of this.marchers) {
      const u = m.unit;
      const { loop } = m.trail;
      const t = (this.time / loop + 1 - m.offset * 0.8) % 1;
      const p = along(m.trail, t);
      const x = p.x + Math.cos(p.a + Math.PI / 2) * m.lane;
      const y = p.y + Math.sin(p.a + Math.PI / 2) * m.lane;
      // Tell the renderer how fast it walks; jumping back happens off screen.
      const v = dt > 0 ? 1 / 20 : 0;
      const sx = (Math.cos(p.a) * 24) / loop;
      const sy = (Math.sin(p.a) * 24) / loop;
      u.x = x;
      u.y = y;
      u.prevX = x - sx * v * 2.2;
      u.prevY = y - sy * v * 2.2;
      u.facing = u.prevFacing = p.a;
    }
  }

  private measure(): void {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.stage.resize(w, h);
  }

  frame(realDt: number): void {
    const dt = Math.min(0.1, realDt);
    this.time += dt;
    this.measure();
    this.world.uTime.value += dt;
    this.march(dt);
    const t = this.time;
    const cam = this.stage.camera;
    // The menu sheet covers the left third, so the action sits right of centre.
    const tx = 24.6 + Math.sin(t * 0.045) * 2.2;
    const tz = 21.5 + Math.sin(t * 0.031 + 1) * 1.2;
    const a = Math.sin(t * 0.036) * 0.2 - 0.12;
    const d = 25 + Math.sin(t * 0.05 + 2) * 1.6;
    const pitch = 0.5 + Math.sin(t * 0.027) * 0.05;
    cam.position.set(tx + Math.sin(a) * Math.cos(pitch) * d, Math.sin(pitch) * d + 0.5, tz + Math.cos(a) * Math.cos(pitch) * d);
    cam.lookAt(tx, 1.2, tz);
    cam.updateMatrixWorld();
    this.stage.fitShadow(tx, 0, tz - 4, 26);
    this.entities.update(dt, 1, this.rect);
    this.grass.update(this.rect.x0, this.rect.y0, this.rect.x1, this.rect.y1);
    this.scenery.update(this.rect, t, dt, this.entities.watch, 0);
    this.critters.update(dt, YARD, [], this.entities.watch, this.entities.watchCount);
    this.effects.update(dt);
    for (const u of this.session.state.units.values()) this.overlays.decal(DECAL.blob, u.x, u.y, 0.75, [0.02, 0.03, 0.01], 0.25);
    this.overlays.end(dt, this.width, this.height);
    this.stage.render();
  }

  dispose(): void {
    this.critters.dispose();
    this.overlays.dispose();
    this.effects.dispose();
    this.entities.dispose();
    this.grass.dispose();
    this.scenery.dispose();
    this.terrain.dispose();
    this.stage.dispose();
    this.root.remove();
  }
}
