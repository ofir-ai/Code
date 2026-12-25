import * as THREE from 'three';
import { HEADLIGHT_RADIUS } from '../../shared/catalog';
import type { SimEvent } from '../../shared/events';
import type { HazardState, SimState } from '../../shared/types';
import { cachedModel } from './cache';
import type { Effects } from './effects';
import { lerpAngle } from './entities';
import type { Lamp } from './lamps';
import { Instance, ModelBatch, composeMatrix } from './material';
import { MOWER, mower } from './models-mower';
import { DECAL, OVERLAY, type Overlays } from './overlays';
import type { WorldUniforms } from './world';

const CLIPPINGS: readonly (readonly [number, number, number])[] = [[0.13, 0.27, 0.05], [0.2, 0.36, 0.07], [0.09, 0.19, 0.04], [0.3, 0.38, 0.1]];
/** Longest piece of lane drawn as one decal; longer ones stop hugging the ground. */
const PIECE = 9;

interface Look {
  dist: number;
  /** Eases between standing still and rolling. */
  run: number;
  clock: number;
}

/** The lawn mower: the machine itself, its lane on the ground, and the mess it makes. */
export class HazardView {
  readonly group = new THREE.Group();
  private readonly batch: ModelBatch;
  private readonly inst = new Instance();
  private readonly m = new THREE.Matrix4();
  private readonly looks = new Map<string, Look>();
  private time = 0;

