import { BUILDING_DEFS, UNIT_DEFS } from '../../shared/catalog';
import type { PlayerBuildingType } from '../../shared/types';
import type { Actions } from './actions';
import type { CameraRig } from './camera';
import type { Target } from './orders';
import { normalizeBox, type Point, type ScreenBox } from './selection';

export interface TouchHost {
  readonly canvas: HTMLElement;
  readonly rig: CameraRig;
  readonly actions: Actions;
  /** Entity under a finger. */
  pick(x: number, y: number): Target;
  /** Ids of own units inside a rectangle on screen (or one building). */
  box(b: ScreenBox): number[];
  /** Own units of the same type currently on screen. */
  sameType(id: number): number[];
  ground(x: number, y: number): Point;
  /** Where on screen a ground position is. */
  screen(x: number, y: number): Point;
  /** The part of the screen that no panel covers. */
  clear(): ScreenBox;
  uiEvent(e: 'cameraPanned' | 'cameraZoomed' | 'boxSelected'): void;
}

/** Fingers tremble; this much is still a tap. */
const SLOP = 10;
/** A finger that rests this long opens a box, or gives the other order. */
export const HOLD_MS = 420;
const DOUBLE_MS = 360;
const DOUBLE_PIXELS = 44;
/** Half the box that appears under a resting finger. */
const SEED = 30;
/** How close to the outline of a structure a finger still takes hold of it. */
const GRIP_PIXELS = 34;

type Gesture =
  /** `held` counts drawn time only, so that a hitch does not turn a drag into a box. */
  | { kind: 'press'; x: number; y: number; t: number; held: number }
  /** Rested long enough: letting go gives the other order, moving draws a box. */
  | { kind: 'hold'; x: number; y: number }
  | { kind: 'box'; x: number; y: number }
  /** `at` is the piece of ground that sticks to the finger. */
  | { kind: 'pan'; at: Point }
  | { kind: 'pinch'; gap: number; at: Point }
  /** Moving the structure that is about to be placed, held off centre. */
  | { kind: 'carry'; x: number; y: number; moved: boolean; dx: number; dy: number };

/**
 * Fingers. One drags the ground, two zoom, a tap selects or gives the obvious
 * order. A finger that rests does what the right mouse button does, or draws a
 * box once it moves. Holds no game state and knows no DOM beyond its canvas.
 */
export class Touch {
  /** Selection box in client pixels, for the HUD to draw. */
  band: ScreenBox | null = null;
  /** Switched on by its button: orders line up, taps add to the selection. */
  adding = false;
  /** Switched on by its button: the next drag draws a box instead of moving the view. */
  boxing = false;
  /** Where the structure stands that is about to be placed. */
  ghost: Point | null = null;
  private ghostOf: PlayerBuildingType | null = null;
  /** Where the view was when a finger last put the structure somewhere. */
  private settled = '';
  private readonly fingers = new Map<number, Point>();
  private gesture: Gesture | null = null;
  private lastTap = { t: -1e9, x: 0, y: 0, id: -1 };
  private enabled = true;
  private panned = 0;
  private zoomed = 0;
  /** Speed of the view after a flick, in tiles per second. */
  private readonly glide = { x: 0, y: 0 };
  private lastMove = 0;
  private readonly undo: (() => void)[] = [];

