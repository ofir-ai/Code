import { cos, hypot, sin, sq } from './dmath';
import type { Vec2 } from './types';
import { valueNoise } from './rng';

/**
 * Map authoring format plus the one rasteriser that the simulation, the
 * renderer and the campaign validator all use, so that what is drawn, what
 * blocks movement and what missions assume can never drift apart.
 */

export const SURFACES = [
  'lawn',
  'dirt',
  'sand',
  'patio',
  'mulch',
  'mud',
  'tallgrass',
  'water',
  'moss',
  'wood',
  'stone',
  'earth',
  'tile',
  'carpet',
  'rug',
] as const;
export type Surface = (typeof SURFACES)[number];

export interface SurfaceDef {
  /** Speed multiplier; 0 = impassable. */
  speed: number;
  buildable: boolean;
  /** Units inside can only be seen from close range. */
  conceals: boolean;
}

export const SURFACE_DEFS: Record<Surface, SurfaceDef> = {
  lawn: { speed: 1, buildable: true, conceals: false },
  dirt: { speed: 1, buildable: true, conceals: false },
  sand: { speed: 0.95, buildable: true, conceals: false },
  patio: { speed: 1.1, buildable: true, conceals: false },
  mulch: { speed: 0.92, buildable: true, conceals: false },
  mud: { speed: 0.65, buildable: false, conceals: false },
  tallgrass: { speed: 0.85, buildable: false, conceals: true },
  water: { speed: 0, buildable: false, conceals: false },
  moss: { speed: 1, buildable: true, conceals: false },
  wood: { speed: 1.05, buildable: true, conceals: false },
  stone: { speed: 1.1, buildable: true, conceals: false },
  /** Solid ground between tunnels. Stands up as a wall. */
  earth: { speed: 0, buildable: false, conceals: false },
  // Indoors
  tile: { speed: 1.1, buildable: true, conceals: false },
  carpet: { speed: 0.92, buildable: true, conceals: false },
  rug: { speed: 0.97, buildable: true, conceals: false },
};

/** How far solid earth rises above the tunnel floor. */
export const EARTH_WALL = 2.7;

export type PatchDef = {
  surface: Surface;
  /** Edge wobble in tiles, default 0.8. Use 0 for crisp man-made edges. */
  rough?: number;
} & (
  | { shape: 'circle'; x: number; y: number; r: number }
  | { shape: 'rect'; x: number; y: number; w: number; h: number }
  | { shape: 'path'; points: Vec2[]; width: number }
);

/** Smooth mound (or hollow, with negative height). Flat inside `plateau`*r. */
export interface HillDef {
  x: number;
  y: number;
  r: number;
  height: number;
  /** 0..0.95, default 0.4 */
  plateau?: number;
}

/** A garden hose, or indoors a power cable, lying on the ground. Blocks movement along its length. */
export interface HoseDef {
  points: Vec2[];
  color?: 'green' | 'yellow' | 'blue' | 'cable';
}
export const HOSE_RADIUS = 0.55;

export interface PropShape {
  /** Collision: circle radius or rectangle in tiles at scale 1. null = decoration only. */
  shape: { kind: 'circle'; r: number } | { kind: 'rect'; w: number; h: number } | null;
  /** Gives ranged protection to units standing right next to it. */
  cover: boolean;
  /** Approximate visual height in tiles. */
  height: number;
  /** Rect props marked true may override w/h per instance. */
  resizable?: boolean;
}

