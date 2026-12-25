import * as THREE from 'three';
import { PROP_DEFS, smoothPath, type HoseDef, type MapDef, type PropDef, type PropShape, type TerrainGrid } from '../../shared/terrain';
import { Instance, ModelBatch, composeMatrix } from './material';
import { ModelBuilder, type V3 } from './geo';
import { propKey, propSize, propVariant } from './models-props';
import { PIECE, backdropPieces } from './models-backdrop';
import { TOY } from './palette';
import { cachedModel, propModel } from './cache';
import { groundAt } from './terrain';
import type { Lamp } from './lamps';
import type { WorldUniforms } from './world';

export interface ViewRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Placed {
  matrix: THREE.Matrix4;
  x: number;
  y: number;
  /** Bounding radius on the ground. */
  r: number;
  height: number;
  opacity: number;
  seat: { w: number; h: number; cos: number; sin: number } | null;
}

interface PropGroup {
  batch: ModelBatch;
  items: Placed[];
  spins: boolean;
  bench: boolean;
  /** Tall enough to hide a soldier standing behind it. */
  tall: boolean;
}

const HOSE_COLORS = { green: '#2f8a48', yellow: '#dda61c', blue: '#2f74ad', cable: '#2c2c2e' } as const;
const HOSE_STRIPES = { green: '#4fae68', yellow: '#f3c94e', blue: '#5b9bd0', cable: '#4a4a4e' } as const;

/** Everything that never moves: props, hoses and the world beyond the map. */
export class SceneryView {
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  /** Bench lamps are switched on by the mission, not by the clock. */
  private benchLight = false;
  private readonly props: PropGroup[] = [];
  private readonly backdrop: PropGroup[] = [];
  private readonly hoses: ModelBatch[] = [];
  private readonly inst = new Instance();

  constructor(private readonly map: MapDef, private readonly grid: TerrainGrid, private readonly world: WorldUniforms) {
    const groups = new Map<string, PropGroup>();
    for (const p of map.props) {
      const key = propKey(p);
      let g = groups.get(key);
      if (!g) {
        const model = propModel(p);
        const seat = p.kind === 'benchSeat';
        const def: PropShape = PROP_DEFS[p.kind];
        g = {
          batch: new ModelBatch(model, world, { capacity: 4, transparent: seat, renderOrder: seat ? 9 : 4, castShadow: def.height > 0.15 }),
          items: [],
          spins: p.kind === 'sprinkler',
          bench: p.kind === 'workLamp',
          tall: !seat && model.height * (p.scale ?? 1) > 2.3,
        };
        groups.set(key, g);
        this.props.push(g);
        this.group.add(g.batch.group);
      }
      g.items.push(this.place(p, g.batch.model.radius, g.batch.model.height));
      if (p.kind === 'lantern') this.lamps.push({ x: p.x, y: p.y, radius: 9 * (p.scale ?? 1), color: '#ffc878', strength: 0.75 });
      // Spore light: enough to see by, no help against anything.
      else if (p.kind === 'glowcap') this.lamps.push({ x: p.x, y: p.y, radius: 3.6 * (p.scale ?? 1), color: ['#2f8f68', '#4a8f3c', '#2a827c'][propVariant(p) % 3], strength: 0.75 });
    }
    map.hoses.forEach((h) => this.addHose(h));
    this.addBackdrop();
  }

