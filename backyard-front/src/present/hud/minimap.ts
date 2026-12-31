import { UNIT_DEFS, isAntBuilding } from '../../shared/catalog';
import { SURFACES, SURFACE_DEFS, type Surface, type TerrainGrid } from '../../shared/terrain';
import { FOG_VISIBLE, type BuildingType, type Faction, type SimState, type UnitState } from '../../shared/types';
import type { Point } from '../input/selection';

/** A soldier on the map, by whose it is. The red army is pinker than its plastic: ants and alarms are red already. */
const DOTS: Record<Faction, string> = { player: '#c4f27a', ally: '#f0d18a', tan: '#ffa04a', blue: '#4db4ff', red: '#ff4f8b', ants: '#ff5b42', neutral: '#d8d4c4' };

/** Fits a map into a square panel and converts both ways. */
export class MinimapTransform {
  readonly scale: number;
  readonly ox: number;
  readonly oy: number;
  constructor(readonly mapWidth: number, readonly mapHeight: number, readonly size: number) {
    this.scale = size / Math.max(mapWidth, mapHeight);
    this.ox = (size - mapWidth * this.scale) / 2;
    this.oy = (size - mapHeight * this.scale) / 2;
  }
  toPanel(x: number, y: number): Point {
    return { x: this.ox + x * this.scale, y: this.oy + y * this.scale };
  }
  /** Clamped to the map, so dragging off the edge keeps working. */
  toMap(px: number, py: number): Point {
    const c = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
    return { x: c((px - this.ox) / this.scale, this.mapWidth), y: c((py - this.oy) / this.scale, this.mapHeight) };
  }
}

const COLORS: Record<Surface, [number, number, number]> = {
  lawn: [96, 126, 52], dirt: [134, 100, 66], sand: [214, 186, 130], patio: [172, 166, 150], mulch: [98, 66, 42], mud: [84, 62, 42],
  tallgrass: [62, 92, 36], water: [66, 128, 150], moss: [112, 132, 58], wood: [158, 116, 72], stone: [150, 148, 138], earth: [46, 34, 24],
  tile: [196, 194, 182], carpet: [112, 128, 116], rug: [150, 82, 62],
};

interface Ping {
  x: number;
  y: number;
  color: string;
  t: number;
  life: number;
}

export interface MinimapInput {
  state: SimState;
  corners: readonly Point[];
  selected(id: number): boolean;
  unitVisible(u: UnitState): boolean;
  remembered: Iterable<{ type: BuildingType; faction: Faction; x: number; y: number; size: number }>;
  markers: readonly Point[];
}

/** Paints the minimap canvas. Terrain is drawn once; the rest at ~12 Hz. */
export class Minimap {
  transform: MinimapTransform;
  private readonly pings: Ping[] = [];
  private readonly base = document.createElement('canvas');
  private readonly fog = document.createElement('canvas');
  private readonly fogImage: ImageData;
  private fogVersion = -1;
  private readonly water = document.createElement('canvas');
  private waterLevel = -Infinity;
  private clock = 1;
  private blink = 0;

  constructor(readonly canvas: HTMLCanvasElement, private readonly terrain: TerrainGrid) {
    this.base.width = this.fog.width = this.water.width = terrain.width;
    this.base.height = this.fog.height = this.water.height = terrain.height;
    this.fogImage = new ImageData(terrain.width, terrain.height);
    this.transform = new MinimapTransform(terrain.width, terrain.height, canvas.width);
    this.paintBase();
  }

  setSize(px: number): void {
    if (this.canvas.width === px) return;
    this.canvas.width = this.canvas.height = px;
    this.transform = new MinimapTransform(this.terrain.width, this.terrain.height, px);
    this.clock = 1;
  }

