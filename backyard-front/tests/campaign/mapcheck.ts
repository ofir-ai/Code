import { BUILDING_DEFS, NODE_DEFS, UNIT_DEFS } from '../../src/shared/catalog';
import type { MissionDef, UnitSpawn } from '../../src/shared/mission';
import { SURFACES, SURFACE_DEFS, rasterizeMap, type TerrainGrid } from '../../src/shared/terrain';
import type { BuildingType, Vec2 } from '../../src/shared/types';

/** Static view of a mission's map with its starting buildings and nodes on it. */
export interface MapCheck {
  terrain: TerrainGrid;
  /** Terrain plus buildings and resource nodes. */
  solid: Uint8Array;
  /** As `solid`, but dirt mounds are open, as if already cleared. */
  cleared: Uint8Array;
}

export function inspectMap(m: MissionDef): MapCheck {
  const terrain = rasterizeMap(m.map);
  const cleared = terrain.blocked.slice();
  const w = terrain.width;
  const fill = (grid: Uint8Array, tx: number, ty: number, size: number) => {
    for (let j = ty; j < ty + size; j++) for (let i = tx; i < tx + size; i++) if (i >= 0 && j >= 0 && i < w && j < terrain.height) grid[j * w + i] = 1;
  };
  const buildings = [...m.start.buildings, ...m.triggers.flatMap((t) => t.do.flatMap((a) => (a.kind === 'spawnBuildings' ? a.buildings : [])))];
  for (const n of m.start.nodes) {
    const r = NODE_DEFS[n.node].radius;
    for (let j = Math.floor(n.y - r); j <= n.y + r; j++)
      for (let i = Math.floor(n.x - r); i <= n.x + r; i++) if (Math.hypot(i + 0.5 - n.x, j + 0.5 - n.y) < r) cleared[j * w + i] = 1;
  }
  for (const b of buildings) if (b.building !== 'mound') fill(cleared, b.tx, b.ty, BUILDING_DEFS[b.building].size);
  const solid = cleared.slice();
  for (const b of buildings) if (b.building === 'mound') fill(solid, b.tx, b.ty, BUILDING_DEFS[b.building].size);
  return { terrain, solid, cleared };
}

/** Tiles where a unit of the given radius can stand without overlapping anything solid. */
export function standable(grid: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const reach = Math.ceil(radius);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (grid[j * w + i]) continue;
      let ok = 1;
      for (let dj = -reach; dj <= reach && ok; dj++) {
        for (let di = -reach; di <= reach; di++) {
          const a = i + di;
          const b = j + dj;
          if (a >= 0 && b >= 0 && a < w && b < h && !grid[b * w + a]) continue;
          // Distance from the tile centre to the solid tile's square.
          const gap = Math.hypot(Math.max(0, Math.abs(di) - 0.5), Math.max(0, Math.abs(dj) - 0.5));
          if (gap < radius) ok = 0;
        }
      }
      out[j * w + i] = ok;
    }
  }
  return out;
}

/** Walking distance in tiles from `start` to every reachable tile, -1 elsewhere. */
export function flood(open: Uint8Array, w: number, h: number, start: Vec2): Int32Array {
  const dist = new Int32Array(w * h).fill(-1);
  const s = Math.floor(start.y) * w + Math.floor(start.x);
  if (!open[s]) return dist;
  dist[s] = 0;
  const queue = [s];
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q];
    const i = k % w;
    for (const [dk, ok] of [[1, i < w - 1], [-1, i > 0], [w, k + w < w * h], [-w, k >= w]] as const) {
      if (!ok || dist[k + dk] !== -1 || !open[k + dk]) continue;
      dist[k + dk] = dist[k] + 1;
      queue.push(k + dk);
    }
  }
  return dist;
}

/** Smallest walking distance to any tile within `radius` of a point, or -1. */
export function distanceNear(dist: Int32Array, w: number, h: number, p: Vec2, radius: number): number {
  let best = -1;
  for (let j = Math.max(0, Math.floor(p.y - radius)); j <= Math.min(h - 1, p.y + radius); j++) {
    for (let i = Math.max(0, Math.floor(p.x - radius)); i <= Math.min(w - 1, p.x + radius); i++) {
      if (Math.hypot(i + 0.5 - p.x, j + 0.5 - p.y) > radius) continue;
      const d = dist[j * w + i];
      if (d >= 0 && (best < 0 || d < best)) best = d;
    }
  }
  return best;
}

/** Whether a footprint fits on open, buildable, dry ground. */
export function fits(check: MapCheck, type: BuildingType, tx: number, ty: number, occupied: Uint8Array = check.solid): boolean {
  const { terrain } = check;
  const size = BUILDING_DEFS[type].size;
  for (let j = ty; j < ty + size; j++) {
    for (let i = tx; i < tx + size; i++) {
      if (i < 1 || j < 1 || i >= terrain.width - 1 || j >= terrain.height - 1) return false;
      const k = j * terrain.width + i;
      if (occupied[k] || !SURFACE_DEFS[SURFACES[terrain.surface[k]]].buildable) return false;
    }
  }
  return true;
}

export const unitRadius = (s: UnitSpawn): number => UNIT_DEFS[s.unit].radius;