export const PROP_DEFS = {
  // Big landmarks and choke points
  flowerpot: { shape: { kind: 'circle', r: 3 }, cover: false, height: 5 },
  flowerpotSmall: { shape: { kind: 'circle', r: 1.7 }, cover: true, height: 2.6 },
  flowerpotTipped: { shape: { kind: 'rect', w: 6, h: 4.4 }, cover: true, height: 4 },
  wateringCan: { shape: { kind: 'rect', w: 5.5, h: 3.6 }, cover: false, height: 5 },
  bucket: { shape: { kind: 'circle', r: 2.4 }, cover: false, height: 4 },
  gnome: { shape: { kind: 'circle', r: 1.6 }, cover: true, height: 6 },
  ball: { shape: { kind: 'circle', r: 2.2 }, cover: false, height: 4.4 },
  boot: { shape: { kind: 'rect', w: 6, h: 2.6 }, cover: true, height: 5 },
  sprinkler: { shape: { kind: 'circle', r: 1.2 }, cover: true, height: 2.4 },
  lantern: { shape: { kind: 'circle', r: 1.1 }, cover: true, height: 4 },
  bowl: { shape: { kind: 'circle', r: 2.8 }, cover: false, height: 1.6 },
  mushroom: { shape: { kind: 'circle', r: 0.7 }, cover: true, height: 1.8 },
  stump: { shape: { kind: 'circle', r: 2.6 }, cover: true, height: 2 },
  // Walls and structural pieces
  benchLeg: { shape: { kind: 'rect', w: 2, h: 2 }, cover: true, height: 9 },
  /** Bench seat overhead: decoration, no collision, rendered see-through. */
  benchSeat: { shape: null, cover: false, height: 9, resizable: true },
  planterBox: { shape: { kind: 'rect', w: 8, h: 3 }, cover: false, height: 2.4, resizable: true },
  fence: { shape: { kind: 'rect', w: 10, h: 1 }, cover: false, height: 7, resizable: true },
  brick: { shape: { kind: 'rect', w: 3.4, h: 1.7 }, cover: true, height: 1.2 },
  log: { shape: { kind: 'rect', w: 7, h: 1.6 }, cover: true, height: 1.5, resizable: true },
  stick: { shape: { kind: 'rect', w: 5, h: 0.8 }, cover: true, height: 0.5, resizable: true },
  rake: { shape: { kind: 'rect', w: 12, h: 1 }, cover: true, height: 0.8 },
  trowel: { shape: { kind: 'rect', w: 6, h: 1.4 }, cover: true, height: 0.9 },
  // Toy blocks and small cover
  toyBlock: { shape: { kind: 'rect', w: 2, h: 2 }, cover: true, height: 2 },
  blockWall: { shape: { kind: 'rect', w: 4, h: 2 }, cover: true, height: 2, resizable: true },
  blockTower: { shape: { kind: 'rect', w: 2, h: 2 }, cover: true, height: 5 },
  dice: { shape: { kind: 'rect', w: 1, h: 1 }, cover: true, height: 1 },
  domino: { shape: { kind: 'rect', w: 1.6, h: 0.7 }, cover: true, height: 1.5 },
  crayon: { shape: { kind: 'rect', w: 4, h: 0.7 }, cover: true, height: 0.6 },
  rock: { shape: { kind: 'circle', r: 1.4 }, cover: true, height: 1.6 },
  pebble: { shape: { kind: 'circle', r: 0.6 }, cover: true, height: 0.6 },
  pinecone: { shape: { kind: 'circle', r: 1.1 }, cover: true, height: 1.8 },
  acorn: { shape: { kind: 'circle', r: 0.6 }, cover: true, height: 1 },
  marble: { shape: { kind: 'circle', r: 0.6 }, cover: true, height: 1.1 },
  eggshell: { shape: { kind: 'circle', r: 1.2 }, cover: true, height: 1.3 },
  appleCore: { shape: { kind: 'circle', r: 1.1 }, cover: true, height: 2.2 },
  orangePeel: { shape: { kind: 'circle', r: 1.3 }, cover: true, height: 0.8 },
  // Shed and underground
  paintCan: { shape: { kind: 'circle', r: 1.7 }, cover: true, height: 3.4 },
  crate: { shape: { kind: 'rect', w: 6, h: 4 }, cover: false, height: 4, resizable: true },
  shelf: { shape: { kind: 'rect', w: 12, h: 2.4 }, cover: false, height: 8, resizable: true },
  workLamp: { shape: { kind: 'circle', r: 1.3 }, cover: true, height: 5 },
  root: { shape: { kind: 'rect', w: 6, h: 1.1 }, cover: true, height: 1.4, resizable: true },
  glowcap: { shape: { kind: 'circle', r: 0.5 }, cover: false, height: 1.5 },
  cocoon: { shape: { kind: 'circle', r: 0.8 }, cover: true, height: 1.7 },
  antEgg: { shape: null, cover: false, height: 0.6 },
  // Inside the house
  chairLeg: { shape: { kind: 'circle', r: 1.1 }, cover: true, height: 14 },
  /** A run of kitchen units, a sideboard, a fridge: anything that reaches the ceiling as far as a toy can tell. */
  cupboard: { shape: { kind: 'rect', w: 12, h: 4 }, cover: false, height: 8, resizable: true },
  book: { shape: { kind: 'rect', w: 6, h: 4.4 }, cover: true, height: 1.6 },
  mug: { shape: { kind: 'circle', r: 1.8 }, cover: true, height: 3.4 },
  jar: { shape: { kind: 'circle', r: 1.6 }, cover: true, height: 3.8 },
  spoon: { shape: { kind: 'rect', w: 6.6, h: 1.4 }, cover: true, height: 0.8 },
  cerealBox: { shape: { kind: 'rect', w: 8, h: 5 }, cover: true, height: 2.4 },
  sugarCube: { shape: { kind: 'rect', w: 1.1, h: 1.1 }, cover: true, height: 1.1 },
  slipper: { shape: { kind: 'rect', w: 6.6, h: 2.8 }, cover: true, height: 2.2 },
  cushion: { shape: { kind: 'rect', w: 8, h: 8 }, cover: true, height: 2.6 },
  yarn: { shape: { kind: 'circle', r: 2 }, cover: true, height: 4 },
  powerStrip: { shape: { kind: 'rect', w: 8, h: 1.8 }, cover: true, height: 1.3 },
  toyTrain: { shape: { kind: 'rect', w: 8.4, h: 2.2 }, cover: true, height: 2.8 },
  cereal: { shape: null, cover: false, height: 0.25 },
  dust: { shape: null, cover: false, height: 0.6 },
  paperclip: { shape: null, cover: false, height: 0.1 },
  // Decoration only
  leaf: { shape: null, cover: false, height: 0.1 },
  clover: { shape: null, cover: false, height: 0.6 },
  daisy: { shape: null, cover: false, height: 2.2 },
  grassTuft: { shape: null, cover: false, height: 1.6 },
  bottleCap: { shape: null, cover: false, height: 0.2 },
  twig: { shape: null, cover: false, height: 0.2 },
  petal: { shape: null, cover: false, height: 0.1 },
} as const satisfies Record<string, PropShape>;
export type PropKind = keyof typeof PROP_DEFS;

