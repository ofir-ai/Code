import { ARMIES, BUILDING_DEFS, NODE_DEFS, isAntBuilding, isAntUnit } from '../shared/catalog';
import type { MissionDef } from '../shared/mission';
import { HOSE_RADIUS, SURFACES, propExtent, rasterizeMap, smoothPath, type PropKind, type Surface } from '../shared/terrain';
import { RIVALS, isRival, type RivalId, type Vec2 } from '../shared/types';

const INK = '#23261d';
const PAPER = '#f1e9d2';

/** Ground printed as light tints, so symbols stay on top. */
const TINT: Record<Surface, string> = {
  lawn: '#dfe0b4',
  dirt: '#dcc49a',
  sand: '#f3e2ae',
  patio: '#dedccf',
  mulch: '#cfae85',
  mud: '#b89c7c',
  tallgrass: '#a9bd79',
  water: '#a9cde0',
  moss: '#cfd9a0',
  wood: '#dcbd8c',
  stone: '#d3d2c8',
  earth: '#a08a6e',
  tile: '#e6e6dc',
  carpet: '#cfd6c4',
  rug: '#e2bfa8',
};

/** Printed colour of a Command Post, and the darker ink for its name. */
const ARMY_PRINT: Record<RivalId, [fill: string, ink: string]> = { tan: ['#b9975c', '#7a5c26'], blue: ['#3f7fd6', '#23549c'], red: ['#cc3340', '#a01f2c'] };

const TALL_WALLS = new Set<PropKind>(['fence', 'planterBox', 'benchLeg', 'cupboard', 'chairLeg']);

/** Drawn along the map edge or at a known entrance, pointing where the ants go. */
export function antDirections(m: MissionDef): { from: Vec2; toward: Vec2 }[] {
  const out: { from: Vec2; toward: Vec2 }[] = [];
  const hq = m.start.buildings.find((b) => b.building === 'hq') ?? m.start.buildings[0];
  const home = hq ? { x: hq.tx + 2, y: hq.ty + 2 } : m.start.camera;
  for (const w of m.ants.waves) {
    if (out.some((a) => Math.hypot(a.from.x - w.from.x, a.from.y - w.from.y) < 8)) continue;
    const target = typeof w.target === 'object' && 'x' in w.target ? w.target : home;
    out.push({ from: w.from, toward: w.via?.[0] ?? target });
  }
  return out;
}

/**
 * Top-down plan of the mission map, printed like an assembly diagram: where you
 * start, what to reach, where plastic lies and where the ants come from.
 */
