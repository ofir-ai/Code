import * as THREE from 'three';

export interface CameraLimits {
  width: number;
  height: number;
}

/** Visible ground width in tiles (along the screen's horizontal centre line). */
export const ZOOM = { min: 15, start: 28, max: 44 };
/** How far past the map edge the view centre may drift, in tiles. */
const FOV = 32;

/** Flatter when close, steeper when far, in radians. */
export function pitchFor(span: number): number {
  const t = (span - ZOOM.min) / (ZOOM.max - ZOOM.min);
  return ((47 + Math.max(0, Math.min(1, t)) * 12) * Math.PI) / 180;
}

/** Distance from the focus point so that `span` tiles fit across the screen. */
export function distanceFor(span: number, aspect: number): number {
  return span / 2 / (Math.tan((FOV * Math.PI) / 360) * aspect);
}

/** Visible ground north, south and to each side of the focus point, in tiles. */
export function footprint(span: number, aspect: number): { north: number; south: number; side: number } {
  const pitch = pitchFor(span);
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
export function clampFocus(x: number, y: number, span: number, aspect: number, map: CameraLimits, reserve = 0): { x: number; y: number } {
  const f = footprint(span, aspect);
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
    const c = clampFocus(this.tx, this.ty, this.tSpan, this.camera.aspect, this.map, this.reserve);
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

  lookAt(x: number, y: number, instant = false): void {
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
    this.span = this.tSpan = Math.max(ZOOM.min, Math.min(ZOOM.max, span));
    this.lookAt(x, y, true);
  }

  /** Zoom by wheel steps, keeping the ground point under the cursor in place. */
  zoom(steps: number, at: { x: number; y: number } | null): boolean {
    const next = Math.max(ZOOM.min, Math.min(ZOOM.max, this.tSpan * Math.pow(1.13, steps)));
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
    const pitch = pitchFor(this.span);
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
