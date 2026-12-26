import { device } from '../../shared/device';
import type { Settings } from '../../shared/save';
import type { Actions, TargetOrder } from './actions';
import type { CameraRig } from './camera';
import { buttonForKey, commandCard } from './card';
import { hoverCursor, type CursorKind, type Target } from './orders';
import { normalizeBox, type ScreenBox } from './selection';

export interface ControlHost {
  readonly canvas: HTMLElement;
  readonly rig: CameraRig;
  readonly actions: Actions;
  settings(): Settings;
  /** Entity under a client position. */
  pick(clientX: number, clientY: number): Target;
  /** Ids of own units inside a client-space rectangle (or one building). */
  box(b: ScreenBox): number[];
  /** Own units of the same type currently on screen. */
  sameType(id: number): number[];
  ground(clientX: number, clientY: number): { x: number; y: number };
  setCursor(c: CursorKind | 'attackMove' | 'patrol' | 'place'): void;
  lastAlert(): { x: number; y: number } | null;
  home(): { x: number; y: number } | null;
  uiEvent(e: 'cameraPanned' | 'cameraZoomed' | 'boxSelected'): void;
  pauseRequested(): void;
}

const PAN_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const AIM: Record<TargetOrder, CursorKind | 'attackMove' | 'patrol' | 'place'> = { move: 'move', attackMove: 'attackMove', patrol: 'patrol', clear: 'build', placePad: 'place', placeMine: 'place', sweep: 'place', 'support:flare': 'place', rally: 'rally' };
const DRAG_PIXELS = 6;
const EDGE_PIXELS = 10;
const DOUBLE_MS = 340;
/** Tiles per second at the default zoom. */
const PAN_SPEED = 24;

/**
 * Mouse and keyboard. Holds no game state: it translates raw input into
 * Actions and camera moves, and is completely silent while disabled.
 */
export class Controls {
  /** Rubber band in client pixels while dragging, for the HUD to draw. */
  band: ScreenBox | null = null;
  hover: Target = null;
  mouse = { x: 0, y: 0, over: false };
  private enabled = true;
  private readonly keys = new Set<string>();
  private press: { x: number; y: number; time: number; shift: boolean } | null = null;
  private drag: { x: number; y: number } | null = null;
  private lastClick = { time: -1e9, id: -1 };
  private lastDigit = { time: -1e9, n: -1 };
  private inside = false;
  private panned = 0;
  /** The mouse is drawing out a barricade. A finger does that in its own way. */
  private wall = false;
  private readonly undo: (() => void)[] = [];