  constructor(private readonly h: TouchHost) {
    const c = h.canvas;
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      c.addEventListener(type, fn as EventListener, { passive: false });
      this.undo.push(() => c.removeEventListener(type, fn as EventListener));
    };
    const finger = (fn: (id: number, x: number, y: number, t: number) => void) => (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      e.preventDefault();
      // When it happened, not when a busy phone got round to it: a tap must not turn into a hold.
      fn.call(this, e.pointerId, e.clientX, e.clientY, e.timeStamp);
    };
    on('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      // Keeps a finger that slides onto a button.
      c.setPointerCapture?.(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur?.();
      finger(this.down)(e);
    });
    on('pointermove', finger(this.move));
    on('pointerup', finger(this.up));
    on('pointercancel', () => this.reset());
    // No imitation of a mouse, no magnifier, no zooming of the page.
    for (const type of ['touchstart', 'touchmove', 'touchend'] as const) on(type, (e) => e.cancelable && e.preventDefault());
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    this.reset();
  }

  private reset(): void {
    this.fingers.clear();
    this.gesture = null;
    this.band = null;
    this.glide.x = this.glide.y = 0;
  }

  // -- Fingers ---------------------------------------------------------------

  down(id: number, x: number, y: number, t: number): void {
    if (!this.enabled) return;
    this.fingers.set(id, { x, y });
    this.glide.x = this.glide.y = 0;
    this.h.rig.grab();
    if (this.fingers.size === 1) this.gesture = this.reach(x, y) ?? { kind: 'press', x, y, t, held: 0 };
    else if (this.fingers.size === 2) this.startPinch();
  }

  move(id: number, x: number, y: number, t: number): void {
    const f = this.fingers.get(id);
    if (!f || !this.enabled) return;
    f.x = x;
    f.y = y;
    const g = this.gesture;
    if (!g) return;
    if ((g.kind === 'press' || g.kind === 'hold') && Math.hypot(x - g.x, y - g.y) > SLOP) {
      const box = g.kind === 'hold' || (this.boxing && this.h.actions.mode.kind === 'normal');
      this.gesture = box ? { kind: 'box', x: g.x, y: g.y } : { kind: 'pan', at: this.h.ground(g.x, g.y) };
      this.lastMove = t;
    }
    const now = this.gesture!;
    if (now.kind === 'box') this.band = normalizeBox(now.x, now.y, x, y);
    else if (now.kind === 'pan') this.pan(now, x, y, t);
    else if (now.kind === 'pinch') this.pinch(now);
    else if (now.kind === 'carry') {
      now.moved ||= Math.hypot(x - now.x, y - now.y) > SLOP;
      if (!now.moved) return;
      const at = this.h.ground(x, y);
      this.ghost = { x: at.x + now.dx, y: at.y + now.dy };
      this.settled = this.view;
    }
  }

  up(id: number, x: number, y: number, t: number): void {
    if (!this.fingers.delete(id) || !this.enabled) return;
    const g = this.gesture;
    if (this.fingers.size) {
      // One of two fingers is left: it goes on dragging the view.
      if (this.fingers.size === 1 && g?.kind === 'pinch') {
        const [rest] = this.fingers.values();
        this.h.rig.grab();
        this.gesture = { kind: 'pan', at: this.h.ground(rest.x, rest.y) };
        this.lastMove = t;
      } else if (g?.kind === 'pinch') this.startPinch();
      return;
    }
    this.gesture = null;
    this.band = null;
    if (!g) return;
    if (g.kind === 'press') {
      if (this.rests(t - g.t)) this.other(x, y);
      else this.tap(x, y, t);
    } else if (g.kind === 'hold') this.other(x, y);
    else if (g.kind === 'box') this.select(normalizeBox(g.x, g.y, x, y));
    else if (g.kind === 'carry' && !g.moved && this.beside(x, y)) this.tap(x, y, t);
    // A view that stood still before the finger left has no momentum.
    else if (g.kind === 'pan' && t - this.lastMove > 60) this.glide.x = this.glide.y = 0;
  }

  private rests(ms: number): boolean {
    return ms >= HOLD_MS && this.h.actions.mode.kind === 'normal';
  }

  // -- Camera ----------------------------------------------------------------

  private pan(g: { at: Point }, x: number, y: number, t: number): void {
    const { rig } = this.h;
    const now = this.h.ground(x, y);
    const [fx, fy] = [rig.x, rig.y];
    rig.drag(g.at.x - now.x, g.at.y - now.y);
    rig.update(0);
    // Beyond the edge of the map the ground slips, and the finger takes a new hold.
    g.at = this.h.ground(x, y);
    const [dx, dy] = [rig.x - fx, rig.y - fy];
    const dt = Math.max(0.004, (t - this.lastMove) / 1000);
    this.lastMove = t;
    this.glide.x += (dx / dt - this.glide.x) * 0.4;
    this.glide.y += (dy / dt - this.glide.y) * 0.4;
    this.countPan(Math.hypot(dx, dy));
  }

  private countPan(d: number): void {
    this.panned += d;
    if (this.panned < 2.5) return;
    this.panned = -Infinity;
    this.h.uiEvent('cameraPanned');
  }

  private pair(): { gap: number; x: number; y: number } {
    const [a, b] = this.fingers.values();
    return { gap: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private startPinch(): void {
    this.band = null;
    const p = this.pair();
    this.gesture = { kind: 'pinch', gap: p.gap, at: this.h.ground(p.x, p.y) };
  }

  private pinch(g: { gap: number; at: Point }): void {
    const { rig } = this.h;
    const p = this.pair();
    const factor = g.gap / p.gap;
    rig.scale(factor);
    rig.update(0);
    // The ground between the fingers stays between the fingers.
    const now = this.h.ground(p.x, p.y);
    rig.drag(g.at.x - now.x, g.at.y - now.y);
    rig.update(0);
    g.gap = p.gap;
    g.at = this.h.ground(p.x, p.y);
    this.zoomed += Math.abs(Math.log(factor));
    if (this.zoomed < 0.12) return;
    this.zoomed = -Infinity;
    this.h.uiEvent('cameraZoomed');
  }

  // -- Taps ------------------------------------------------------------------

  private tap(x: number, y: number, t: number): void {
    const { actions } = this.h;
    const { mode } = actions;
    const at = this.h.ground(x, y);
    if (mode.kind === 'place') {
      mode.anchor = null;
      this.ghost = at;
      this.settled = this.view;
      return;
    }
    const target = this.h.pick(x, y);
    if (mode.kind === 'target') {
      actions.target(mode.order, target, at.x, at.y, this.adding);
      return;
    }
    const last = this.lastTap;
    const again = !!target && target.id === last.id && t - last.t < DOUBLE_MS && Math.hypot(x - last.x, y - last.y) < DOUBLE_PIXELS;
    this.lastTap = { t, x, y, id: target?.id ?? -1 };
    const crew = actions.selection.commandable(actions.session.state);
    if (target && target.kind !== 'node' && target.faction === 'player') {
      if (target.kind === 'unit') {
        if (again) actions.select(this.h.sameType(target.id));
        else actions.select([target.id], this.adding);
        return;
      }
      // A structure is chosen, unless somebody is there who can finish it.
      const unfinished = !target.complete && crew.some((u) => UNIT_DEFS[u.type].buildSpeed);
      if (!unfinished) return actions.select([target.id]);
    }
    if (crew.length) actions.context(target, at.x, at.y, this.adding);
    else actions.select(target ? [target.id] : []);
  }

  /** What the right mouse button does: repair, escort, bring cargo home, set a rally point. */
  private other(x: number, y: number): void {
    const at = this.h.ground(x, y);
    this.h.actions.context(this.h.pick(x, y), at.x, at.y, this.adding);
  }

  private select(b: ScreenBox): void {
    this.boxing = false;
    const ids = this.h.box(b);
    if (ids.length || !this.adding) this.h.actions.select(ids, this.adding);
    if (ids.length) this.h.uiEvent('boxSelected');
  }

  // -- Placing ---------------------------------------------------------------

  /** Takes hold of the structure under the finger, if one is waiting to be placed. */
  private reach(x: number, y: number): Gesture | null {
    const { mode } = this.h.actions;
    if (mode.kind !== 'place' || !this.ghost) return null;
    const { size } = BUILDING_DEFS[mode.building];
    const c = this.h.screen(this.ghost.x, this.ghost.y);
    const e = this.h.screen(this.ghost.x + size / 2, this.ghost.y);
    if (Math.hypot(x - c.x, y - c.y) > Math.abs(e.x - c.x) * 1.15 + GRIP_PIXELS) return null;
    // A wall grows out of its first piece.
    if (mode.building === 'barricade') mode.anchor ??= this.h.actions.ghostSpots(this.ghost.x, this.ghost.y)[0];
    const at = this.h.ground(x, y);
    return { kind: 'carry', x, y, moved: false, dx: this.ghost.x - at.x, dy: this.ghost.y - at.y };
  }

  /** Next to the structure that waits to be placed: near enough to take hold of it, but a tap there means that spot. */
  private beside(x: number, y: number): boolean {
    const { mode } = this.h.actions;
    if (mode.kind !== 'place' || !this.ghost) return false;
    const half = BUILDING_DEFS[mode.building].size / 2;
    const at = this.h.ground(x, y);
    return Math.max(Math.abs(at.x - this.ghost.x), Math.abs(at.y - this.ghost.y)) > half;
  }

  /** Puts the structure where it is shown. */
  confirm(): void {
    if (this.ghost && this.h.actions.place(this.ghost.x, this.ghost.y, this.adding)) this.ghost = null;
  }

  private propose(building: PlayerBuildingType): Point {
    const c = this.h.clear();
    const at = this.h.ground((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
    const { size } = BUILDING_DEFS[building];
    const { sim } = this.h.actions.session;
    // The nearest spot where it can really stand, looking outwards ring by ring.
    for (let r = 0; r <= 7; r++)
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const tx = Math.round(at.x - size / 2) + i;
          const ty = Math.round(at.y - size / 2) + j;
          if (sim.checkPlacement(building, tx, ty).ok) return { x: tx + size / 2, y: ty + size / 2 };
        }
    return at;
  }

  private get view(): string {
    const { x, y, span } = this.h.rig;
    return `${x.toFixed(2)} ${y.toFixed(2)} ${span.toFixed(2)}`;
  }

  /** Keeps the structure on screen while the view moves around. */
  private updateGhost(): void {
    const { mode } = this.h.actions;
    if (mode.kind !== 'place') {
      this.ghost = this.ghostOf = null;
      return;
    }
    const c = this.h.clear();
    const p = this.ghost && this.h.screen(this.ghost.x, this.ghost.y);
    // What a finger could reach is in view, even between two panels.
    const lost = !p || (this.settled !== this.view && (p.x < c.x0 || p.y < c.y0 || p.x > c.x1 || p.y > c.y1));
    if (this.ghostOf === mode.building && !(lost && !this.gesture && !this.moving)) return;
    this.ghostOf = mode.building;
    mode.anchor = null;
    this.ghost = this.propose(mode.building);
  }

  // -- Frame -----------------------------------------------------------------

  private get moving(): boolean {
    return Math.hypot(this.glide.x, this.glide.y) > 0.5;
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const g = this.gesture;
    if (g?.kind === 'press' && this.rests((g.held += Math.min(dt, 0.1) * 1000))) {
      this.gesture = { kind: 'hold', x: g.x, y: g.y };
      this.band = normalizeBox(g.x - SEED, g.y - SEED, g.x + SEED, g.y + SEED);
      if (typeof navigator !== 'undefined') navigator.vibrate?.(12);
    }
    if (!g && this.moving) {
      this.h.rig.drag(this.glide.x * dt, this.glide.y * dt);
      const k = Math.exp(-dt * 5.5);
      this.glide.x *= k;
      this.glide.y *= k;
    }
    this.updateGhost();
  }

  dispose(): void {
    for (const f of this.undo) f();
    this.undo.length = 0;
    this.reset();
  }
}