export interface PropDef {
  kind: PropKind;
  x: number;
  y: number;
  /** Radians. */
  rot?: number;
  scale?: number;
  /** Only for resizable props. */
  w?: number;
  h?: number;
  /** Colour/shape variation picked by the renderer. */
  variant?: number;
}

export interface MapDef {
  width: number;
  height: number;
  seed: number;
  base: Surface;
  patches: PatchDef[];
  hills: HillDef[];
  hoses: HoseDef[];
  props: PropDef[];
  /** The south-eastern half is the north-western one turned around, to the tile. For battles. */
  twin?: boolean;
  /** What lies beyond the map edge, for the renderer. */
  backdrop: 'fence' | 'hedge' | 'patio' | 'house' | 'garden' | 'shed' | 'earth' | 'kitchen' | 'lounge' | 'playroom';
}

export interface TerrainGrid {
  readonly width: number;
  readonly height: number;
  /** Index into SURFACES per tile. */
  readonly surface: Uint8Array;
  /** 1 where props, hoses, deep water or the outer border block movement. */
  readonly blocked: Uint8Array;
  /** 1 on open tiles adjacent to cover props. */
  readonly cover: Uint8Array;
  /** 1 for tall grass. */
  readonly conceal: Uint8Array;
  /** Movement speed multiplier per tile. */
  readonly speed: Float32Array;
  /** Vertex heights, (width+1)*(height+1), row-major. */
  readonly elevation: Float32Array;
}