  private paintBase(): void {
    const t = this.terrain;
    const g = this.base.getContext('2d')!;
    const img = g.createImageData(t.width, t.height);
    for (let j = 0; j < t.height; j++)
      for (let i = 0; i < t.width; i++) {
        const k = j * t.width + i;
        const s = SURFACES[t.surface[k]];
        const e = t.elevation[j * (t.width + 1) + i];
        const slope = e - t.elevation[(j + 1) * (t.width + 1) + i + 1];
        let l = 1 + Math.max(-0.25, Math.min(0.3, e * 0.07 - slope * 0.5));
        const edge = i === 0 || j === 0 || i === t.width - 1 || j === t.height - 1;
        if (t.blocked[k] && !edge && SURFACE_DEFS[s].speed > 0) l *= 0.5;
        for (let c = 0; c < 3; c++) img.data[k * 4 + c] = COLORS[s][c] * l;
        img.data[k * 4 + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }

  /** Tiles whose centre lies below the flood. */
  private paintWater(level: number): void {
    this.waterLevel = level;
    const t = this.terrain;
    const g = this.water.getContext('2d')!;
    const img = g.createImageData(t.width, t.height);
    const row = t.width + 1;
    for (let j = 0; j < t.height; j++)
      for (let i = 0; i < t.width; i++) {
        const k = j * row + i;
        if ((t.elevation[k] + t.elevation[k + 1] + t.elevation[k + row] + t.elevation[k + row + 1]) / 4 >= level) continue;
        img.data.set([58, 122, 158, 215], (j * t.width + i) * 4);
      }
    g.putImageData(img, 0, 0);
  }

  ping(x: number, y: number, color: string, life = 4): void {
    this.pings.push({ x, y, color, t: 0, life });
    if (this.pings.length > 14) this.pings.shift();
  }

  update(dt: number, input: MinimapInput): void {
    this.clock += dt;
    this.blink += dt;
    let n = 0;
    for (const p of this.pings) {
      p.t += dt;
      if (p.t < p.life) this.pings[n++] = p;
    }
    this.pings.length = n;
    if (this.clock < 0.08) return;
    this.clock = 0;
    this.draw(input);
  }

  /** The strip a machine will take, striped while it is a danger. */
  private lane(g: CanvasRenderingContext2D, z: SimState['hazards'][number]): void {
    if (z.phase === 'idle' || z.phase === 'done') return;
    const { transform: t } = this;
    const line = () => {
      g.beginPath();
      z.path.forEach((p, i) => (i ? g.lineTo(t.ox + p.x * t.scale, t.oy + p.y * t.scale) : g.moveTo(t.ox + p.x * t.scale, t.oy + p.y * t.scale)));
      g.stroke();
    };
    g.save();
    if (z.escorted) {
      g.strokeStyle = 'rgba(255,184,46,0.75)';
      g.lineWidth = Math.max(1.2, this.canvas.width / 150);
      g.setLineDash([4, 3]);
      line();
    } else {
      const hot = z.phase === 'running' || z.eta < 8;
      g.lineWidth = z.width * t.scale;
      g.strokeStyle = hot ? 'rgba(232,67,44,0.35)' : 'rgba(255,184,46,0.28)';
      line();
      g.setLineDash([3, 5]);
      g.lineDashOffset = -this.blink * 9;
      g.strokeStyle = hot ? 'rgba(255,91,66,0.85)' : 'rgba(255,184,46,0.8)';
      line();
    }
    g.restore();
  }

  private draw(input: MinimapInput): void {
    const { state, corners, markers } = input;
    const g = this.canvas.getContext('2d')!;
    const { transform: t, terrain } = this;
    const S = this.canvas.width;
    const k = t.scale;
    const dot = Math.max(2, S / 74);
    g.fillStyle = '#11160c';
    g.fillRect(0, 0, S, S);
    const w = terrain.width * k;
    const h = terrain.height * k;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, t.ox, t.oy, w, h);
    if (Number.isFinite(state.waterLevel)) {
      if (Math.abs(state.waterLevel - this.waterLevel) > 0.03 || !Number.isFinite(this.waterLevel)) this.paintWater(state.waterLevel);
      g.drawImage(this.water, t.ox, t.oy, w, h);
    }
    if (state.fogVersion !== this.fogVersion) {
      this.fogVersion = state.fogVersion;
      const d = this.fogImage.data;
      for (let i = 0; i < state.fog.length; i++) {
        d[i * 4] = 10;
        d[i * 4 + 1] = 15;
        d[i * 4 + 2] = 8;
        d[i * 4 + 3] = state.fog[i] === FOG_VISIBLE ? 0 : state.fog[i] ? 122 : 236;
      }
      this.fog.getContext('2d')!.putImageData(this.fogImage, 0, 0);
    }
    g.drawImage(this.fog, t.ox, t.oy, w, h);

    for (const z of state.zones.values()) {
      if (!z.visible) continue;
      g.strokeStyle = !z.capturable ? '#ffb82e' : z.owner === 'player' ? '#a6e05a' : z.owner === 'neutral' ? '#f1e9d2' : '#ff5b42';
      g.lineWidth = Math.max(1.2, S / 150);
      g.setLineDash(z.capturable ? [] : [3, 3]);
      g.beginPath();
      g.arc(t.ox + z.x * k, t.oy + z.y * k, Math.max(3, z.radius * k), 0, 7);
      g.stroke();
    }
    g.setLineDash([]);
    for (const n of state.nodes.values()) {
      if (!state.fog[Math.floor(n.y) * terrain.width + Math.floor(n.x)] || n.resource === 'food') continue;
      const x = t.ox + n.x * k;
      const y = t.oy + n.y * k;
      const r = dot * 1.1;
      g.fillStyle = n.resource === 'power' ? '#5fb4ea' : '#f2b92e';
      g.strokeStyle = '#11160c';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y - r);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r, y);
      g.closePath();
      g.fill();
      g.stroke();
    }
    const square = (x: number, y: number, size: number, color: string) => {
      const s = Math.max(dot * 1.4, size * k);
      g.fillStyle = '#11160c';
      g.fillRect(t.ox + x * k - s / 2 - 1, t.oy + y * k - s / 2 - 1, s + 2, s + 2);
      g.fillStyle = color;
      g.fillRect(t.ox + x * k - s / 2, t.oy + y * k - s / 2, s, s);
    };
    for (const z of state.hazards) this.lane(g, z);
    for (const m of input.remembered) square(m.x, m.y, m.size, isAntBuilding(m.type) ? '#e8432c' : DOTS[m.faction]);
    for (const b of state.buildings.values())
      if (b.faction === 'player' || b.faction === 'ally') square(b.x, b.y, b.size, input.selected(b.id) ? '#ffffff' : b.faction === 'player' ? '#a6e05a' : '#f0d18a');
    for (const u of state.units.values()) {
      if (!input.unitVisible(u)) continue;
      g.fillStyle = input.selected(u.id) ? '#ffffff' : DOTS[u.faction];
      const s = UNIT_DEFS[u.type].radius >= 0.6 ? dot * 1.5 : dot;
      g.fillRect(t.ox + u.x * k - s / 2, t.oy + u.y * k - s / 2, s, s);
    }
    for (const m of state.mines.values()) {
      if (m.faction !== 'player' && !m.known) continue;
      g.fillStyle = m.faction === 'player' ? '#a6e05a' : '#ff5b42';
      g.beginPath();
      g.arc(t.ox + m.x * k, t.oy + m.y * k, Math.max(1.1, dot * 0.42), 0, 7);
      g.fill();
    }
    const on = 0.5 + 0.5 * Math.sin(this.blink * 5);
    for (const z of state.hazards) {
      if (z.phase !== 'running' && !z.escorted) continue;
      g.save();
      g.translate(t.ox + z.x * k, t.oy + z.y * k);
      g.rotate(z.facing);
      g.fillStyle = z.phase === 'halted' && on > 0.5 ? '#ffb82e' : '#e8432c';
      g.strokeStyle = '#11160c';
      g.lineWidth = 1.2;
      const l = Math.max(dot * 2.4, z.length * k);
      const b = Math.max(dot * 2, z.width * k * 0.8);
      g.fillRect(-l / 2, -b / 2, l, b);
      g.strokeRect(-l / 2, -b / 2, l, b);
      g.restore();
    }
    for (const d of state.digs) {
      if (!state.fog[Math.floor(d.y) * terrain.width + Math.floor(d.x)]) continue;
      g.strokeStyle = `rgba(255,154,66,${0.45 + on * 0.55})`;
      g.lineWidth = Math.max(1.5, S / 110);
      g.beginPath();
      g.arc(t.ox + d.x * k, t.oy + d.y * k, dot * (1.6 + on), 0, 7);
      g.stroke();
    }
    for (const m of markers) {
      const r = dot * (1.7 + on * 0.6);
      g.fillStyle = '#ffb82e';
      g.strokeStyle = '#23261d';
      g.lineWidth = 1.2;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const q = i % 2 ? r * 0.46 : r;
        g.lineTo(t.ox + m.x * k + Math.cos(a) * q, t.oy + m.y * k + Math.sin(a) * q);
      }
      g.closePath();
      g.fill();
      g.stroke();
    }
    for (const v of state.waves) {
      g.strokeStyle = `rgba(255,91,66,${0.4 + on * 0.6})`;
      g.lineWidth = Math.max(1.5, S / 110);
      g.beginPath();
      g.arc(t.ox + v.x * k, t.oy + v.y * k, dot * (2 + on * 1.6), 0, 7);
      g.stroke();
    }
    for (const p of this.pings) {
      const cycle = (p.t * 1.4) % 1;
      g.globalAlpha = (1 - cycle) * Math.min(1, (p.life - p.t) * 2);
      g.strokeStyle = p.color;
      g.lineWidth = Math.max(1.5, S / 90);
      g.beginPath();
      g.arc(t.ox + p.x * k, t.oy + p.y * k, dot + cycle * S * 0.1, 0, 7);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.save();
    g.beginPath();
    g.rect(t.ox, t.oy, w, h);
    g.clip();
    g.strokeStyle = 'rgba(255,252,235,0.92)';
    g.lineWidth = Math.max(1.2, S / 160);
    g.beginPath();
    corners.forEach((c, i) => (i ? g.lineTo(t.ox + c.x * k, t.oy + c.y * k) : g.moveTo(t.ox + c.x * k, t.oy + c.y * k)));
    g.closePath();
    g.stroke();
    g.restore();
  }
}