  private place(p: PropDef, radius: number, height: number): Placed {
    const s = p.scale ?? 1;
    const rot = p.rot ?? 0;
    const { w, h } = propSize(p);
    // Sink slightly so nothing floats on a slope.
    let y = Infinity;
    const reach = Math.min(radius * s, Math.max(w, h) * 0.5 * s) * 0.7;
    for (const [dx, dy] of [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]]) y = Math.min(y, groundAt(this.grid, p.x + dx, p.y + dy));
    const flat = PROP_DEFS[p.kind].height < 0.3;
    const matrix = composeMatrix(new THREE.Matrix4(), p.x, (flat ? groundAt(this.grid, p.x, p.y) : y) - (flat ? 0 : 0.04), p.y, rot, 0, 0, s);
    return {
      matrix, x: p.x, y: p.y, r: radius * s, height: height * s, opacity: 1,
      seat: p.kind === 'benchSeat' ? { w: (w * s) / 2, h: (h * s) / 2, cos: Math.cos(rot), sin: Math.sin(rot) } : null,
    };
  }

  private addHose(h: HoseDef): void {
    const pts = smoothPath(h.points, 6);
    const { width, height } = this.map;
    // Hoses that touch the border keep going out of sight.
    const extend = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      if (Math.min(a.x, a.y, width - a.x, height - a.y) > 1.5) return null;
      const l = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      return { x: a.x + ((a.x - b.x) / l) * 26, y: a.y + ((a.y - b.y) / l) * 26 };
    };
    if (pts.length < 2) return;
    const start = extend(pts[0], pts[1]);
    const end = extend(pts[pts.length - 1], pts[pts.length - 2]);
    if (start) pts.unshift(start);
    if (end) pts.push(end);
    const b = new ModelBuilder();
    const r = 0.5;
    const line: V3[] = pts.map((p) => [p.x, groundAt(this.grid, p.x, p.y) + r * 0.86, p.y]);
    b.tube(line, r, { color: HOSE_COLORS[h.color ?? 'green'], rough: 0.2 }, line.length * 3, 12);
    // Raised guide stripe along the top.
    b.tube(line.map(([x, y, z]): V3 => [x, y + r * 0.62, z]), r * 0.46, { color: HOSE_STRIPES[h.color ?? 'green'], rough: 0.24 }, line.length * 3, 8);
    for (const [k, other, out] of [[0, 1, start], [line.length - 1, line.length - 2, end]] as const) {
      if (out) continue;
      const a = line[k];
      const c = line[other];
      const l = Math.hypot(a[0] - c[0], a[2] - c[2]) || 1;
      const dx = (a[0] - c[0]) / l;
      const dz = (a[2] - c[2]) / l;
      b.limb([a[0] - dx * 0.2, a[1], a[2] - dz * 0.2], [a[0] + dx * 0.7, a[1], a[2] + dz * 0.7], 0.6, TOY.brass, 0.52, 12);
    }
    const batch = new ModelBatch(b.build(), this.world, { capacity: 1 });
    batch.begin();
    batch.push(new THREE.Matrix4(), this.inst.reset());
    batch.end();
    this.hoses.push(batch);
    this.group.add(batch.group);
  }

  private addBackdrop(): void {
    const { map } = this;
    const { backdrop } = map;
    if (backdrop === 'earth') return;
    let built: ReturnType<typeof backdropPieces> | null = null;
    const source = () => (built ??= backdropPieces(backdrop));
    const make = (side: 'front' | 'side') =>
      [0, 1, 2].map((v): PropGroup => ({
        batch: new ModelBatch(cachedModel(`bd:${backdrop}:${side}${v}`, () => source()[side][v]), this.world, { capacity: 4, castShadow: false }),
        items: [], spins: false, bench: false, tall: false,
      }));
    const front = make('front');
    const side = make('side');
    this.backdrop.push(...front, ...side);
    for (const g of this.backdrop) this.group.add(g.batch.group);
    const add = (g: PropGroup, x: number, y: number, facing: number) => {
      g.items.push({ matrix: composeMatrix(new THREE.Matrix4(), x, -0.1, y, facing), x, y, r: g.batch.model.radius, height: g.batch.model.height, opacity: 1, seat: null });
    };
    const gap = 3.4;
    const nx = Math.ceil((map.width + 48) / PIECE);
    const x0 = map.width / 2 - ((nx - 1) * PIECE) / 2;
    for (let i = 0; i < nx; i++) add(front[(i * 2 + map.seed) % 3], x0 + i * PIECE, -gap, 0);
    // Sides face inwards; the south stays open so nothing blocks the camera.
    const ny = Math.ceil((map.height + gap + 6) / PIECE);
    for (let i = 0; i < ny; i++) {
      const y = -gap + (i + 0.5) * PIECE;
      add(side[(i + map.seed) % 3], -gap - 1, y, -Math.PI / 2);
      add(side[(i + 1 + map.seed) % 3], map.width + gap + 1, y, Math.PI / 2);
    }
  }

  setBenchLight(on: boolean): void {
    if (on === this.benchLight) return;
    this.benchLight = on;
    for (const p of this.map.props) if (p.kind === 'workLamp') this.lamps.push({ x: p.x + 1, y: p.y + 1, radius: 30, color: '#ffd9a0', strength: 0.9 });
  }

  /** `watch` lists x,y pairs that tall props must not hide. */
  update(view: ViewRect, time: number, dt: number, watch: readonly number[], watchCount: number): void {
    for (const g of this.props) this.fill(g, view, time, dt, watch, watchCount);
    for (const g of this.backdrop) this.fill(g, view, time, dt, watch, 0);
  }

  private fill(g: PropGroup, view: ViewRect, time: number, dt: number, watch: readonly number[], watchCount: number): void {
    const { inst } = this;
    g.batch.begin();
    for (const p of g.items) {
      // Tall pieces north of the view lean into it; shadows reach sideways.
      const pad = p.r + p.height * 0.9;
      if (p.x + pad < view.x0 || p.x - pad > view.x1 || p.y + pad < view.y0 || p.y - pad > view.y1) continue;
      inst.reset();
      if (g.tall || p.seat) {
        let hides = false;
        for (let i = 0; i < watchCount && !hides; i += 2) {
          const dx = watch[i] - p.x;
          const dy = watch[i + 1] - p.y;
          if (p.seat) {
            // Seats sit 9 tiles up, so they cover the ground to their north.
            const sy = dy + 6;
            const lx = dx * p.seat.cos + sy * p.seat.sin;
            const ly = -dx * p.seat.sin + sy * p.seat.cos;
            hides = Math.abs(lx) < p.seat.w + 1.5 && Math.abs(ly) < p.seat.h + 2.5;
          } else hides = Math.abs(dx) < p.r * 0.95 && dy < -p.r * 0.35 && dy > -p.r - p.height * 0.62;
        }
        const goal = p.seat ? (hides ? 0.16 : 0.5) : hides ? 0.42 : 1;
        p.opacity += (goal - p.opacity) * Math.min(1, dt * 7);
        if (Math.abs(p.opacity - goal) < 0.01) p.opacity = goal;
        inst.opacity = p.opacity;
      }
      if (g.spins) inst.spin = time;
      if (g.bench) inst.lamp = this.benchLight ? 1 : 0;
      g.batch.push(p.matrix, inst);
    }
    g.batch.end();
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const g of this.props) g.batch.dispose();
    for (const g of this.backdrop) g.batch.dispose();
    for (const h of this.hoses) h.dispose();
  }
}
