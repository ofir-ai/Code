import * as THREE from 'three';

export interface CameraLimits {
  width: number;
  height: number;
}

export interface Zoom {
  min: number;
  start: number;
  max: number;
}

/** Visible ground width in tiles (along the screen's horizontal centre line). */
export const ZOOM: Zoom = { min: 15, start: 28, max: 44 };
/** How far past the map edge the view centre may drift, in tiles. */
const FOV = 32;

/**
 * Zoom range for a screen that is touched. A finger needs tiles of a certain
 * size, so the range follows the width of the screen; a phone held upright sees
 * as much ground from north to south as a monitor does, and less to the sides.
 */
export function touchZoom(width: number, height: number): Zoom {
  const aspect = width / Math.max(1, height);
  const max = Math.max(13, Math.min(ZOOM.max, aspect * 26));
  const start = Math.min(max * 0.8, Math.max(9.5, width / 33));
  return { min: Math.max(5.5, start * 0.55), start, max };
}

/** Flatter when close, steeper when far, in radians. */
export function pitchFor(span: number, zoom = ZOOM): number {
  const t = (span - zoom.min) / (zoom.max - zoom.min);
  return ((47 + Math.max(0, Math.min(1, t)) * 12) * Math.PI) / 180;
}

/** Distance from the focus point so that `span` tiles fit across the screen. */
export function distanceFor(span: number, aspect: number): number {
  return span / 2 / (Math.tan((FOV * Math.PI) / 360) * aspect);
}

/** Visible ground north, south and to each side of the focus point, in tiles. */
export function footprint(span: number, aspect: number, zoom = ZOOM): { north: number; south: number; side: number } {
  const pitch = pitchFor(span, zoom);
  const d = distanceFor(span, aspect);
  const h = Math.sin(pitch) * d;
  const back = Math.cos(pitch) * d;
  const half = (FOV * Math.PI) / 360;
  return {
    north: h / Math.tan(pitch - half) - back,
    south: back - h / Math.tan(pitch + half),
    side: span / 2,
  };
}

/**
 * Keeps the focus where at most a few tiles of backdrop show. Maps smaller
 * than the view are centred on that axis.
 */
export function clampFocus(x: number, y: number, span: number, aspect: number, map: CameraLimits, reserve = 0, zoom = ZOOM): { x: number; y: number } {
  const f = footprint(span, aspect, zoom);
  const over = 4;
  const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  return {
    x: clamp(x, f.side - over, map.width - f.side + over),
    // `reserve` is ground hidden behind the bottom panel.
    y: clamp(y, f.north - over - 2.5, map.height - f.south + over + reserve),
  };
}

/** The high three-quarter RTS camera. Owns no DOM and no listeners. */
export class CameraRig {
  x: number;
  y: number;
  span = ZOOM.start;
  /** Tiles hidden by the HUD at the bottom, added to the southern limit. */
  reserve = 2;
  /** Tiles that a thing one jumps to appears above the middle, clear of the HUD. */
  raise = 0;
  zoomRange: Zoom = ZOOM;
  private tx: number;
  private ty: number;
  private tSpan = ZOOM.start;
  private shake = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly v = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();
  private h = 0;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly map: CameraLimits,
    private readonly ground: (x: number, y: number) => number,
    start: { x: number; y: number },
  ) {
    camera.fov = FOV;
    this.x = this.tx = start.x;
    this.y = this.ty = start.y;
  }

  private clamp(): void {
    const c = clampFocus(this.tx, this.ty, this.tSpan, this.camera.aspect, this.map, this.reserve, this.zoomRange);
    this.tx = c.x;
    this.ty = c.y;
  }

  pan(dx: number, dy: number): void {
    this.tx += dx;
    this.ty += dy;
    this.clamp();
  }

  /** Instant shift, used while dragging so the ground sticks to the cursor. */
  drag(dx: number, dy: number): void {
    this.pan(dx, dy);
    this.x = this.tx;
    this.y = this.ty;
  }

  /** Stops any movement under way, so that the ground can be held by a finger. */
  grab(): void {
    this.tx = this.x;
    this.ty = this.y;
    this.tSpan = this.span;
  }

  lookAt(x: number, y: number, instant = false): void {
    this.move(x, y + this.raise, instant);
  }

  private move(x: number, y: number, instant: boolean): void {
    this.tx = x;
    this.ty = y;
    this.clamp();
    if (instant || Math.hypot(this.tx - this.x, this.ty - this.y) > 40) {
      this.x = this.tx;
      this.y = this.ty;
    }
  }

  /** Jumps to a remembered view. */
  show(x: number, y: number, span: number): void {
    this.span = this.tSpan = this.within(span);
    this.move(x, y, true);
  }

  private within(span: number): number {
    return Math.max(this.zoomRange.min, Math.min(this.zoomRange.max, span));
  }

  /** Another screen size: keeps things as large as they were. */
  setRange(zoom: Zoom, span: number): void {
    this.zoomRange = zoom;
    this.span = this.tSpan = this.within(span);
  }

  /** Zoom that follows two fingers without any easing. */
  scale(factor: number): void {
    this.span = this.tSpan = this.within(this.span * factor);
  }

  /** Zoom by wheel steps, keeping the ground point under the cursor in place. */
  zoom(steps: number, at: { x: number; y: number } | null): boolean {
    const next = this.within(this.tSpan * Math.pow(1.13, steps));
    if (next === this.tSpan) return false;
    if (at) {
      const k = 1 - next / this.tSpan;
      this.tx += (at.x - this.tx) * k;
      this.ty += (at.y - this.ty) * k;
    }
    this.tSpan = next;
    this.clamp();
    return true;
  }

  bump(amount: number): void {
    this.shake = Math.min(0.5, this.shake + amount);
  }

  update(dt: number): void {
    this.clamp();
    const k = 1 - Math.exp(-dt * 14);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.span += (this.tSpan - this.span) * k;
    this.shake *= Math.exp(-dt * 7);
    const pitch = pitchFor(this.span, this.zoomRange);
    const d = distanceFor(this.span, this.camera.aspect);
    // Follow large hills only, so the picture does not wobble over bumps.
    this.h += (this.ground(this.x, this.y) * 0.6 - this.h) * (1 - Math.exp(-dt * 4));
    const s = this.shake * 0.35;
    const ox = s ? (Math.random() - 0.5) * s : 0;
    const oz = s ? (Math.random() - 0.5) * s : 0;
    this.camera.position.set(this.x + ox, this.h + Math.sin(pitch) * d, this.y + Math.cos(pitch) * d + oz);
    this.camera.rotation.set(-pitch, 0, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }

  /** Ground point under normalised device coordinates. */
  pick(nx: number, ny: number): { x: number; y: number } {
    this.ray.setFromCamera(this.ndc.set(nx, ny), this.camera);
    const { origin, direction } = this.ray.ray;
    let t = -origin.y / direction.y;
    // A few fixed-point steps converge quickly on gentle terrain.
    for (let i = 0; i < 6; i++) {
      const x = origin.x + direction.x * t;
      const y = origin.z + direction.z * t;
      t = (this.ground(x, y) - origin.y) / direction.y;
    }
    return { x: origin.x + direction.x * t, y: origin.z + direction.z * t };
  }

  project(x: number, h: number, y: number, width: number, height: number, out: { x: number; y: number }): { x: number; y: number } {
    this.v.set(x, h, y).project(this.camera);
    out.x = ((this.v.x + 1) / 2) * width;
    out.y = ((1 - this.v.y) / 2) * height;
    return out;
  }
}