  constructor(private readonly state: SimState, world: WorldUniforms, private readonly effects: Effects, private readonly ground: (x: number, y: number) => number) {
    // Too big and too loud to miss, so the fog of war never covers it.
    const map = world.uMap.value;
    const open: WorldUniforms = { ...world, uMap: { value: new THREE.Vector4(map.x, map.y, 0, map.w) } };
    this.batch = new ModelBatch(cachedModel('hz:mower', mower), open, { capacity: 2 });
    this.group.add(this.batch.group);
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'hazardStarted') this.puff(e.x, e.y, 10);
    else if (e.type === 'hazardDone') this.puff(e.x, e.y, 16);
    else if (e.type === 'crushed') {
      const h = this.ground(e.x, e.y);
      this.effects.shatter(e.x, h + 0.3, e.y, e.unit ? 7 : 26, e.faction === 'ants' ? [[0.16, 0.03, 0.015], [0.3, 0.06, 0.02], [0.35, 0.3, 0.2]] : [[0.2, 0.32, 0.045], [0.28, 0.4, 0.08]], e.unit ? 0.16 : 0.34, e.unit ? 4.5 : 7);
    }
  }

  private puff(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) this.effects.smoke(x + Math.random() * 3 - 1.5, this.ground(x, y) + 3.6, y + Math.random() * 3 - 1.5, 0.9);
  }

  /** Is it standing on the map for everyone to see? */
  private shown(h: HazardState): boolean {
    return h.escorted || h.phase === 'running';
  }

  /** Returns how much the ground shakes at (cx, cy), 0..1. */
  update(dt: number, alpha: number, cx: number, cy: number): number {
    this.time += dt;
    this.batch.begin();
    let rumble = 0;
    for (const h of this.state.hazards) {
      if (!this.shown(h)) continue;
      let l = this.looks.get(h.id);
      if (!l) this.looks.set(h.id, (l = { dist: 0, run: 0, clock: 0 }));
      const x = h.prevX + (h.x - h.prevX) * alpha;
      const y = h.prevY + (h.y - h.prevY) * alpha;
      const facing = lerpAngle(h.prevFacing, h.facing, alpha);
      const on = h.phase === 'running' ? 1 : h.phase === 'halted' ? 0.55 : 0;
      l.run += (on - l.run) * Math.min(1, dt * 2.5);
      if (h.phase === 'running') l.dist += Math.hypot(h.x - h.prevX, h.y - h.prevY) * dt * 20;
      const c = Math.cos(facing);
      const s = Math.sin(facing);
      const sx = h.length / MOWER.length;
      const sz = h.width / MOWER.width;
      const sy = (sx + sz) / 2;
      const inst = this.inst.reset();
      inst.spin = -l.dist / sy;
      inst.lamp = l.run > 0.05 ? 0.35 + 0.65 * l.run : 0;
      const shiver = 0.035 * l.run;
      const floor = (this.ground(x + c * 2.5, y + s * 2.5) + this.ground(x - c * 2.5, y - s * 2.5)) / 2;
      const pitch = Math.atan2(this.ground(x + c * 3, y + s * 3) - this.ground(x - c * 3, y - s * 3), 6);
      this.batch.push(composeMatrix(this.m, x + Math.sin(this.time * 71) * shiver, floor + Math.sin(this.time * 93) * shiver, y + Math.cos(this.time * 67) * shiver, facing, pitch, 0, sx, sy, sz), inst);

      l.clock += dt;
      if (l.clock > 0.05 && l.run > 0.1) {
        l.clock = 0;
        this.exhaust(h, x, y, c, s, sy, l.run);
      }
      const d = Math.hypot(x - cx, y - cy);
      rumble = Math.max(rumble, on * Math.max(0, 1 - d / 34) * (h.escorted ? 0.18 : 1));
    }
    this.batch.end();
    return rumble;
  }

  private exhaust(h: HazardState, x: number, y: number, c: number, s: number, k: number, run: number): void {
    const at = (along: number, across: number) => ({ x: x + c * along - s * across, y: y + s * along + c * across });
    const pipe = at(2.4 * k, -2.2 * k);
    if (Math.random() < 0.7) this.effects.smoke(pipe.x, this.ground(pipe.x, pipe.y) + 4.1 * k, pipe.y, 0.34 + 0.2 * run);
    if (h.phase !== 'running') return;
    // Grass flies out of the chute on the right.
    const chute = at(-0.8 * k, h.width / 2);
    const g = this.ground(chute.x, chute.y);
    const n = h.escorted ? 1 : 4;
    for (let i = 0; i < n; i++)
      this.effects.emit({
        x: chute.x, y: g + 0.9, z: chute.y, vx: -s * (4 + Math.random() * 5) + c * (Math.random() * 3 - 2), vy: 2 + Math.random() * 3.5, vz: c * (4 + Math.random() * 5) + s * (Math.random() * 3 - 2),
        gravity: 9, drag: 0.6, life: 0.9 + Math.random() * 0.5, size: 0.12 + Math.random() * 0.12, color: CLIPPINGS[Math.floor(Math.random() * CLIPPINGS.length)], shape: 5, spin: 6,
      });
    const front = at(h.length / 2, (Math.random() - 0.5) * h.width * 0.9);
    this.effects.dust(front.x, front.y, h.escorted ? 1 : 2, 0.4, undefined, 1.8);
  }

  lamps(out: Lamp[]): void {
    for (const h of this.state.hazards) {
      if (!h.escorted || (h.phase !== 'running' && h.phase !== 'halted')) continue;
      out.push({ x: h.x + Math.cos(h.facing) * 5, y: h.y + Math.sin(h.facing) * 5, radius: HEADLIGHT_RADIUS * 1.25, color: '#ffe2a6', strength: 0.95 });
    }
  }

  /** Lane markings, drawn on the ground before every model. */
  marks(o: Overlays): void {
    for (const h of this.state.hazards) {
      if (h.phase === 'idle' || h.phase === 'done') continue;
      if (h.escorted) this.route(o, h);
      else this.lane(o, h);
    }
  }

  private legs(h: HazardState, max: number, fn: (x: number, y: number, half: number, rot: number, along: number) => void): void {
    let along = 0;
    for (let i = 1; i < h.path.length; i++) {
      const a = h.path[i - 1];
      const b = h.path[i];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(l / max));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        fn(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, l / n / 2, Math.atan2(b.y - a.y, b.x - a.x), along + t * l);
      }
      along += l;
    }
  }

  private lane(o: Overlays, h: HazardState): void {
    const hot = h.phase === 'running' || h.eta < 8;
    const alpha = hot ? 0.62 + 0.3 * Math.sin(this.time * 9) : 0.5;
    this.legs(h, PIECE, (x, y, half, rot, along) => o.decal(DECAL.lane, x, y, half, hot ? OVERLAY.attack : OVERLAY.gather, alpha, along, hot ? 2.6 : 1.2, rot, h.width / 2));
  }

  private route(o: Overlays, h: HazardState): void {
    let total = 0;
    for (let i = 1; i < h.path.length; i++) total += Math.hypot(h.path[i].x - h.path[i - 1].x, h.path[i].y - h.path[i - 1].y);
    this.legs(h, 3, (x, y, half, rot, along) => {
      if (along < h.progress * total + h.length / 2) return;
      o.decal(DECAL.line, x, y, half, h.phase === 'halted' ? OVERLAY.attack : OVERLAY.gather, 0.75, 0, 0.05, rot, 0.16);
    });
    const end = h.path[h.path.length - 1];
    if (h.phase === 'halted') o.decal(DECAL.dashed, h.x, h.y, 11, OVERLAY.attack, 0.6 + 0.3 * Math.sin(this.time * 6), 40, 0.08);
    else o.decal(DECAL.dashed, h.x, h.y, 11, OVERLAY.move, 0.4, 40, 0.06);
    if (h.progress < 0.98) o.decal(DECAL.pulse, end.x, end.y, 3, OVERLAY.attack, 0.8, 0, 0.06);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.batch.dispose();
  }
}
