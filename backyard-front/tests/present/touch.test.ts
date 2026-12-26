import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '../../src/app/session';
import { MISSIONS } from '../../src/campaign/missions';
import { Actions, type Feedback } from '../../src/present/input/actions';
import { CameraRig, ZOOM, clampFocus, footprint, touchZoom } from '../../src/present/input/camera';
import type { Target } from '../../src/present/input/orders';
import { Selection, boxSelect, type Point } from '../../src/present/input/selection';
import { HOLD_MS, Touch } from '../../src/present/input/touch';
import { touchLayout } from '../../src/present/hud/hud';
import { BUILDING_DEFS } from '../../src/shared/catalog';
import type { GameSession } from '../../src/shared/mission';
import type { UnitState, UnitType } from '../../src/shared/types';

const W = 844;
const H = 390;

/** Fingers on a flat stand-in for the battlefield, with the real camera, orders and simulation. */
class Bench {
  readonly selection = new Selection();
  readonly events: string[] = [];
  readonly toasts: string[] = [];
  readonly actions: Actions;
  readonly rig: CameraRig;
  readonly touch: Touch;
  t = 1000;

  constructor(readonly session: GameSession) {
    const { mission, terrain } = session;
    const camera = new THREE.PerspectiveCamera(32, W / H, 1, 220);
    this.rig = new CameraRig(camera, terrain, () => 0, mission.start.camera);
    const zoom = touchZoom(W, H);
    this.rig.setRange(zoom, zoom.start);
    this.rig.update(1);
    const fx: Feedback = {
      marker: () => {}, flash: () => {}, short: () => {}, acknowledge: () => {}, lookAt: () => {},
      toast: (m) => this.toasts.push(m),
      ui: (e) => this.events.push(e),
    };
    this.actions = new Actions(session, this.selection, fx);
    this.touch = new Touch({
      canvas: new EventTarget() as unknown as HTMLElement,
      rig: this.rig,
      actions: this.actions,
      pick: (x, y) => this.pick(x, y),
      box: (b) => boxSelect(session.state, b, (e) => this.screen(e.x, e.y)),
      sameType: (id) => [...session.state.units.values()].filter((u) => u.type === session.state.units.get(id)!.type && u.faction === 'player').map((u) => u.id),
      ground: (x, y) => this.rig.pick((x / W) * 2 - 1, 1 - (y / H) * 2),
      screen: (x, y) => this.screen(x, y),
      clear: () => ({ x0: 0, y0: 50, x1: W, y1: 260 }),
      uiEvent: (e) => this.events.push(e),
    });
  }

  screen(x: number, y: number): Point {
    return this.rig.project(x, 0, y, W, H, { x: 0, y: 0 });
  }

  private pick(x: number, y: number): Target {
    const { state } = this.session;
    let best: Target = null;
    let d = 16;
    for (const e of [...state.units.values(), ...state.nodes.values()]) {
      const p = this.screen(e.x, e.y);
      const q = Math.hypot(p.x - x, p.y - y);
      if (q < d) [best, d] = [e, q];
    }
    if (best) return best;
    const g = this.rig.pick((x / W) * 2 - 1, 1 - (y / H) * 2);
    return [...state.buildings.values()].find((b) => Math.abs(b.x - g.x) < b.size / 2 && Math.abs(b.y - g.y) < b.size / 2) ?? null;
  }

  of(type: UnitType): UnitState[] {
    return [...this.session.state.units.values()].filter((u) => u.type === type && u.faction === 'player');
  }

  tap(p: Point): void {
    this.touch.down(1, p.x, p.y, this.t);
    this.touch.up(1, p.x, p.y, (this.t += 70));
    this.t += 60;
  }

  /** Rests for `rest` milliseconds, then moves there and lifts off. */
  drag(a: Point, b: Point, rest = 0): void {
    this.touch.down(1, a.x, a.y, this.t);
    if (rest) this.rest(rest);
    for (let i = 1; i <= 10; i++) this.touch.move(1, a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10, (this.t += 16));
    this.touch.up(1, b.x, b.y, (this.t += 200));
  }

