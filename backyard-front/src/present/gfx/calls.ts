import * as THREE from 'three';
import { SUPPORT_DEFS } from '../../shared/catalog';
import type { SimEvent } from '../../shared/events';
import { cachedModel } from './cache';
import type { Effects } from './effects';
import type { Lamp } from './lamps';
import { Instance, ModelBatch, composeMatrix } from './material';
import { flareKite, paperPlane, parachute, parcel } from './models-defences';
import type { WorldUniforms } from './world';

interface Delivery {
  x: number;
  y: number;
  t: number;
  eta: number;
  landed: number;
}

interface Kite {
  x: number;
  y: number;
  t: number;
  life: number;
}

const PLANE_HEIGHT = 7.5;
const KITE_HEIGHT = 5.2;
/** The plane passes over the drop point at this share of the waiting time. */
const RELEASE = 0.42;

/** Support calls: a paper plane with a parcel, and a glowing kite that hangs over the map. */
export class CallView {
  readonly group = new THREE.Group();
  private readonly deliveries: Delivery[] = [];
  readonly kites: Kite[] = [];
  private readonly batches: Record<'plane' | 'parcel' | 'chute' | 'kite', ModelBatch>;
  private readonly m = new THREE.Matrix4();
  private readonly inst = new Instance();
  private time = 0;

  constructor(world: WorldUniforms, private readonly effects: Effects, private readonly ground: (x: number, y: number) => number) {
    const make = (key: string, model: () => ReturnType<typeof parcel>) => new ModelBatch(cachedModel(`fx:${key}`, model), world, { capacity: 2, doubleSide: key === 'plane' });
    this.batches = { plane: make('plane', paperPlane), parcel: make('parcel', parcel), chute: make('chute', parachute), kite: make('kite', flareKite) };
    for (const b of Object.values(this.batches)) this.group.add(b.group);
  }

  onEvent(e: SimEvent): void {
    if (e.type !== 'supportCalled' || e.faction !== 'player') return;
    if (e.support === 'airmail') this.deliveries.push({ x: e.x, y: e.y, t: 0, eta: Math.max(1, e.eta), landed: 0 });
    else this.kites.push({ x: e.x, y: e.y, t: -Math.max(0.2, e.eta), life: SUPPORT_DEFS[e.support].reveal?.seconds ?? 20 });
  }

  update(dt: number): void {
    const { batches, m, inst } = this;
    this.time += dt;
    for (const b of Object.values(batches)) b.begin();
    let n = 0;
    for (const d of this.deliveries) {
      d.t += dt;
      if (d.t >= d.eta + 2.2) continue;
      this.deliveries[n++] = d;
      const floor = this.ground(d.x, d.y);
      const k = d.t / d.eta;
      // In from the west, out to the east, nose dipping as it lets go.
      const px = d.x + (k - RELEASE) * 46;
      if (k < 1.05) {
        const dip = Math.max(0, 1 - Math.abs(k - RELEASE) * 6);
        inst.reset();
        batches.plane.push(composeMatrix(m, px, floor + PLANE_HEIGHT - dip * 0.8, d.y - 0.3, 0, -0.12 * dip + 0.04 * Math.sin(this.time * 3), 0.1 * Math.sin(this.time * 2.1), 1.5), inst);
      }
      if (k < RELEASE) continue;
      const f = Math.min(1, (k - RELEASE) / (1 - RELEASE));
      const h = floor + (1 - f) * (PLANE_HEIGHT - 0.8);
      const sway = Math.sin(this.time * 2.4) * 0.35 * (1 - f);
      inst.reset();
      if (f < 1) {
        const open = Math.min(1, f * 5);
        batches.chute.push(composeMatrix(m, d.x + sway, h, d.y, 0.4, 0, sway * 0.4, open, 0.5 + 0.5 * open, open), inst);
        inst.reset();
        batches.parcel.push(composeMatrix(m, d.x + sway * 0.8, h, d.y, 0.4 + f, 0, -sway * 0.3), inst);
        continue;
      }
      if (!d.landed) this.effects.dust(d.x, d.y, 8, 0.45);
      d.landed += dt;
      if (d.landed < 1.3) batches.parcel.push(composeMatrix(m, d.x, floor, d.y, 1.4, 0, 0, 1, 1 - 0.18 * Math.max(0, 1 - d.landed * 5), 1), inst);
      else if (d.landed - dt < 1.3) {
        this.effects.shatter(d.x, floor + 0.4, d.y, 14, [[0.58, 0.04, 0.02], [0.8, 0.45, 0.02], [0.03, 0.21, 0.52], [0.48, 0.25, 0.09]], 0.2, 3.4);
        this.effects.ring(d.x, floor + 0.5, d.y, 1.8, [1.3, 0.95, 0.25], 0.5);
      }
    }
    this.deliveries.length = n;
    n = 0;
    for (const k of this.kites) {
      k.t += dt;
      if (k.t >= k.life) continue;
      this.kites[n++] = k;
      const floor = this.ground(k.x, k.y);
      const rise = k.t < 0 ? 1 + k.t / 1.5 : 1;
      const fade = Math.min(1, (k.life - k.t) / 1.5);
      const h = floor + KITE_HEIGHT * Math.max(0, rise) * (0.4 + 0.6 * fade) + Math.sin(this.time * 1.7) * 0.2;
      inst.reset();
      inst.lamp = fade * (0.85 + 0.15 * Math.sin(this.time * 13));
      batches.kite.push(composeMatrix(m, k.x, h, k.y, Math.sin(this.time * 0.9) * 0.3, 0, Math.sin(this.time * 1.3) * 0.2, 1.35), inst);
      if (Math.random() < dt * 14 * fade) this.effects.emit({ x: k.x + (Math.random() - 0.5) * 0.6, y: h - 1, z: k.y, vy: -0.8, gravity: 0.6, life: 1.4, size: 0.09, color: [2, 1.1, 0.3], add: 1 });
      if (Math.random() < dt * 5) this.effects.emit({ x: k.x, y: h, z: k.y + 0.2, life: 0.5, size: 1.5, color: [0.75, 0.42, 0.12], add: 1, alpha: 0.35 * fade });
    }
    this.kites.length = n;
    for (const b of Object.values(batches)) b.end();
  }

  lamps(out: Lamp[]): void {
    for (const k of this.kites) if (k.t > -0.4 && k.t < k.life - 0.8) out.push({ x: k.x, y: k.y, radius: SUPPORT_DEFS.flare.reveal!.radius, color: '#ffc98a', strength: 0.85 });
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const b of Object.values(this.batches)) b.dispose();
  }
}