  constructor(private readonly h: ControlHost) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, o);
      this.undo.push(() => t.removeEventListener(type, fn as EventListener, o));
    };
    const c = h.canvas;
    on(c, 'mousedown', this.onDown);
    on(window, 'mousemove', this.onMove);
    on(window, 'mouseup', this.onUp);
    on(c, 'wheel', this.onWheel, { passive: false });
    on(c, 'mouseenter', () => (this.mouse.over = true));
    on(c, 'mouseleave', () => (this.mouse.over = false));
    on(window, 'keydown', this.onKey, { capture: true });
    on(window, 'keyup', (e) => this.keys.delete(e.code), { capture: true });
    on(window, 'blur', () => this.reset());
    document.documentElement.addEventListener('mouseleave', this.onLeave);
    document.documentElement.addEventListener('mouseenter', this.onEnter);
    this.undo.push(() => {
      document.documentElement.removeEventListener('mouseleave', this.onLeave);
      document.documentElement.removeEventListener('mouseenter', this.onEnter);
    });
  }

  private onLeave = (): void => {
    this.inside = false;
  };
  private onEnter = (): void => {
    this.inside = true;
  };

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    this.reset();
  }

  private reset(): void {
    this.keys.clear();
    this.press = null;
    this.drag = null;
    this.band = null;
    this.wall = false;
    const m = this.h.actions.mode;
    if (m.kind === 'place') m.anchor = null;
  }

  private onDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    const { actions } = this.h;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    if (e.button === 1) {
      this.drag = this.h.ground(e.clientX, e.clientY);
      return;
    }
    const at = this.h.ground(e.clientX, e.clientY);
    if (e.button === 2) {
      if (actions.mode.kind !== 'normal') {
        actions.mode = { kind: 'normal' };
        return;
      }
      actions.context(this.h.pick(e.clientX, e.clientY), at.x, at.y, e.shiftKey);
      return;
    }
    if (e.button !== 0) return;
    if (actions.mode.kind === 'target') {
      actions.target(actions.mode.order, this.h.pick(e.clientX, e.clientY), at.x, at.y, e.shiftKey);
      return;
    }
    if (actions.mode.kind === 'place') {
      if (actions.mode.building === 'barricade') {
        this.wall = true;
        actions.mode.anchor = actions.ghostSpots(at.x, at.y)[0];
      } else actions.place(at.x, at.y, e.shiftKey);
      return;
    }
    this.press = { x: e.clientX, y: e.clientY, time: performance.now(), shift: e.shiftKey };
  };

  private onMove = (e: MouseEvent): void => {
    this.inside = true;
    if (!this.enabled) return;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    if (this.drag) {
      const now = this.h.ground(e.clientX, e.clientY);
      this.h.rig.drag(this.drag.x - now.x, this.drag.y - now.y);
      this.h.rig.update(0);
      this.drag = this.h.ground(e.clientX, e.clientY);
      this.countPan(1);
      return;
    }
    if (this.press && (this.band || Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > DRAG_PIXELS)) this.band = normalizeBox(this.press.x, this.press.y, e.clientX, e.clientY);
  };

  private onUp = (e: MouseEvent): void => {
    if (!this.enabled) return;
    const { actions } = this.h;
    if (e.button === 1) {
      this.drag = null;
      return;
    }
    if (e.button !== 0) return;
    const { wall } = this;
    this.wall = false;
    if (wall && actions.mode.kind === 'place' && actions.mode.anchor) {
      const at = this.h.ground(e.clientX, e.clientY);
      actions.place(at.x, at.y, e.shiftKey);
      return;
    }
    const { press, band } = this;
    this.press = null;
    this.band = null;
    if (!press) return;
    if (band) {
      const ids = this.h.box(band);
      if (ids.length || !press.shift) actions.select(ids, press.shift);
      if (ids.length) this.h.uiEvent('boxSelected');
      return;
    }
    const t = this.h.pick(e.clientX, e.clientY);
    const now = performance.now();
    if (!t) {
      if (!press.shift) actions.select([]);
      this.lastClick.id = -1;
      return;
    }
    const again = now - this.lastClick.time < DOUBLE_MS && this.lastClick.id === t.id;
    this.lastClick = { time: now, id: t.id };
    if (again && t.kind === 'unit' && t.faction === 'player') actions.select(this.h.sameType(t.id), false);
    else actions.select([t.id], press.shift);
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (!this.enabled) return;
    const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const steps = Math.max(-2, Math.min(2, px / 100));
    if (this.h.rig.zoom(steps, this.h.ground(e.clientX, e.clientY))) this.h.uiEvent('cameraZoomed');
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const { actions } = this.h;
    const mod = e.ctrlKey || e.metaKey;
    const digit = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : e.code.startsWith('Numpad') ? Number(e.code.slice(6)) : NaN;

    if (digit >= 1 && digit <= 9) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey || mod || e.altKey) actions.assignGroup(digit);
      else {
        const now = performance.now();
        const twice = this.lastDigit.n === digit && now - this.lastDigit.time < 420;
        this.lastDigit = { n: digit, time: now };
        actions.recallGroup(digit, twice);
      }
      return;
    }
    if (mod) {
      if (e.code === 'KeyA') {
        e.preventDefault();
        actions.selectAllCombat();
      } else if (e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'KeyF' || e.code === 'KeyG') e.preventDefault();
      return;
    }
    if (e.altKey) return;
    if (PAN_KEYS[e.code]) {
      e.preventDefault();
      this.keys.add(e.code);
      return;
    }
    switch (e.code) {
      case 'Escape':
        e.preventDefault();
        // The pause screen must not see the key press that opened it.
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (actions.cancelMode()) return;
        if (actions.selection.size) actions.select([]);
        else this.h.pauseRequested();
        return;
      case 'Tab':
      case 'Period':
        e.preventDefault();
        if (!e.repeat) actions.selectIdleWorker();
        return;
      case 'Space': {
        e.preventDefault();
        const p = this.h.lastAlert() ?? this.h.home();
        if (p) this.h.rig.lookAt(p.x, p.y);
        return;
      }
      case 'Home': {
        e.preventDefault();
        const p = this.h.home();
        if (p) this.h.rig.lookAt(p.x, p.y);
        return;
      }
      case 'Equal':
      case 'NumpadAdd':
      case 'PageUp':
        e.preventDefault();
        if (this.h.rig.zoom(-1, null)) this.h.uiEvent('cameraZoomed');
        return;
      case 'Minus':
      case 'NumpadSubtract':
      case 'PageDown':
        e.preventDefault();
        if (this.h.rig.zoom(1, null)) this.h.uiEvent('cameraZoomed');
        return;
      case 'Enter':
      case 'Slash':
      case 'Quote':
        e.preventDefault(); // Firefox quick find, focused buttons
        return;
    }
    const b = buttonForKey(commandCard(actions.session, actions.selection, actions.page), e.code);
    if (!b) return;
    e.preventDefault();
    if (e.repeat) return;
    if (b.enabled) actions.run(b.action);
    else actions.refuse(b.reason, b.cost);
  };

  private countPan(d: number): void {
    this.panned += d;
    if (this.panned > 3) {
      this.panned = -1e9;
      this.h.uiEvent('cameraPanned');
    }
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const { rig, actions } = this.h;
    const s = this.h.settings();
    let dx = 0;
    let dy = 0;
    for (const k of this.keys) {
      dx += PAN_KEYS[k][0];
      dy += PAN_KEYS[k][1];
    }
    if (s.edgeScroll && !device.touch && this.inside && !this.drag && !this.band && document.hasFocus()) {
      const { x, y } = this.mouse;
      if (x <= EDGE_PIXELS) dx -= 1;
      else if (x >= innerWidth - 1 - EDGE_PIXELS) dx += 1;
      if (y <= EDGE_PIXELS) dy -= 1;
      else if (y >= innerHeight - 1 - EDGE_PIXELS) dy += 1;
    }
    if (dx || dy) {
      const l = Math.hypot(dx, dy);
      const v = (PAN_SPEED * s.cameraSpeed * rig.span) / 28 * dt;
      rig.pan((dx / l) * v, (dy / l) * v);
      this.countPan(v);
    }
    this.hover = !device.touch && this.mouse.over && !this.band && !this.drag && actions.mode.kind !== 'place' ? this.h.pick(this.mouse.x, this.mouse.y) : null;
    if (actions.mode.kind === 'place') this.h.setCursor('place');
    else if (actions.mode.kind === 'target') this.h.setCursor(AIM[actions.mode.order]);
    else {
      const { state } = actions.session;
      this.h.setCursor(hoverCursor(actions.selection.commandable(state), actions.selection.building(state), this.hover));
    }
  }

  dispose(): void {
    for (const f of this.undo) f();
    this.undo.length = 0;
    this.reset();
  }
}