  rest(ms: number): void {
    for (let i = 0; i < ms; i += 20) this.touch.update(0.02);
    this.t += ms;
  }

  hold(p: Point): void {
    this.touch.down(1, p.x, p.y, this.t);
    this.rest(HOLD_MS + 20);
    this.touch.up(1, p.x, p.y, (this.t += 20));
  }

  /** A box around these units, with a little air. */
  around(units: UnitState[]): [Point, Point] {
    const p = units.map((u) => this.screen(u.x, u.y));
    return [
      { x: Math.min(...p.map((q) => q.x)) - 24, y: Math.min(...p.map((q) => q.y)) - 24 },
      { x: Math.max(...p.map((q) => q.x)) + 24, y: Math.max(...p.map((q) => q.y)) + 24 },
    ];
  }
}

let b: Bench;
const issued = () => (b.session as unknown as { issue: ReturnType<typeof vi.fn> }).issue.mock.calls.map((c) => c[0]);
beforeEach(() => {
  const session = createSession(MISSIONS[1]);
  for (let i = 0; i < 5; i++) session.tick();
  const { issue } = session;
  b = new Bench({ ...session, issue: vi.fn(issue) });
  const hq = [...session.state.buildings.values()].find((q) => q.type === 'hq')!;
  b.rig.lookAt(hq.x + 2, hq.y, true);
  b.rig.update(1);
});
const free = (): Point => {
  const { sim, state } = b.session;
  const hq = [...state.buildings.values()].find((q) => q.type === 'hq')!;
  for (let r = 3; r < 9; r++)
    for (const [i, j] of [[r, 0], [r, 2], [r, -2], [-r, 0], [0, r], [0, -r]])
      if (sim.checkPlacement('depot', Math.round(hq.x + i), Math.round(hq.y + j)).ok) return { x: Math.round(hq.x + i) + 1, y: Math.round(hq.y + j) + 1 };
  throw new Error('no room');
};

describe('one finger on the ground', () => {
  it('drags the view so that the ground stays under the finger', () => {
    const a = { x: 500, y: 180 };
    const to = { x: 380, y: 150 };
    const grabbed = b.rig.pick((a.x / W) * 2 - 1, 1 - (a.y / H) * 2);
    b.drag(a, to);
    const now = b.rig.pick((to.x / W) * 2 - 1, 1 - (to.y / H) * 2);
    expect(Math.hypot(now.x - grabbed.x, now.y - grabbed.y)).toBeLessThan(0.05);
    expect(b.events).toContain('cameraPanned');
    expect(issued()).toEqual([]);
    expect(b.selection.size).toBe(0);
  });

  it('glides on after a flick and stops at the next touch', () => {
    b.touch.down(1, 300, 200, b.t);
    for (let i = 1; i <= 6; i++) b.touch.move(1, 300 - i * 14, 200, (b.t += 16));
    b.touch.up(1, 216, 200, (b.t += 8));
    const from = b.rig.x;
    b.touch.update(0.05);
    expect(b.rig.x).toBeGreaterThan(from + 0.1);
    b.touch.down(1, 300, 200, b.t);
    b.touch.up(1, 300, 200, (b.t += 50));
    const rested = b.rig.x;
    b.touch.update(0.05);
    expect(b.rig.x).toBe(rested);
  });

  it('counts a trembling tap as a tap', () => {
    const [u] = b.of('trooper');
    const p = b.screen(u.x, u.y);
    b.touch.down(1, p.x, p.y, b.t);
    b.touch.move(1, p.x + 5, p.y - 4, (b.t += 30));
    b.touch.up(1, p.x + 5, p.y - 4, (b.t += 30));
    expect(b.selection.ids).toEqual([u.id]);
  });
});