export function drawDiagram(canvas: HTMLCanvasElement, m: MissionDef, cssWidth: number, cssHeight: number): void {
  const { width: w, height: h } = m.map;
  const s = Math.min(cssWidth / w, cssHeight / h);
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * s * dpr);
  canvas.height = Math.round(h * s * dpr);
  canvas.style.width = `${w * s}px`;
  canvas.style.height = `${h * s}px`;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(dpr, dpr);
  const t = rasterizeMap(m.map);

  // Ground tints: one pixel per tile, scaled up smoothly like a soft print.
  const tints = document.createElement('canvas');
  tints.width = w;
  tints.height = h;
  const ground = tints.getContext('2d');
  if (!ground) return;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      ground.fillStyle = TINT[SURFACES[t.surface[j * w + i]]];
      ground.fillRect(i, j, 1, 1);
    }
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(tints, 0, 0, w * s, h * s);
  // Hatching for the ground that matters: water, tall grass, mud.
  g.lineWidth = 1;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const surface = SURFACES[t.surface[j * w + i]];
      const x = i * s;
      const y = j * s;
      if (surface === 'water' && (i + j * 2) % 6 === 0) line(g, '#4d8fb3', x, y + s / 2, x + s * 1.8, y + s / 2);
      else if (surface === 'tallgrass' && (i * 3 + j * 5) % 7 === 0) line(g, '#5d7c35', x + s / 2, y + s, x + s * 0.8, y - s * 0.3);
      else if (surface === 'mud' && (i + j) % 4 === 0 && j % 2 === 0) line(g, '#8a6d4d', x, y + s / 2, x + s * 0.8, y + s / 2);
    }
  }
  for (const hill of m.map.hills) {
    if (Math.abs(hill.height) < 0.6) continue;
    g.setLineDash([4, 3]);
    g.strokeStyle = 'rgba(91,92,74,.6)';
    for (const f of [0.92, 0.6]) {
      g.beginPath();
      g.arc(hill.x * s, hill.y * s, hill.r * f * s, 0, Math.PI * 2);
      g.stroke();
    }
    g.setLineDash([]);
  }

  for (const p of m.map.props) {
    const shape = propExtent(p);
    if (!shape) continue;
    g.save();
    g.translate(p.x * s, p.y * s);
    g.rotate(p.rot ?? 0);
    g.beginPath();
    if (shape.kind === 'circle') g.arc(0, 0, shape.r * s, 0, Math.PI * 2);
    else g.rect((-shape.w * s) / 2, (-shape.h * s) / 2, shape.w * s, shape.h * s);
    g.fillStyle = TALL_WALLS.has(p.kind) ? '#8d8668' : PAPER;
    g.fill();
    g.lineWidth = Math.max(0.8, s * 0.12);
    g.strokeStyle = INK;
    g.stroke();
    g.restore();
  }
  for (const hose of m.map.hoses) {
    const pts = smoothPath(hose.points);
    for (const [style, width] of [[INK, HOSE_RADIUS * 2 * s + 2], [hose.color === 'yellow' ? '#f2b92e' : hose.color === 'blue' ? '#3f8fc4' : '#6fae3a', HOSE_RADIUS * 2 * s]] as const) {
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p.x * s, p.y * s) : g.moveTo(p.x * s, p.y * s)));
      g.lineCap = 'round';
      g.strokeStyle = style;
      g.lineWidth = width;
      g.stroke();
    }
  }

  // Symbols grow with the drawing, lettering with the sheet's own type size.
  const unit = Math.max(6, Math.min(16, s * 1.5));
  const type = Math.max(14, parseFloat(getComputedStyle(canvas).fontSize) * 0.95);
  for (const n of m.start.nodes) {
    if (NODE_DEFS[n.node].resource === 'food') continue;
    g.beginPath();
    g.arc(n.x * s, n.y * s, unit * 0.62, 0, Math.PI * 2);
    g.fillStyle = NODE_DEFS[n.node].resource === 'power' ? '#3f8fc4' : '#f2b92e';
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = INK;
    g.stroke();
  }
  for (const b of m.start.buildings) {
    const size = BUILDING_DEFS[b.building].size * s;
    const ant = (b.faction ?? 'player') === 'ants' || isAntBuilding(b.building);
    if (ant && b.building !== 'mound') continue; // the briefing does not know
    const rival = b.faction && isRival(b.faction) ? b.faction : null;
    if (rival && b.building !== 'hq') continue; // nor what stands around their post
    g.fillStyle = ant ? '#8a5a36' : rival ? ARMY_PRINT[rival][0] : '#3b4f23';
    g.fillRect(b.tx * s, b.ty * s, size, size);
    g.lineWidth = 1.2;
    g.strokeStyle = ant || rival ? INK : PAPER;
    g.strokeRect(b.tx * s, b.ty * s, size, size);
  }

  for (const { from, toward } of antDirections(m)) antArrow(g, from, toward, s, unit);

  const start = m.start.units.filter((u) => !isAntUnit(u.unit) && !u.stranded && (u.faction ?? 'player') === 'player');
  const focus = start.find((u) => u.unit !== 'worker') ?? start[0];
  const placed: Box[] = [];
  if (focus) {
    const x = focus.x * s;
    const y = focus.y * s;
    g.beginPath();
    g.moveTo(x, y + unit * 0.3);
    g.lineTo(x - unit * 0.75, y - unit);
    g.lineTo(x + unit * 0.75, y - unit);
    g.closePath();
    g.fillStyle = '#3b4f23';
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = PAPER;
    g.stroke();
    label(g, 'Start', x, y - unit * 1.25, 'above', w * s, h * s, placed, '#3b4f23', type);
  }
  // With several armies on one map, colour alone would leave some players guessing.
  if (RIVALS.filter((r) => m[r]).length > 1) {
    for (const b of m.start.buildings) {
      if (b.building !== 'hq' || !b.faction || !isRival(b.faction)) continue;
      const size = BUILDING_DEFS.hq.size;
      label(g, ARMIES[b.faction].name, (b.tx + size / 2) * s, (b.ty + size / 2) * s - unit * 1.5, 'above', w * s, h * s, placed, ARMY_PRINT[b.faction][1], type);
    }
  }
  const labelled = new Set<string>();
  for (const z of m.zones) {
    if (z.visible === false) continue;
    g.beginPath();
    g.arc(z.x * s, z.y * s, z.radius * s, 0, Math.PI * 2);
    g.fillStyle = 'rgba(232,100,27,.18)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#b34608';
    g.stroke();
    if (labelled.has(z.label)) continue;
    labelled.add(z.label);
    label(g, z.label, z.x * s, z.y * s, 'centre', w * s, h * s, placed, '#b34608', type);
  }
  for (const o of m.objectives) {
    for (const p of o.markers ?? []) {
      const x = p.x * s;
      const y = p.y * s;
      g.lineWidth = 2;
      g.strokeStyle = '#b34608';
      g.beginPath();
      g.arc(x, y, unit * 0.8, 0, Math.PI * 2);
      g.stroke();
      line(g, '#b34608', x - unit * 1.2, y, x + unit * 1.2, y, 2);
      line(g, '#b34608', x, y - unit * 1.2, x, y + unit * 1.2, 2);
    }
  }
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function line(g: CanvasRenderingContext2D, color: string, x0: number, y0: number, x1: number, y1: number, width = 1): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