export function propExtent(p: PropDef): PropShape['shape'] {
  const def: PropShape = PROP_DEFS[p.kind];
  if (!def.shape) return null;
  const s = p.scale ?? 1;
  if (def.shape.kind === 'circle') return { kind: 'circle', r: def.shape.r * s };
  return {
    kind: 'rect',
    w: (def.resizable && p.w ? p.w : def.shape.w) * s,
    h: (def.resizable && p.h ? p.h : def.shape.h) * s,
  };
}

function segmentDistance(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len));
  return hypot(px - a.x - dx * t, py - a.y - dy * t);
}

/** Catmull-Rom resample so hoses and paths curve naturally. */
export function smoothPath(points: readonly Vec2[], perSegment = 8): Vec2[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const out: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

function pathDistance(px: number, py: number, pts: readonly Vec2[]): number {
  let best = Infinity;
  if (pts.length === 1) return hypot(px - pts[0].x, py - pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, segmentDistance(px, py, pts[i], pts[i + 1]));
  return best;
}

export function rasterizeMap(map: MapDef): TerrainGrid {
  const { width: w, height: h, seed } = map;
  const surface = new Uint8Array(w * h).fill(SURFACES.indexOf(map.base));
  const blocked = new Uint8Array(w * h);
  const cover = new Uint8Array(w * h);
  const conceal = new Uint8Array(w * h);
  const speed = new Float32Array(w * h);
  const elevation = new Float32Array((w + 1) * (h + 1));

  map.patches.forEach((p, index) => {
    const rough = p.rough ?? 0.8;
    const id = SURFACES.indexOf(p.surface);
    const pts = p.shape === 'path' ? smoothPath(p.points) : [];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = i + 0.5;
        const y = j + 0.5;
        const wobble = rough === 0 ? 0 : (valueNoise(x * 0.35, y * 0.35, seed + index * 31) - 0.5) * 2 * rough;
        let d: number; // signed distance, negative inside
        if (p.shape === 'circle') d = hypot(x - p.x, y - p.y) - p.r;
        else if (p.shape === 'rect') d = Math.max(p.x - x, x - (p.x + p.w), p.y - y, y - (p.y + p.h));
        else d = pathDistance(x, y, pts) - p.width / 2;
        if (d + wobble < 0) surface[j * w + i] = id;
      }
    }
  });

  for (let j = 0; j <= h; j++) {
    for (let i = 0; i <= w; i++) {
      let z = (valueNoise(i * 0.12, j * 0.12, seed + 7) - 0.5) * 0.35 + (valueNoise(i * 0.4, j * 0.4, seed + 9) - 0.5) * 0.08;
      for (const hill of map.hills) {
        const d = hypot(i - hill.x, j - hill.y) / hill.r;
        if (d >= 1) continue;
        const plateau = hill.plateau ?? 0.4;
        const t = d <= plateau ? 1 : 1 - (d - plateau) / (1 - plateau);
        z += hill.height * t * t * (3 - 2 * t);
      }
      elevation[j * (w + 1) + i] = z;
    }
  }

  const solidEarth = SURFACES.indexOf('earth');
  if (surface.includes(solidEarth)) {
    // A corner rises only where all the ground around it is solid, so walls
    // stand on the first solid row and tunnel floors stay level.
    const solid = (i: number, j: number) => i < 0 || j < 0 || i >= w || j >= h || surface[j * w + i] === solidEarth;
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++)
        if (solid(i - 1, j - 1) && solid(i, j - 1) && solid(i - 1, j) && solid(i, j)) elevation[j * (w + 1) + i] += EARTH_WALL + (valueNoise(i * 0.45, j * 0.45, seed + 13) - 0.5) * 0.9;
  }

  const block = (i: number, j: number) => {
    if (i >= 0 && j >= 0 && i < w && j < h) blocked[j * w + i] = 1;
  };
  const coverMask = new Uint8Array(w * h);

  for (const p of map.props) {
    const shape = propExtent(p);
    if (!shape) continue;
    const def: PropShape = PROP_DEFS[p.kind];
    const reach = shape.kind === 'circle' ? shape.r : hypot(shape.w, shape.h) / 2;
    const ca = cos(-(p.rot ?? 0));
    const sa = sin(-(p.rot ?? 0));
    let any = false;
    for (let j = Math.floor(p.y - reach - 1); j <= Math.ceil(p.y + reach + 1); j++) {
      for (let i = Math.floor(p.x - reach - 1); i <= Math.ceil(p.x + reach + 1); i++) {
        if (i < 0 || j < 0 || i >= w || j >= h) continue;
        const dx = i + 0.5 - p.x;
        const dy = j + 0.5 - p.y;
        let inside: boolean;
        if (shape.kind === 'circle') inside = dx * dx + dy * dy < sq(shape.r + 0.1);
        else {
          const lx = dx * ca - dy * sa;
          const ly = dx * sa + dy * ca;
          inside = Math.abs(lx) < shape.w / 2 + 0.1 && Math.abs(ly) < shape.h / 2 + 0.1;
        }
        if (inside) {
          any = true;
          block(i, j);
          if (def.cover) coverMask[j * w + i] = 1;
        }
      }
    }
    if (!any) {
      block(Math.floor(p.x), Math.floor(p.y));
      if (def.cover && p.x >= 0 && p.y >= 0 && p.x < w && p.y < h) coverMask[Math.floor(p.y) * w + Math.floor(p.x)] = 1;
    }
  }

  for (const hose of map.hoses) {
    // Sample densely so the blocked band is 4-connected: diagonal gaps would
    // let units slip through.
    const pts = smoothPath(hose.points, 10);
    for (let s = 0; s < pts.length - 1; s++) {
      const len = hypot(pts[s + 1].x - pts[s].x, pts[s + 1].y - pts[s].y);
      const steps = Math.max(1, Math.ceil(len / 0.1));
      for (let k = 0; k <= steps; k++) {
        const x = pts[s].x + ((pts[s + 1].x - pts[s].x) * k) / steps;
        const y = pts[s].y + ((pts[s + 1].y - pts[s].y) * k) / steps;
        block(Math.floor(x), Math.floor(y));
        if (Math.floor(x + 0.12) !== Math.floor(x)) block(Math.floor(x + 0.12), Math.floor(y));
        if (Math.floor(y + 0.12) !== Math.floor(y)) block(Math.floor(x), Math.floor(y + 0.12));
      }
    }
  }

  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const def = SURFACE_DEFS[SURFACES[surface[k]]];
      if (def.speed === 0 || i === 0 || j === 0 || i === w - 1 || j === h - 1) blocked[k] = 1;
      speed[k] = def.speed;
      conceal[k] = def.conceals ? 1 : 0;
    }
  }
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      if (blocked[k]) continue;
      for (let dj = -1; dj <= 1 && !cover[k]; dj++)
        for (let di = -1; di <= 1; di++) if (coverMask[(j + dj) * w + i + di]) cover[k] = 1;
    }
  }

  if (map.twin) for (const grid of [surface, blocked, cover, conceal, speed, elevation]) for (let k = 0, m = grid.length - 1; k < m; k++, m--) grid[m] = grid[k];
  return { width: w, height: h, surface, blocked, cover, conceal, speed, elevation };
}

/** Bilinear ground height at a world position. */
export function elevationAt(t: TerrainGrid, x: number, y: number): number {
  const cx = Math.max(0, Math.min(t.width - 0.001, x));
  const cy = Math.max(0, Math.min(t.height - 0.001, y));
  const i = Math.floor(cx);
  const j = Math.floor(cy);
  const fx = cx - i;
  const fy = cy - j;
  const s = t.width + 1;
  const e = t.elevation;
  const a = e[j * s + i];
  const b = e[j * s + i + 1];
  const c = e[(j + 1) * s + i];
  const d = e[(j + 1) * s + i + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function surfaceAt(t: TerrainGrid, x: number, y: number): Surface {
  const i = Math.max(0, Math.min(t.width - 1, Math.floor(x)));
  const j = Math.max(0, Math.min(t.height - 1, Math.floor(y)));
  return SURFACES[t.surface[j * t.width + i]];
}