describe('a phone that stutters', () => {
  it('does not take a drag for a box, or a tap for a rest', () => {
    const [p, q] = b.around(b.of('trooper'));
    b.touch.down(1, p.x, p.y, b.t);
    b.touch.update(0.9); // one very long frame before the first movement arrives
    b.touch.move(1, q.x, q.y, (b.t += 950));
    expect(b.touch.band).toBeNull();
    b.touch.up(1, q.x, q.y, (b.t += 20));
    expect(b.selection.size).toBe(0);
  });
});

describe('two fingers', () => {
  it('zoom, and keep what is between them between them', () => {
    const at = b.rig.pick(0, 0);
    const { span } = b.rig;
    b.touch.down(1, W / 2 - 60, H / 2, b.t);
    b.touch.down(2, W / 2 + 60, H / 2, b.t);
    for (let i = 1; i <= 8; i++) {
      b.touch.move(1, W / 2 - 60 - i * 5, H / 2, (b.t += 16));
      b.touch.move(2, W / 2 + 60 + i * 5, H / 2, b.t);
    }
    expect(b.rig.span / span).toBeCloseTo(0.6, 1);
    const now = b.rig.pick(0, 0);
    expect(Math.hypot(now.x - at.x, now.y - at.y)).toBeLessThan(0.3);
    expect(b.events).toContain('cameraZoomed');
    // Lifting one finger neither jumps nor selects anything.
    const [x, y] = [b.rig.x, b.rig.y];
    b.touch.up(2, W / 2 + 100, H / 2, (b.t += 16));
    b.touch.up(1, W / 2 - 100, H / 2, (b.t += 90));
    expect(Math.hypot(b.rig.x - x, b.rig.y - y)).toBeLessThan(0.05);
    expect(issued()).toEqual([]);
  });

  it('never leave the range that belongs to the screen', () => {
    for (const [a, c] of [[20, 400], [400, 20]]) {
      b.touch.down(1, W / 2 - a, 200, b.t);
      b.touch.down(2, W / 2 + a, 200, b.t);
      b.touch.move(1, W / 2 - c, 200, (b.t += 16));
      b.touch.move(2, W / 2 + c, 200, b.t);
      b.touch.up(1, 0, 0, b.t);
      b.touch.up(2, 0, 0, b.t);
      expect(b.rig.span).toBeGreaterThanOrEqual(b.rig.zoomRange.min - 1e-9);
      expect(b.rig.span).toBeLessThanOrEqual(b.rig.zoomRange.max + 1e-9);
    }
  });
});

describe('taps', () => {
  it('select a unit, and all of its kind when tapped twice', () => {
    const troopers = b.of('trooper');
    const p = b.screen(troopers[0].x, troopers[0].y);
    b.tap(p);
    expect(b.selection.ids).toEqual([troopers[0].id]);
    b.tap(p);
    expect(b.selection.size).toBe(troopers.length);
  });

  it('send selected units to the ground, and to work on what is there', () => {
    const [w] = b.of('worker');
    b.actions.select([w.id]);
    const f = free();
    b.tap(b.screen(f.x, f.y));
    expect(issued().at(-1)).toMatchObject({ type: 'move', units: [w.id] });
    const n = [...b.session.state.nodes.values()].filter((q) => q.resource === 'plastic').sort((p, q) => Math.hypot(p.x - w.x, p.y - w.y) - Math.hypot(q.x - w.x, q.y - w.y))[0];
    b.rig.lookAt(n.x, n.y, true);
    b.rig.update(1);
    b.tap(b.screen(n.x, n.y));
    expect(issued().at(-1)).toMatchObject({ type: 'gather', node: n.id });
  });

  it('on the ground with only a building selected let go of it', () => {
    const hq = [...b.session.state.buildings.values()].find((q) => q.type === 'hq')!;
    b.tap(b.screen(hq.x, hq.y));
    expect(b.selection.ids).toEqual([hq.id]);
    const f = free();
    b.tap(b.screen(f.x, f.y));
    expect(b.selection.size).toBe(0);
    expect(issued()).toEqual([]);
  });

  it('join the selection and line up orders while Add is on', () => {
    const [t1, t2] = b.of('trooper');
    b.touch.adding = true;
    b.actions.select([t1.id]);
    b.tap(b.screen(t2.x, t2.y));
    expect([...b.selection.ids].sort()).toEqual([t1.id, t2.id].sort());
    const f = free();
    b.tap(b.screen(f.x, f.y));
    expect(issued().at(-1)).toMatchObject({ type: 'move', queue: true });
  });

  it('carry on with an unfinished structure instead of selecting it', () => {
    const [w] = b.of('worker');
    b.actions.select([w.id]);
    const f = free();
    expect(b.session.issue({ type: 'build', units: [w.id], building: 'depot', tx: f.x - 1, ty: f.y - 1 }).ok).toBe(true);
    b.session.issue({ type: 'stop', units: [w.id] });
    const site = [...b.session.state.buildings.values()].find((q) => q.type === 'depot')!;
    b.tap(b.screen(site.x, site.y));
    expect(b.selection.ids).toEqual([w.id]);
    expect(issued().at(-1)).toMatchObject({ target: site.id });
  });
});