function antArrow(g: CanvasRenderingContext2D, from: Vec2, toward: Vec2, s: number, unit: number): void {
  const a = Math.atan2(toward.y - from.y, toward.x - from.x);
  g.save();
  g.translate(from.x * s, from.y * s);
  g.rotate(a);
  g.beginPath();
  const k = unit * 1.15;
  g.moveTo(-k * 0.7, -k * 0.42);
  g.lineTo(k * 0.7, -k * 0.42);
  g.lineTo(k * 0.7, -k);
  g.lineTo(k * 2.1, 0);
  g.lineTo(k * 0.7, k);
  g.lineTo(k * 0.7, k * 0.42);
  g.lineTo(-k * 0.7, k * 0.42);
  g.closePath();
  g.fillStyle = '#c4372c';
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = PAPER;
  g.stroke();
  g.restore();
}

/** Name plate that stays inside the drawing and dodges earlier plates. */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, mode: 'above' | 'centre', maxX: number, maxY: number, placed: Box[], color: string, size: number): void {
  g.font = `600 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  const w = g.measureText(text).width + size * 0.7;
  const h = size * 1.3;
  const box: Box = { x: x - w / 2, y: mode === 'above' ? y - h : y - h / 2, w, h };
  const clash = (b: Box) => placed.find((p) => b.x < p.x + p.w && b.x + b.w > p.x && b.y < p.y + p.h && b.y + b.h > p.y);
  for (let i = 0; i < 6; i++) {
    box.x = Math.max(2, Math.min(maxX - w - 2, box.x));
    box.y = Math.max(2, Math.min(maxY - h - 2, box.y));
    const hit = clash(box);
    if (!hit) break;
    box.y = hit.y + hit.h + 2;
  }
  placed.push({ ...box });
  g.fillStyle = PAPER;
  g.fillRect(box.x, box.y, w, h);
  g.lineWidth = 1.2;
  g.strokeStyle = color;
  g.strokeRect(box.x, box.y, w, h);
  g.fillStyle = color;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(text, box.x + size * 0.35, box.y + h / 2 + 1);
}