describe('a finger that rests', () => {
  it('draws a box once it moves', () => {
    const troopers = b.of('trooper');
    const [p, q] = b.around(troopers);
    b.drag(p, q, HOLD_MS + 30);
    expect(b.selection.size).toBeGreaterThanOrEqual(troopers.length);
    expect(b.events).toContain('boxSelected');
    expect(b.touch.band).toBeNull();
  });

  it('is not needed after the Box button, which works once', () => {
    const [p, q] = b.around(b.of('trooper'));
    b.touch.boxing = true;
    b.drag(p, q);
    expect(b.selection.size).toBeGreaterThan(1);
    expect(b.touch.boxing).toBe(false);
  });

  it('gives the other order: repair for a damaged building', () => {
    const [w] = b.of('worker');
    const hq = [...b.session.state.buildings.values()].find((q) => q.type === 'hq')!;
    hq.hp *= 0.5;
    b.actions.select([w.id]);
    b.hold(b.screen(hq.x, hq.y));
    expect(issued().at(-1)).toMatchObject({ type: 'repair', target: hq.id });
  });

  it('sets a rally point, like the Rally button', () => {
    const hq = [...b.session.state.buildings.values()].find((q) => q.type === 'hq')!;
    b.actions.select([hq.id]);
    const f = free();
    b.hold(b.screen(f.x, f.y));
    expect(issued().at(-1)).toMatchObject({ type: 'setRally', building: hq.id });
    b.actions.arm('rally');
    b.tap(b.screen(f.x + 1, f.y));
    expect(issued()).toHaveLength(2);
    expect(issued().at(-1)).toMatchObject({ type: 'setRally', building: hq.id });
    expect(b.actions.mode.kind).toBe('normal');
    expect(b.selection.ids).toEqual([hq.id]);
  });
});

describe('placing a structure', () => {
  const place = (building: 'depot' | 'barricade') => {
    b.actions.select([b.of('worker')[0].id]);
    b.actions.mode = { kind: 'place', building, anchor: null };
    b.touch.update(0.016);
  };

  it('starts at a spot where it can stand, in the open part of the screen', () => {
    place('depot');
    const g = b.touch.ghost!;
    const [spot] = b.actions.ghostSpots(g.x, g.y);
    expect(b.session.sim.checkPlacement('depot', spot.tx, spot.ty).ok).toBe(true);
    const p = b.screen(g.x, g.y);
    expect(p.y).toBeGreaterThan(40);
    expect(p.y).toBeLessThan(270);
  });

  it('is dragged into place, and built only when confirmed', () => {
    place('depot');
    const g = b.touch.ghost!;
    const p = b.screen(g.x, g.y);
    const f = free();
    const q = b.screen(f.x, f.y);
    const { x, y } = b.rig;
    b.drag(p, q);
    expect([b.rig.x, b.rig.y]).toEqual([x, y]);
    expect(Math.hypot(b.touch.ghost!.x - f.x, b.touch.ghost!.y - f.y)).toBeLessThan(0.2);
    expect(issued()).toEqual([]);
    b.touch.confirm();
    expect(issued().at(-1)).toMatchObject({ type: 'build', building: 'depot', tx: f.x - 1, ty: f.y - 1 });
    expect(b.actions.mode.kind).toBe('normal');
    b.touch.update(0.016);
    expect(b.touch.ghost).toBeNull();
  });

  it('jumps to a tap, and leaves the view free to move', () => {
    place('depot');
    const f = free();
    b.tap(b.screen(f.x, f.y));
    expect(Math.hypot(b.touch.ghost!.x - f.x, b.touch.ghost!.y - f.y)).toBeLessThan(0.1);
    const from = b.rig.x;
    b.drag({ x: 120, y: 240 }, { x: 60, y: 240 });
    expect(b.rig.x).not.toBe(from);
    expect(b.actions.mode.kind).toBe('place');
  });

  it('moves to a tap close by, but stays when it is tapped itself', () => {
    place('barricade');
    const g = { ...b.touch.ghost! };
    b.tap(b.screen(g.x + 0.2, g.y));
    expect(b.touch.ghost).toEqual(g);
    b.tap(b.screen(g.x - 1, g.y + 1));
    expect(Math.hypot(b.touch.ghost!.x - g.x + 1, b.touch.ghost!.y - g.y - 1)).toBeLessThan(0.1);
  });

  it('comes along when the view has moved far away', () => {
    place('depot');
    b.rig.lookAt(b.rig.x + 26, b.rig.y, true);
    b.rig.update(1);
    b.touch.update(0.016);
    const p = b.screen(b.touch.ghost!.x, b.touch.ghost!.y);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(W);
  });

  it('draws a barricade out into a line', () => {
    place('barricade');
    const g = b.touch.ghost!;
    const p = b.screen(g.x, g.y);
    b.drag(p, b.screen(g.x + 4, g.y));
    expect(b.actions.ghostSpots(b.touch.ghost!.x, b.touch.ghost!.y).length).toBeGreaterThanOrEqual(4);
  });
});

describe('a screen that is touched', () => {
  const screens = [[844, 390], [667, 375], [932, 430], [640, 360], [390, 844], [360, 640], [430, 932], [1180, 820], [820, 1180]];

  it.each(screens)('shows tiles a finger can hit at %i x %i', (w, h) => {
    const z = touchZoom(w, h);
    expect(z.min).toBeLessThan(z.start);
    expect(z.start).toBeLessThan(z.max);
    expect(z.max).toBeLessThanOrEqual(ZOOM.max);
    expect(w / z.start).toBeGreaterThan(25);
    // Enough yard from north to south to see an attack coming.
    const f = footprint(z.max, w / h, z);
    expect(f.north + f.south).toBeGreaterThan(15);
    const map = { width: 96, height: 64 };
    const c = clampFocus(0, 0, z.max, w / h, map, 2, z);
    expect(Number.isFinite(c.x + c.y)).toBe(true);
  });

  it.each(screens)('keeps the buttons of the HUD large enough at %i x %i', (w, h) => {
    const { em, compact, tall } = touchLayout(w, h);
    expect(em).toBeGreaterThanOrEqual(10.4);
    expect(tall).toBe(w < 620 && h > w);
    expect(compact).toBe(w < 900 || h < 560);
    // Five buttons, the map and a line about what is selected fit side by side, or that line lies on top.
    const gaps = 3.1 * em;
    if (tall) expect(7 * em + 5 * Math.max(3.6 * em, 44) + gaps).toBeLessThan(w);
    else if (compact) expect(7 * em + 5 * Math.max(4 * em, 48) + gaps + 13 * em).toBeLessThan(w);
  });
});
