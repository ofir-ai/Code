import type * as THREE from 'three';
import { ARMIES, BUILDING_DEFS, SPEAKERS, SUPPORT_DEFS, UNIT_DEFS, UPGRADE_DEFS, amount, type Cost } from '../../shared/catalog';
import type { GameEvent } from '../../shared/events';
import type { GameSession, ObjectiveView, UiEvent } from '../../shared/mission';
import { device, onDeviceChange } from '../../shared/device';
import type { Settings } from '../../shared/save';
import { say } from '../../shared/touch-text';
import { RIVALS, isRival, type RivalId, type UpcomingWave, type ZoneState } from '../../shared/types';
import type { EntityView } from '../gfx/entities';
import type { Actions, TargetOrder } from '../input/actions';
import type { CameraRig } from '../input/camera';
import { atHand, commandCard, type CardButton, type CardPage } from '../input/card';
import type { Target } from '../input/orders';
import { HOLD_MS, type Touch } from '../input/touch';
import { idleWorkers, isEnemy, type Point, type ScreenBox, type Selection } from '../input/selection';
import { clock, el, escapeHtml, setAttr, setClass, setStyle, setText } from './dom';
import { IconStudio, mouseGlyph, svg, type IconKey } from './icons';
import { Minimap } from './minimap';
import { SelectionPanel } from './selection-panel';
import '../hud.css';
import './touch.css';
import './phone.css';

export interface HudContext {
  readonly session: GameSession;
  readonly selection: Selection;
  readonly actions: Actions;
  readonly rig: CameraRig;
  readonly entities: EntityView;
  readonly corners: readonly Point[];
  readonly renderer: THREE.WebGLRenderer;
  readonly environment: THREE.Texture | null;
  /** Fingers on the battlefield; built after the HUD. */
  touch(): Touch;
  settings(): Settings;
  project(x: number, h: number, y: number, out: Point): Point;
  ground(x: number, y: number): number;
  uiEvent(e: UiEvent): void;
  pauseRequested(): void;
}

interface Alert {
  text: string;
  tone: 'warning' | 'info';
  x: number;
  y: number;
  t: number;
  life: number;
  node: HTMLButtonElement;
}

interface FloatText {
  node: HTMLElement;
  x: number;
  y: number;
  h: number;
  t: number;
}

interface ObjectiveRow {
  row: HTMLButtonElement;
  count: HTMLElement;
  bar: HTMLElement;
  hint: HTMLElement;
}

const SPEAKER_ICON: Record<string, IconKey> = {
  [SPEAKERS.command]: 'u:trooper',
  [SPEAKERS.engineer]: 'u:worker',
  [SPEAKERS.scout]: 'u:scout',
  [SPEAKERS.field]: 'u:medic',
};
type Tool = 'army' | 'box' | 'add' | 'drop' | 'group' | 'rally';
const TOOLS: [Tool, string, string, string][] = [
  ['army', 'units', 'Army', 'Select all combat units'],
  ['box', 'box', 'Box', 'Draw a box with the next drag'],
  ['add', 'add', 'Add', 'Add to the selection and line up orders'],
  ['drop', 'cross', 'Deselect', 'Deselect'],
  ['group', 'group', 'Group', 'Make a group of the selected units'],
  ['rally', 'flag', 'Rally', 'Set the rally point'],
];
/** A phone shows the current order in full for this long, in seconds, then folds it up. */
const GOAL_TIME = 9;
const FLOATS = 16;
/** Arrows at the screen edge pointing at trouble out of view. */
const POINTERS = 4;

/** Size multiplier for the whole HUD: 1 at 1280x720, 1.55 at 2560x1440. */
export function hudScale(width: number, height: number): number {
  const k = Math.min(width / 1280, height / 720);
  return Math.max(0.93, Math.min(1.8, 1 + (k - 1) * 0.55));
}

export interface TouchLayout {
  /** Root font size in pixels. */
  em: number;
  /** A phone, or a small window: details give way to the battlefield. */
  compact: boolean;
  /** A phone held upright: panels stack. */
  tall: boolean;
}

/** The HUD on a screen that is touched. Buttons on the command card stay about 50 pixels wide. */
export function touchLayout(width: number, height: number): TouchLayout {
  const tall = width < 620 && height > width;
  const compact = tall || height < 560 || width < 900;
  const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const em = tall ? clamp(10.8, width / 30.5, 14.5) : compact ? clamp(10.4, Math.min(height / 30, width / 62), 14.5) : clamp(13, Math.min(height / 50, width / 72), 16);
  return { em, compact, tall };
}

/** What to do next while an order waits for a tap. */
const AIM_TEXT: Record<TargetOrder, [string, string]> = {
  move: ['Move', 'Tap where they should go.'],
  attackMove: ['Attack-move', 'Tap where to advance. They fight whatever they meet.'],
  patrol: ['Patrol', 'Tap the far end of the patrol.'],
  clear: ['Clear dirt', 'Tap a Dirt Mound or a Tunnel Exit.'],
  placePad: ['Sticker pad', 'Tap the spot for the pad.'],
  placeMine: ['Lay a mine', 'Tap the spot for the mine.'],
  sweep: ['Sweep for mines', 'Tap the middle of the ground to sweep.'],
  'support:flare': ['Flare Kite', 'Tap where you want to see.'],
  rally: ['Rally point', 'Tap where new units should go. Something to gather works too.'],
};

export function progressLabel(p: NonNullable<ObjectiveView['progress']>): string {
  if (p.unit === 'percent') return `${Math.floor(Math.min(p.current, p.target))}%`;
  const show = (v: number) => (p.unit === 'time' ? clock(v) : `${Math.floor(v)}`);
  return `${show(Math.min(p.current, p.target))} / ${show(p.target)}`;
}

/**
 * DOM heads-up display. Parts look moulded in olive plastic and hang from a
 * runner like pieces of a model kit. Reads session state, acts via Actions.
 */
export class Hud {
  private readonly root = el('div', 'hud');
  private readonly studio: IconStudio;
  private readonly bandNode = el('div', 'hud-band');
  private readonly res: Record<'plastic' | 'power' | 'units', { node: HTMLElement; value: HTMLElement; shown: number }>;
  private readonly rate: HTMLElement;
  private readonly idle: HTMLButtonElement;
  private readonly resPart = el('section', 'h-part res');
  private readonly clock = el('div', 'h-well');
  private readonly timePart = el('section', 'h-part time');
  private readonly time: HTMLElement;
  private readonly orders: HTMLElement;
  private readonly rows = new Map<string, ObjectiveRow>();
  private readonly left = el('div', 'hud-left');
  private readonly tip = el('aside', 'h-tip');
  private tipId: string | null = null;
  private readonly waves = el('div', 'h-waves');
  private readonly waveNodes = new Map<string, { node: HTMLButtonElement; eta: HTMLElement; arrow: HTMLElement; wave: UpcomingWave }>();
  private readonly alertBox = el('div', 'h-alerts');
  private readonly alerts: Alert[] = [];
  private readonly radio = el('div', 'h-radio');
  private readonly messages: { node: HTMLElement; t: number; life: number }[] = [];
  private readonly toastNode = el('div', 'h-toast');
  private toastTime = 0;
  private readonly minimapCanvas = el('canvas', 'h-map');
  private readonly minimap: Minimap;
  private readonly panel: SelectionPanel;
  private readonly card = el('section', 'h-part h-card');
  private readonly cardTitle: HTMLElement;
  private readonly cardGrid: HTMLElement;
  /** Phones only: opens the drawer with everything that is not in the row of buttons. */
  private readonly moreButton = el('button', 'h-moar', `${svg('more')}<span>More</span>`);
  private readonly drawer = el('div', 'h-drawer');
  private readonly rest = el('div', 'h-grid h-rest');
  private readonly side = el('div', 'h-side');
  private readonly veil = el('div', 'h-veil');
  private more = false;
  private goalTime = GOAL_TIME;
  private goalSig = '';
  private buttons: CardButton[] = [];
  private cardSig = '';
  private cardClock = 1;
  private cardSelection = -1;
  private cardPage: CardPage = 'main';
  private readonly tooltip = el('div', 'h-tooltip');
  private hovered: string | null = null;
  private readonly groups = el('nav', 'h-groups');
  private groupSig = '';
  private lastGroup = { n: 0, t: -1e9 };
  private readonly bottom = el('footer', 'hud-bottom');
  private readonly centre = el('div', 'hud-centre');
  private readonly middle = el('div', 'h-middle');
  /** For fingers only: what a keyboard would offer. */
  private readonly tools = el('nav', 'h-tools');
  private readonly tool = {} as Record<Tool, HTMLButtonElement>;
  /** For fingers only: says what the next tap does, and gets out of it. */
  private readonly aim = el('section', 'h-part h-aim');
  private place = { ok: true, reason: null as string | null, count: 0 };
  /** Height of the panels along the lower edge, in pixels. */
  private dock = 0;
  private compact = false;
  private readonly off: () => void;
  private readonly floats: FloatText[] = [];
  private nextFloat = 0;
  private readonly ghostTag = el('div', 'ghost-tag');
  private readonly zones = new Map<string, HTMLElement>();
  private readonly held: Set<string>;
  private readonly outcome = el('div', 'h-outcome');
  private readonly pointers: HTMLButtonElement[] = [];
  private readonly pointed: Point[] = Array.from({ length: POINTERS }, () => ({ x: 0, y: 0 }));
  private readonly danger = el('div', 'h-danger');
  private readonly markers: Point[] = [];
  private readonly tmp: Point = { x: 0, y: 0 };
  private width = 0;
  private height = 0;
  /** Lower edge of the orders and tip column. */
  private leftBottom = 0;
  private radioBottom = 0;
  /** Root font size in pixels. */
  private em = 14;

  constructor(host: HTMLElement, private readonly ctx: HudContext) {
    this.studio = new IconStudio(ctx.renderer, ctx.environment);
    const icon = (k: IconKey, army?: RivalId) => this.studio.get(k, army);
    const { root } = this;

    // Labels in the world sit below every panel.
    const worldLayer = el('div', 'world-layer');
    for (let i = 0; i < FLOATS; i++) {
      const node = el('span', 'h-float');
      worldLayer.append(node);
      this.floats.push({ node, x: 0, y: 0, h: 0, t: 9 });
    }
    for (let i = 0; i < POINTERS; i++) {
      const node = el('button', 'h-pointer', svg('arrow'));
      node.hidden = true;
      node.tabIndex = -1;
      node.setAttribute('aria-label', 'Go to the alert');
      node.addEventListener('click', () => ctx.rig.lookAt(this.pointed[i].x, this.pointed[i].y));
      worldLayer.append(node);
      this.pointers.push(node);
    }
    root.append(this.danger, worldLayer, this.bandNode);
    this.worldLayer = worldLayer;

    // Resources, clock, menu.
    const top = el('header', 'hud-top');
    const { resPart, timePart } = this;
    const well = (key: 'plastic' | 'power' | 'units', label: string) => {
      const node = el('div', `h-well ${key}`, `${svg(key)}<b></b><small></small>`);
      node.dataset.res = key;
      node.title = label;
      resPart.append(node);
      return { node, value: node.querySelector('b')!, shown: -1 };
    };
    this.res = { plastic: well('plastic', 'Plastic'), power: well('power', 'Power'), units: well('units', 'Units / limit') };
    this.rate = this.res.power.node.querySelector('small')!;
    this.idle = el('button', 'h-idle', `${svg('idle')}<b>0</b>`);
    this.idle.dataset.cmd = 'idle';
    this.idle.title = 'Idle Haulers and work vehicles (Tab)';
    this.idle.tabIndex = -1;
    this.idle.addEventListener('click', () => ctx.actions.selectIdleWorker());
    resPart.append(this.idle);
    this.clock.innerHTML = `${svg('clock')}<b></b>`;
    this.time = this.clock.querySelector('b')!;
    timePart.append(this.clock);
    const menu = el('button', 'menu', `${svg('menu')}<span>Menu</span>`);
    menu.dataset.cmd = 'menu';
    menu.tabIndex = -1;
    menu.addEventListener('click', () => ctx.pauseRequested());
    timePart.append(menu);
    top.append(resPart, timePart);

    // Objectives and tip.
    this.held = new Set([...ctx.session.state.zones.values()].filter((z) => z.owner === 'player').map((z) => z.id));
    const left = this.left;
    this.orders = el('section', 'h-part h-orders', `<h2>Orders</h2><div class="h-list"></div><button class="h-more" tabindex="-1" aria-label="All orders">${svg('arrow')}</button>`);
    this.orders.addEventListener('click', (e) => {
      // On a phone the first tap unfolds the list, the next one acts on it.
      const unfold = this.compact && !this.orders.classList.contains('open');
      if (unfold || (e.target as HTMLElement).closest('.h-more')) return void this.orders.classList.toggle('open');
      if (this.compact) this.foldOrders();
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-objective]')?.dataset.objective;
      const o = ctx.session.runtime.objectives.find((x) => x.id === id);
      if (o?.markers.length) ctx.rig.lookAt(o.markers[0].x, o.markers[0].y);
    });
    this.tip.dataset.hud = 'tip';
    this.tip.hidden = true;
    left.append(this.orders, this.tip);

    const { centre, bottom, middle } = this;
    centre.append(this.waves, this.alertBox);
    this.toastNode.dataset.hud = 'toast';
    this.toastNode.setAttribute('role', 'status');

    // Bottom row.
    const mapPart = el('section', 'h-part h-mapbox');
    this.minimapCanvas.width = this.minimapCanvas.height = 200;
    this.minimapCanvas.dataset.hud = 'minimap';
    mapPart.append(this.minimapCanvas);
    this.minimap = new Minimap(this.minimapCanvas, ctx.session.terrain);
    this.bindMinimap();
    this.panel = new SelectionPanel(ctx, icon);
    middle.append(this.groups, this.panel.root);
    this.card.innerHTML = '<h2></h2><div class="h-grid"></div>';
    this.cardTitle = this.card.querySelector('h2')!;
    this.cardGrid = this.card.querySelector('.h-grid')!;
    this.card.addEventListener('click', (e) => this.cardClick(e));
    this.card.addEventListener('mouseover', (e) => !device.touch && this.hover((e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')?.dataset.cmd ?? null));
    this.card.addEventListener('mouseleave', () => !device.touch && this.hover(null));
    this.card.append(this.moreButton);
    this.moreButton.dataset.tool = 'more';
    this.moreButton.tabIndex = -1;
    this.moreButton.setAttribute('aria-label', 'More orders');
    this.moreButton.addEventListener('click', () => this.openDrawer(!this.more));
    this.rest.addEventListener('click', (e) => this.cardClick(e));
    this.veil.addEventListener('pointerdown', () => this.openDrawer(false));
    // A finger that rests on a button reads what it does instead of pressing it.
    for (const grid of [this.card, this.rest]) this.onRest(grid, '[data-cmd]', (b) => this.hover(b.dataset.cmd!), () => this.hover(null));
    this.groups.addEventListener('click', (e) => {
      const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group);
      if (!n) return;
      const now = performance.now();
      const twice = device.touch && this.lastGroup.n === n && now - this.lastGroup.t < 450;
      this.lastGroup = { n, t: now };
      ctx.actions.recallGroup(n, twice);
    });
    this.onRest(this.groups, '[data-group]', (b) => ctx.actions.assignGroup(Number(b.dataset.group)));
    this.buildTools();
    this.drawer.append(this.rest, this.tools);
    this.side.append(this.drawer, this.card, this.aim);
    bottom.append(mapPart, middle, this.side);

    this.tooltip.hidden = true;
    this.ghostTag.hidden = true;
    this.outcome.hidden = true;
    root.append(top, left, centre, this.radio, this.veil, bottom, this.toastNode, this.tooltip, this.ghostTag, this.outcome);
    host.append(root);
    const off = onDeviceChange(() => this.refresh());
    const fold = (e: PointerEvent) => {
      if (this.compact && !this.orders.contains(e.target as Node)) this.foldOrders();
    };
    window.addEventListener('pointerdown', fold, true);
    this.off = () => {
      off();
      window.removeEventListener('pointerdown', fold, true);
    };
  }

  private readonly worldLayer: HTMLElement;

  /** A phone, where little more than the battlefield is shown. */
  get phone(): boolean {
    return this.compact;
  }

  private openDrawer(on: boolean): void {
    this.more = on;
    setClass(this.root, 'more', on);
    setClass(this.moreButton, 'on', on);
    if (!on) this.hover(null);
    this.updateTools();
  }

  private foldOrders(): void {
    if (this.orders.classList.contains('open')) this.goalTime = 0;
    this.orders.classList.remove('open');
  }

  /** The player has picked up a mouse, or put it down: every label and size may change. */
  private refresh(): void {
    this.width = 0;
    this.cardSig = this.groupSig = '';
    this.cardClock = 1;
    this.tipId = null;
    this.hover(null);
    this.panel.refresh();
  }

  /** Calls `fn` once a finger has rested on a matching child, and swallows the click that follows. */
  private onRest(node: HTMLElement, selector: string, fn: (hit: HTMLElement) => void, end?: () => void): void {
    let timer = 0;
    let rested = false;
    const stop = () => {
      clearTimeout(timer);
      if (rested) end?.();
    };
    node.addEventListener('pointerdown', (e) => {
      rested = false;
      const hit = (e.target as HTMLElement).closest<HTMLElement>(selector);
      if (!hit || e.pointerType === 'mouse') return;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        rested = true;
        fn(hit);
      }, HOLD_MS);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) node.addEventListener(type, stop);
    node.addEventListener('click', (e) => {
      if (!rested) return;
      rested = false;
      e.stopImmediatePropagation();
    }, { capture: true });
  }

  private buildTools(): void {
    const { actions, selection } = this.ctx;
    for (const [id, icon, label, title] of TOOLS) {
      const b = el('button', '', `${svg(icon)}<span>${label}</span>`);
      b.dataset.tool = id;
      b.tabIndex = -1;
      b.setAttribute('aria-label', title);
      this.tool[id] = b;
      this.tools.append(b);
    }
    this.tools.addEventListener('click', (e) => {
      const touch = this.ctx.touch();
      const tool = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool as Tool | undefined;
      if (tool) this.openDrawer(false);
      switch (tool) {
        case 'army':
          return actions.selectAllCombat();
        case 'box':
          touch.boxing = !touch.boxing;
          if (touch.boxing) this.toast('Now drag a box around your units.', 'info');
          return;
        case 'add':
          touch.adding = !touch.adding;
          this.toast(touch.adding ? 'Add is on: taps join the selection, orders line up.' : 'Add is off.', 'info');
          return;
        case 'group': {
          const free = selection.groups.findIndex((g, n) => n > 0 && !g.length);
          if (free > 0) actions.assignGroup(free);
          else this.toast('All nine groups are taken. Hold a finger on a number to use it again.', 'info');
          return;
        }
        case 'rally':
          return actions.arm('rally');
      }
    });
    // Not part of the row on a phone, where it sits beside the panel it empties.
    this.tool.drop.addEventListener('click', () => actions.select([]));
    this.aim.innerHTML = '<div><h2></h2><p></p></div><button data-aim="cancel" tabindex="-1">Cancel</button><button data-aim="place" tabindex="-1">Place</button>';
    this.aim.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest<HTMLElement>('[data-aim]')?.dataset.aim;
      if (what === 'cancel') actions.cancelMode();
      else if (what === 'place') this.ctx.touch().confirm();
    });
  }

  private updateTools(): void {
    const { root, tool, ctx } = this;
    const { mode, selection, session } = ctx.actions;
    const aiming = device.touch && mode.kind !== 'normal';
    setClass(root, 'aiming', aiming);
    if (!device.touch) return;
    const touch = ctx.touch();
    setClass(tool.box, 'on', touch.boxing);
    setClass(tool.add, 'on', touch.adding);
    const crew = selection.commandable(session.state).length;
    const b = selection.building(session.state);
    const grouped = selection.groups.some((g) => g.length > 0 && g.length === selection.size && g.every((id) => selection.has(id)));
    const show = (t: Tool, on: boolean) => {
      if (tool[t].hidden === on) tool[t].hidden = !on;
    };
    const own = crew > 0 || b?.faction === 'player';
    const trains = !!b && own && b.complete && BUILDING_DEFS[b.type].trains.length > 0;
    const phone = this.compact;
    if (this.more && (!own || aiming || ctx.actions.page !== 'main')) return this.openDrawer(false);
    // A phone offers what fits the moment: ways to pick units while none are picked, the rest behind "More".
    show('army', !phone || !own);
    show('box', !phone || !own || touch.boxing);
    show('add', !phone || touch.adding || (this.more && crew > 0));
    show('group', crew > 0 && !grouped && (!phone || this.more));
    show('rally', trains && (!phone || this.more));
    show('drop', selection.size > 0);
    setClass(root, 'placing', aiming && mode.kind === 'place');
    setClass(root, 'shopping', !aiming && ctx.actions.page === 'build');
    if (!aiming) return;
    const { ok, reason, count } = this.place;
    const [title, text] =
      mode.kind === 'target'
        ? AIM_TEXT[mode.order]
        : [BUILDING_DEFS[mode.building].name, !ok ? (reason ?? 'It cannot go there.') : count > 1 ? `${count} sections` : mode.building === 'barricade' ? 'Drag it sideways to make a wall.' : 'Drag it to where it should stand.'];
    setText(this.aim.querySelector('h2')!, title);
    setText(this.aim.querySelector('p')!, text);
    setClass(this.aim, 'bad', mode.kind === 'place' && !ok);
    setClass(this.aim, 'placing', mode.kind === 'place');
  }

  /** The part of the screen between the panels at the top and at the bottom. */
  clear(): ScreenBox {
    const top = this.em * (this.tall ? 6 : 4);
    // On a phone the panels come and go with every tap. The view must not hop along, so there it counts on one height.
    const dock = this.compact ? this.em * (this.tall ? 9 : 5.2) : this.dock;
    return { x0: 0, y0: top, x1: this.width || 1, y1: Math.max(top + 40, this.height - dock) };
  }

  private bindMinimap(): void {
    const c = this.minimapCanvas;
    const { ctx } = this;
    let dragging = false;
    let rest = 0;
    const from: Point = { x: 0, y: 0 };
    const at = (e: PointerEvent): Point => {
      const r = c.getBoundingClientRect();
      const k = c.width / Math.max(1, r.width);
      return this.minimap.transform.toMap((e.clientX - r.left) * k, (e.clientY - r.top) * k);
    };
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const p = at(e);
      const { mode } = ctx.actions;
      if (e.button === 2) {
        ctx.actions.context(this.enemyNear(p), p.x, p.y, e.shiftKey);
        ctx.uiEvent('minimapClicked');
        return;
      }
      if (e.button !== 0) return;
      if (mode.kind === 'target') {
        ctx.actions.target(mode.order, this.enemyNear(p), p.x, p.y, e.shiftKey || (device.touch && ctx.touch().adding));
        return;
      }
      // A finger that rests on the map sends the selected units there.
      if (e.pointerType !== 'mouse')
        rest = window.setTimeout(() => {
          dragging = false;
          ctx.actions.context(this.enemyNear(p), p.x, p.y, ctx.touch().adding);
        }, HOLD_MS + 80);
      from.x = e.clientX;
      from.y = e.clientY;
      dragging = true;
      c.setPointerCapture(e.pointerId);
      ctx.rig.lookAt(p.x, p.y);
      ctx.uiEvent('minimapClicked');
    });
    c.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) clearTimeout(rest);
      const p = at(e);
      ctx.rig.lookAt(p.x, p.y);
    });
    const stop = () => {
      dragging = false;
      clearTimeout(rest);
    };
    c.addEventListener('pointerup', stop);
    c.addEventListener('pointercancel', stop);
  }

  /** Minimap clicks are coarse, so snap to a visible enemy close by. */
  private enemyNear(p: Point): Target {
    const { state } = this.ctx.session;
    let best: Target = null;
    let d = 1.8;
    for (const u of state.units.values()) {
      if (!isEnemy(u) || !this.ctx.entities.unitVisible(u)) continue;
      const q = Math.hypot(u.x - p.x, u.y - p.y);
      if (q < d) {
        d = q;
        best = u;
      }
    }
    if (best) return best;
    for (const b of state.buildings.values()) if (isEnemy(b) && this.ctx.entities.memories.has(b.id) && Math.hypot(b.x - p.x, b.y - p.y) < b.size / 2 + 1) return b;
    return null;
  }

  private cardClick(e: MouseEvent): void {
    const cmd = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
    const b = this.buttons.find((x) => x.cmd === cmd);
    if (!b) return;
    if (b.enabled) this.ctx.actions.run(b.action);
    else this.ctx.actions.refuse(b.reason, b.cost);
    // Dismantling asks for a second press.
    if (this.more && b.enabled && b.action.do !== 'demolish') this.openDrawer(false);
    this.cardClock = 1;
  }

  private hover(cmd: string | null): void {
    if (cmd === this.hovered) return;
    this.hovered = cmd;
    this.showTooltip();
  }

  private showTooltip(): void {
    const b = this.hovered ? this.buttons.find((x) => x.cmd === this.hovered) : undefined;
    this.tooltip.hidden = !b;
    if (!b) return;
    const { plastic, power } = this.ctx.session.state.economy;
    const cost: string[] = [];
    if (b.cost?.plastic) cost.push(`<span class="plastic${plastic < b.cost.plastic ? ' short' : ''}">${svg('plastic')}${b.cost.plastic}</span>`);
    if (b.cost?.power) cost.push(`<span class="power${power < b.cost.power ? ' short' : ''}">${svg('power')}${b.cost.power}</span>`);
    if (b.time) cost.push(`<span>${svg('time')}${b.time} s</span>`);
    const html = `<header><b>${escapeHtml(b.label)}</b>${b.key ? `<kbd>${b.key}</kbd>` : ''}</header>${b.role ? `<p class="h-role">${escapeHtml(b.role)}</p>` : ''}${cost.length ? `<p class="h-cost">${cost.join('')}</p>` : ''}<p>${escapeHtml(b.description)}</p>${b.reason ? `<p class="h-reason">${escapeHtml(b.reason)}</p>` : ''}`;
    if (this.tooltip.dataset.v !== html) {
      this.tooltip.dataset.v = html;
      this.tooltip.innerHTML = html;
    }
  }

  // -- Called by the view ----------------------------------------------------

  toast(message: string, tone: 'error' | 'info' = 'error'): void {
    setText(this.toastNode, message);
    this.toastNode.className = `h-toast on ${tone}`;
    // Restart the nudge even when the same sentence comes twice.
    this.toastNode.style.animation = 'none';
    void this.toastNode.offsetWidth;
    this.toastNode.style.animation = '';
    this.toastTime = tone === 'error' ? 3.2 : 2.2;
  }

  /** Flash the totals that are too low for this price. */
  short(cost: Cost): void {
    const { plastic, power, unitCount, unitCap } = this.ctx.session.state.economy;
    const flash = (k: 'plastic' | 'power' | 'units') => {
      const n = this.res[k].node;
      n.classList.remove('short');
      void n.offsetWidth;
      n.classList.add('short');
    };
    if (plastic < cost.plastic) flash('plastic');
    if (power < cost.power) flash('power');
    if (unitCount >= unitCap) flash('units');
  }

  placement(mouse: Point | null, ok: boolean, reason: string | null, count: number): void {
    this.place = { ok, reason, count };
    // Fingers have a panel for this, clear of the hand.
    if (device.touch) mouse = null;
    const show = !!mouse && (!ok || count > 1);
    if (this.ghostTag.hidden === show) this.ghostTag.hidden = !show;
    if (!show || !mouse) return;
    setText(this.ghostTag, !ok ? (reason ?? 'It cannot go there.') : `${count} sections`);
    setClass(this.ghostTag, 'bad', !ok);
    setStyle(this.ghostTag, 'transform', `translate(${Math.round(Math.min(mouse.x + 22, this.width - 260))}px, ${Math.round(mouse.y + 18)}px)`);
  }

  private float(x: number, y: number, text: string, cls: string): void {
    const f = this.floats[this.nextFloat++ % FLOATS];
    f.x = x;
    f.y = y;
    f.h = this.ctx.ground(x, y) + 1.6;
    f.t = 0;
    setText(f.node, text);
    f.node.className = `h-float ${cls}`;
  }

  private alert(text: string, tone: Alert['tone'], x: number, y: number, life: number): void {
    const same = this.alerts.find((a) => a.text === text);
    if (same) {
      same.t = 0;
      same.x = x;
      same.y = y;
      return;
    }
    const node = el('button', `h-alert ${tone}`, `<b></b><small>${say('Space: go there')}</small>`);
    node.tabIndex = -1;
    setText(node.querySelector('b')!, text);
    const a: Alert = { text, tone, x, y, t: 0, life, node };
    node.addEventListener('click', () => this.ctx.rig.lookAt(a.x, a.y));
    this.alertBox.append(node);
    this.alerts.push(a);
    if (this.alerts.length > (this.compact ? 1 : 2)) this.alerts.shift()!.node.remove();
  }

  private event(e: GameEvent): void {
    const { minimap } = this;
    switch (e.type) {
      case 'resourceDelivered':
        if (e.resource === 'food' || e.faction !== 'player') break;
        this.float(e.x, e.y, `+${Math.round(e.amount)}`, e.resource);
        this.bump(e.resource);
        break;
      case 'zoneSupply':
        if (e.faction !== 'player') break;
        this.float(e.x, e.y, `+${e.plastic}`, 'plastic');
        this.bump('plastic');
        break;
      case 'orderFailed':
        this.toast(e.message);
        break;
      case 'underAttack': {
        const what = { building: 'Your base is under attack', worker: 'Haulers are under attack', unit: 'Your troops are under attack', ally: 'The convoy is under attack' }[e.what];
        this.alert(what, 'warning', e.x, e.y, 6);
        minimap.ping(e.x, e.y, '#ff5b42', 5);
        this.pulse(e.what === 'building');
        break;
      }
      case 'waveWarning':
        minimap.ping(e.x, e.y, '#ff5b42', 6);
        this.pulse(e.major);
        break;
      case 'unitTrained':
        if (e.faction === 'player') this.float(e.x, e.y, `${UNIT_DEFS[e.unit].name} ready`, 'note');
        break;
      case 'buildingCompleted':
        if (e.faction === 'player' && e.building !== 'barricade') this.float(e.x, e.y, `${BUILDING_DEFS[e.building].name} finished`, 'note');
        break;
      case 'objectiveCompleted':
        this.rows.get(e.id)?.row.classList.add('fresh');
        break;
      case 'upgradeCompleted':
        if (e.faction === 'player') this.alert(`${UPGRADE_DEFS[e.upgrade].name} fitted`, 'info', e.x, e.y, 5);
        break;
      case 'soilDisturbed':
        this.alert('The ground is moving: a tunnel is coming up', 'warning', e.x, e.y, 7);
        minimap.ping(e.x, e.y, '#ff9a42', 7);
        break;
      case 'tunnelOpened':
        this.alert('A Tunnel Exit is open. Close it!', 'warning', e.x, e.y, 7);
        minimap.ping(e.x, e.y, '#ff5b42', 6);
        break;
      case 'tunnelClosed':
        if (e.byPlayer) this.alert('Tunnel Exit closed', 'info', e.x, e.y, 4);
        break;
      case 'unitRetreating':
        if (e.faction === 'player') this.alert(`${UNIT_DEFS[e.unit].name} badly damaged and flying home`, 'warning', e.x, e.y, 6);
        break;
      case 'auraEnded':
        this.alert('The Queen has lost her grip on the nest', 'info', e.x, e.y, 6);
        break;
      case 'antWoke':
        this.alert(`${UNIT_DEFS[e.unit].name} awake!`, 'warning', e.x, e.y, 5);
        minimap.ping(e.x, e.y, '#ff5b42', 5);
        this.pulse(false);
        break;
      case 'capShut':
        this.alert('The Spore Cap has closed. It needs light.', 'info', e.x, e.y, 5);
        break;
      case 'hazardWarning':
        minimap.ping(e.x, e.y, '#ffb82e', 6);
        break;
      case 'hazardStarted': {
        const own = this.ctx.session.state.hazards.find((x) => x.id === e.hazard)?.escorted;
        this.alert(own ? `${e.label} is rolling` : `${e.label} coming through!`, own ? 'info' : 'warning', e.x, e.y, 6);
        if (!own) this.pulse(false);
        break;
      }
      case 'hazardHalted':
        this.alert(e.reason === 'jammed' ? 'Ants are clinging to the mower. Get them off!' : 'The mower waits: soldiers must walk beside it', 'warning', e.x, e.y, 7);
        minimap.ping(e.x, e.y, '#ff9a42', 5);
        break;
      case 'mineFound':
        if (e.by === 'player') this.alert('Mine found', 'warning', e.x, e.y, 4);
        break;
      case 'mineBlown':
        // What two other armies do to each other is their business.
        if (e.faction !== 'player' && isRival(e.by)) break;
        if (e.faction !== 'player') this.alert('Mines! Send a Sweeper ahead.', 'warning', e.x, e.y, 6);
        else this.alert('One of our mines went off', 'info', e.x, e.y, 5);
        minimap.ping(e.x, e.y, '#ff9a42', 5);
        break;
      case 'supportCalled':
        if (e.faction !== 'player') break;
        minimap.ping(e.x, e.y, '#8fd0f8', Math.max(3, e.eta));
        break;
      case 'supportArrived':
        if (e.support === 'airmail' && e.faction === 'player') {
          this.float(e.x, e.y, `+${SUPPORT_DEFS.airmail.plastic}`, 'plastic');
          this.bump('plastic');
        }
        break;
      case 'waveLaunched':
        this.alert(`${e.label} on the move`, 'warning', e.x, e.y, 6);
        minimap.ping(e.x, e.y, '#ff5b42', 5);
        break;
      case 'antScoutReport':
        this.alert('A Prowler got home. Expect a raid.', 'warning', e.x, e.y, 6);
        minimap.ping(e.x, e.y, '#ff9a42', 5);
        break;
      case 'zoneCaptured': {
        const z = this.ctx.session.state.zones.get(e.zone);
        // Ground the player never held cannot be lost.
        const held = this.held.has(e.zone);
        if (e.owner === 'player') this.held.add(e.zone);
        else this.held.delete(e.zone);
        if (z && (held || e.owner === 'player')) this.alert(e.owner === 'player' ? `${z.label} captured` : `${z.label} lost`, e.owner === 'player' ? 'info' : 'warning', z.x, z.y, 5);
        break;
      }
      case 'convoyHalted': {
        const u = this.ctx.session.state.units.get(e.id);
        if (u) this.alert({ noEscort: 'Convoy waiting for an escort', enemies: 'Convoy stopped: enemies ahead', mines: 'Convoy stopped: mine on the road' }[e.reason], 'warning', u.x, u.y, 6);
        break;
      }
      case 'unitRescued':
        minimap.ping(e.x, e.y, '#a6e05a', 3);
        break;
      case 'buildingDestroyed':
        if (e.faction === 'player') minimap.ping(e.x, e.y, '#ff5b42', 5);
        break;
      case 'armyOut':
        this.alert(`${ARMIES[e.army].name} army knocked out${e.by && e.by !== 'player' ? ` by ${ARMIES[e.by].name}` : ''}`, 'info', e.x, e.y, 9);
        minimap.ping(e.x, e.y, '#ffffff', 8);
        break;
      case 'message':
        this.message(e.speaker, e.text, e.tone);
        break;
      case 'ping':
        minimap.ping(e.x, e.y, e.tone === 'warning' ? '#ff5b42' : '#ffb82e', 6);
        break;
      case 'outcome':
        this.outcome.innerHTML = `<strong>${e.outcome === 'victory' ? 'Victory' : 'Defeat'}</strong><span></span>`;
        setText(this.outcome.querySelector('span')!, e.reason);
        this.outcome.className = `h-outcome ${e.outcome}`;
        this.outcome.hidden = false;
        break;
    }
  }

  private message(speaker: string, text: string, tone: string): void {
    const name = (SPEAKERS as Record<string, string>)[speaker] ?? speaker;
    const stranger = name === SPEAKERS.unknown;
    const face = stranger ? '<span class="h-nobody" aria-hidden="true">?</span>' : `<img src="${this.studio.get(SPEAKER_ICON[name] ?? 'u:trooper', RIVALS.find((r) => ARMIES[r].leader === name))}" alt="">`;
    const node = el('div', `h-msg ${tone}${stranger ? ' stranger' : ''}`, `${face}<div><b></b><p></p></div>`);
    setText(node.querySelector('b')!, name);
    setText(node.querySelector('p')!, say(text));
    this.radio.append(node);
    const entry = { node, t: 0, life: 5 + text.length * 0.055 };
    // A tap puts the message away.
    node.addEventListener('click', () => (entry.t = Math.max(entry.t, entry.life - 0.4)));
    this.messages.push(entry);
    if (this.messages.length > (this.compact ? 1 : 3)) this.messages.shift()!.node.remove();
  }

  /** Red flare around the screen edge; stronger for the base itself. */
  private pulse(strong: boolean): void {
    this.danger.className = 'h-danger';
    void this.danger.offsetWidth;
    this.danger.className = `h-danger go${strong ? ' strong' : ''}`;
  }

  private point(n: number, x: number, y: number, px: number, py: number, dx: number, dy: number): void {
    const node = this.pointers[n];
    this.pointed[n].x = x;
    this.pointed[n].y = y;
    if (node.hidden) node.hidden = false;
    setStyle(node, 'transform', `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px) translate(-50%, -50%) rotate(${Math.round((Math.atan2(dy, dx) * 180) / Math.PI)}deg)`);
  }

  /** Points at warnings and incoming waves that are outside the view. */
  private edgePointers(): void {
    let n = 0;
    const put = (x: number, y: number) => {
      if (n >= POINTERS) return;
      const { width: w, height: h } = this;
      const p = this.ctx.project(x, this.ctx.ground(x, y), y, this.tmp);
      const top = this.em * 5.5;
      const bottom = h - (device.touch ? this.dock + this.em * 2.5 : this.em * 17);
      if (p.x > 0 && p.x < w && p.y > 0 && p.y < bottom) return;
      const cx = w / 2;
      const cy = (top + bottom) / 2;
      // Ground directions are safer than projected points far behind the view.
      const dx = x - this.ctx.rig.x;
      const dy = (y - this.ctx.rig.y) * 0.8;
      const k = Math.min((w / 2 - 34) / Math.max(0.001, Math.abs(dx)), ((bottom - top) / 2) / Math.max(0.001, Math.abs(dy)));
      let px = cx + dx * k;
      const py = cy + dy * k;
      // Never underneath the orders panel.
      if (this.compact) return this.point(n++, x, y, px, px < this.em * 24.5 ? Math.max(py, this.leftBottom + this.em * 2.5) : py, dx, dy);
      if (py < this.leftBottom + this.em * 2) px = Math.max(px, this.em * 24.5);
      // Nor underneath the radio messages.
      if (this.messages.length && py < this.radioBottom + this.em * 2) px = Math.min(px, w - this.em * 24.5);
      this.point(n++, x, y, px, py, dx, dy);
    };
    for (const a of this.alerts) if (a.tone === 'warning') put(a.x, a.y);
    for (const v of this.waveNodes.values()) put(v.wave.x, v.wave.y);
    for (let i = n; i < POINTERS; i++) if (!this.pointers[i].hidden) this.pointers[i].hidden = true;
  }

  private bump(k: 'plastic' | 'power'): void {
    const n = this.res[k].node;
    n.classList.remove('gain');
    void n.offsetWidth;
    n.classList.add('gain');
  }

  // -- Frame -----------------------------------------------------------------

  update(dt: number, paused: boolean, events: readonly GameEvent[], band: ScreenBox | null, mouse: Point): void {
    void mouse;
    const { ctx } = this;
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (w !== this.width || h !== this.height) this.layout(w, h);
    setClass(this.root, 'paused', paused);
    for (const e of events) this.event(e);

    this.resources(dt);
    setText(this.time, clock(ctx.session.state.time));
    this.objectives(dt);
    this.showTip();
    this.waveBanners();
    this.transients(dt);
    this.panel.update();
    this.updateTools();
    this.cardClock += dt;
    if (this.cardClock > 0.12 || this.cardSelection !== ctx.selection.version || this.cardPage !== ctx.actions.page) {
      this.cardClock = 0;
      this.updateCard();
      this.cardSelection = ctx.selection.version;
      this.cardPage = ctx.actions.page;
      this.updateGroups();
      this.leftBottom = this.left.offsetTop + this.left.offsetHeight;
      this.radioBottom = this.radio.offsetTop + this.radio.offsetHeight;
      if (device.touch) this.measureDock();
    }
    this.minimap.update(dt, {
      state: ctx.session.state,
      corners: ctx.corners,
      selected: (id) => ctx.selection.has(id),
      unitVisible: (u) => ctx.entities.unitVisible(u),
      remembered: ctx.entities.memories.values(),
      markers: this.markers,
    });
    this.zoneLabels();
    this.edgePointers();

    this.bandNode.style.display = band ? 'block' : 'none';
    if (band) {
      this.bandNode.style.transform = `translate(${band.x0}px, ${band.y0}px)`;
      this.bandNode.style.width = `${band.x1 - band.x0}px`;
      this.bandNode.style.height = `${band.y1 - band.y0}px`;
    }
  }

  private measureDock(): void {
    this.dock = this.height - this.bottom.offsetTop;
    setStyle(this.root, '--dock', `${this.dock}px`);
  }

  private tall = false;

  private layout(w: number, h: number): void {
    this.width = w;
    this.height = h;
    const { root } = this;
    setClass(root, 'touch', device.touch);
    // The style sheet notes the notch and the home bar as padding; nothing else uses it.
    const pad = getComputedStyle(root);
    const inset = (side: string) => parseFloat(pad.getPropertyValue(`padding-${side}`)) || 0;
    const t = device.touch ? touchLayout(w - inset('left') - inset('right'), h - inset('top') - inset('bottom')) : { em: 14 * hudScale(w, h), compact: false, tall: false };
    this.em = t.em;
    this.compact = t.compact;
    setClass(root, 'compact', t.compact);
    setClass(root, 'tall', t.tall);
    this.tall = t.tall;
    this.arrange();
    this.root.style.fontSize = `${this.em.toFixed(2)}px`;
    const px = Math.round(this.minimapCanvas.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (px > 40) this.minimap.setSize(px);
    if (device.touch) this.measureDock();
  }

  /** On a phone everything that is read shares one column, and what belongs together moves together. */
  private arrange(): void {
    const { root, left, tool, tools } = this;
    if (this.compact) {
      left.append(this.orders, this.centre, this.tip, this.radio);
      this.timePart.prepend(this.idle);
      this.orders.append(this.clock);
      this.middle.append(tool.drop);
      this.bottom.prepend(this.groups);
    } else {
      left.append(this.orders, this.tip);
      root.insertBefore(this.centre, this.veil);
      root.insertBefore(this.radio, this.veil);
      this.resPart.append(this.idle);
      this.timePart.prepend(this.clock);
      tools.insertBefore(tool.drop, tool.group);
      if (device.touch) tools.append(this.groups);
      else this.middle.prepend(this.groups);
      if (this.more) this.openDrawer(false);
      this.orders.classList.remove('open', 'folded');
    }
    this.cardSig = '';
    this.cardClock = 1;
  }

  private resources(dt: number): void {
    const e = this.ctx.session.state.economy;
    for (const k of ['plastic', 'power'] as const) {
      const r = this.res[k];
      const goal = Math.floor(e[k]);
      if (r.shown < 0) r.shown = goal;
      // Totals count up over about a third of a second.
      const step = Math.max(1, Math.abs(goal - r.shown) * dt * 9);
      r.shown = Math.abs(goal - r.shown) <= step ? goal : r.shown + Math.sign(goal - r.shown) * step;
      setText(r.value, amount(Math.round(r.shown)));
      setAttr(r.node, 'data-value', `${goal}`);
    }
    setText(this.rate, e.powerRate > 0 ? `+${Math.round(e.powerRate)}/min` : '');
    // Missions without electricity need no line about it on a small screen.
    setClass(this.res.power.node, 'none', e.power < 1 && e.powerRate <= 0);
    setText(this.res.units.value, `${e.unitCount}/${e.unitCap}`);
    setAttr(this.res.units.node, 'data-value', `${e.unitCount}`);
    setClass(this.res.units.node, 'full', e.unitCount >= e.unitCap);
    const idle = idleWorkers(this.ctx.session.state).length;
    setText(this.idle.querySelector('b')!, `${idle}`);
    setClass(this.idle, 'some', idle > 0);
  }

  private objectives(dt: number): void {
    const { objectives } = this.ctx.session.runtime;
    const list = this.orders.querySelector('.h-list')!;
    this.markers.length = 0;
    let hinted = false;
    let shown = 0;
    let current: HTMLElement | null = null;
    for (const o of objectives) {
      let r = this.rows.get(o.id);
      if (o.status === 'hidden') {
        if (r) r.row.hidden = true;
        continue;
      }
      shown++;
      if (!r) {
        const row = el('button', 'h-goal', `<span class="h-box">${svg('tick')}</span>${svg('flag', 'h-flag')}<span class="h-text"></span><span class="h-count"></span><span class="h-track"><i></i></span><span class="h-hint"></span>`);
        row.dataset.objective = o.id;
        row.tabIndex = -1;
        row.querySelector('.h-text')!.innerHTML = `${escapeHtml(o.text)}${o.optional ? ' <em>optional</em>' : ''}`;
        r = { row, count: row.querySelector('.h-count')!, bar: row.querySelector('.h-track i')!, hint: row.querySelector('.h-hint')! };
        this.rows.set(o.id, r);
        list.append(row);
      }
      r.row.hidden = false;
      setAttr(r.row, 'data-status', o.status);
      setClass(r.row, 'has-marker', o.status === 'active' && o.markers.length > 0);
      const live = o.status === 'active' && !!o.progress;
      setText(r.count, live ? progressLabel(o.progress!) : o.status === 'failed' ? 'Failed' : '');
      setClass(r.row, 'has-bar', live && o.progress!.target > 1);
      if (live) setStyle(r.bar, 'width', `${(Math.min(1, o.progress!.current / Math.max(1e-6, o.progress!.target)) * 100).toFixed(1)}%`);
      const hint = o.status === 'active' && !!o.hint && !hinted;
      if (hint) hinted = true;
      setText(r.hint, hint ? say(o.hint!) : '');
      if (!current && o.status === 'active') current = r.row;
      if (o.status === 'active') for (const m of o.markers) this.markers.push(m);
    }
    setClass(this.orders, 'empty', shown === 0);
    // Small screens show one order until asked for the rest.
    for (const r of this.rows.values()) setClass(r.row, 'current', r.row === current);
    setClass(this.orders, 'several', shown > 1);
    if (!this.compact) return;
    // The line folds into its icon and count until something about it changes.
    const sig = objectives.map((o) => o.id + o.status).join();
    if (sig !== this.goalSig) {
      this.goalSig = sig;
      this.goalTime = GOAL_TIME;
    }
    this.goalTime -= dt;
    setClass(this.orders, 'folded', this.goalTime <= 0 && !this.orders.classList.contains('open'));
  }

  private showTip(): void {
    const { runtime } = this.ctx.session;
    const t = this.ctx.settings().showTips ? runtime.tip : null;
    if ((t?.id ?? null) === this.tipId) return;
    this.tipId = t?.id ?? null;
    this.tip.hidden = !t;
    if (!t) return;
    const keys = device.touch ? '' : t.keys.map((k) => mouseGlyph(k) ?? `<kbd>${escapeHtml(k)}</kbd>`).join('');
    this.tip.innerHTML = `${keys ? `<div class="h-keys">${keys}</div>` : ''}<p>${escapeHtml(say(t.text))}</p><button class="h-close" tabindex="-1" aria-label="Dismiss tip">${svg('cross')}</button>`;
    this.tip.dataset.tip = t.id;
    this.tip.querySelector('.h-close')!.addEventListener('click', () => runtime.dismissTip());
  }

  private waveBanners(): void {
    const { state } = this.ctx.session;
    // A mower on its way gets the same countdown as a raid.
    const mowers = state.hazards.filter((z) => z.phase === 'warning').map((z): UpcomingWave => ({ id: `hazard:${z.id}`, label: z.label, eta: z.eta, x: z.x, y: z.y, major: true }));
    const soon = [...state.waves, ...mowers].sort((a, b) => a.eta - b.eta).slice(0, 2);
    for (const [id, n] of this.waveNodes)
      if (!soon.some((w) => w.id === id)) {
        n.node.remove();
        this.waveNodes.delete(id);
      }
    for (const w of soon) {
      let n = this.waveNodes.get(w.id);
      if (!n) {
        const node = el('button', `h-wave${w.major ? ' major' : ''}`, `<span class="h-dir">${svg('arrow')}</span><b></b><span class="h-eta"></span>`);
        node.dataset.hud = 'wave';
        node.tabIndex = -1;
        setText(node.querySelector('b')!, w.label);
        n = { node, eta: node.querySelector('.h-eta')!, arrow: node.querySelector('.h-dir')!, wave: w };
        const entry = n;
        node.addEventListener('click', () => this.ctx.rig.lookAt(entry.wave.x, entry.wave.y));
        this.waveNodes.set(w.id, n);
        this.waves.append(node);
      }
      n.wave = w;
      setText(n.eta, clock(Math.ceil(w.eta)));
      const a = Math.atan2(w.y - this.ctx.rig.y, w.x - this.ctx.rig.x);
      setStyle(n.arrow, 'transform', `rotate(${Math.round((a * 180) / Math.PI)}deg)`);
      setClass(n.node, 'near', w.eta < 10);
    }
  }

  private transients(dt: number): void {
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) this.toastNode.classList.remove('on');
    }
    let k = 0;
    for (const a of this.alerts) {
      a.t += dt;
      if (a.t >= a.life) a.node.remove();
      else this.alerts[k++] = a;
    }
    this.alerts.length = k;
    k = 0;
    for (const m of this.messages) {
      m.t += dt;
      if (m.t >= m.life) m.node.remove();
      else {
        setClass(m.node, 'out', m.t > m.life - 0.4);
        this.messages[k++] = m;
      }
    }
    this.messages.length = k;
    for (const f of this.floats) {
      if (f.t > 1.3) {
        setStyle(f.node, 'opacity', '0');
        continue;
      }
      f.t += dt;
      const p = this.ctx.project(f.x, f.h + f.t * 0.9, f.y, this.tmp);
      setStyle(f.node, 'transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`);
      setStyle(f.node, 'opacity', `${Math.min(1, (1.3 - f.t) * 2.4).toFixed(2)}`);
    }
  }

  private updateCard(): void {
    const { ctx } = this;
    const { selection, actions, session } = ctx;
    this.buttons = commandCard(session, selection, actions.page);
    if (actions.page === 'build' && !this.buttons.some((b) => b.cmd === 'cancel')) actions.page = 'main';
    // While aiming or placing, one more button always gets you out.
    if (actions.mode.kind !== 'normal' && !this.buttons.some((b) => b.cmd === 'cancel'))
      this.buttons.push({ cmd: 'cancel', action: { do: 'back' }, label: 'Cancel', icon: 'back', key: 'Esc', enabled: true, reason: null, cost: null, time: null, role: null, description: 'Never mind.' });
    const m = actions.mode;
    const active = m.kind === 'target' ? m.order : m.kind === 'place' ? `build:${m.building}` : actions.demolishArmed && selection.has(actions.demolishArmed) ? 'demolish' : '';
    const { plastic, power } = session.state.economy;
    const near = this.compact && actions.page === 'main' ? atHand(this.buttons) : this.buttons;
    const sig = `${active}|${near.length}|${this.buttons.map((b) => `${b.cmd}${b.enabled}${b.cost ? plastic >= b.cost.plastic : ''}${b.cost ? power >= b.cost.power : ''}${b.badge ?? ''}`).join()}`;
    if (sig !== this.cardSig) {
      this.cardSig = sig;
      const draw = (list: readonly CardButton[]) => list
        .map((b) => {
          const art = b.icon.includes(':') ? `<img src="${this.studio.get(b.icon as IconKey)}" alt="">` : svg(b.icon, 'h-glyph');
          const price = b.cost
            ? `<span class="h-price">${b.cost.plastic ? `<i class="plastic${plastic < b.cost.plastic ? ' short' : ''}">${b.cost.plastic}</i>` : ''}${b.cost.power ? `<i class="power${power < b.cost.power ? ' short' : ''}">${b.cost.power}</i>` : ''}</span>`
            : `<span class="h-name">${escapeHtml(b.label)}</span>`;
          return `<button data-cmd="${b.cmd}" tabindex="-1" aria-label="${escapeHtml(b.label)}" aria-disabled="${!b.enabled}" class="${b.enabled ? '' : 'off'}${b.cmd === active ? ' active' : ''}">${b.key ? `<kbd>${b.key}</kbd>` : ''}${b.badge ? `<em>${b.badge}</em>` : ''}${art}${price}</button>`;
        })
        .join('');
      this.cardGrid.innerHTML = draw(near);
      this.rest.innerHTML = draw(this.buttons.filter((b) => !near.includes(b)));
      this.moreButton.hidden = near.length === this.buttons.length;
      const b = selection.building(session.state);
      setText(this.cardTitle, !this.buttons.length ? 'Commands' : actions.page === 'build' ? 'Build' : b ? 'Production' : 'Commands');
      // Everything stays within two rows.
      setClass(this.card, 'wide', this.buttons.length > 10);
      setClass(this.card, 'blank', !this.buttons.length);
    }
    this.showTooltip();
  }

  private updateGroups(): void {
    const { selection } = this.ctx;
    const g = selection.groups;
    let sig = '';
    for (let n = 1; n <= 9; n++) if (g[n].length) sig += `${n}:${g[n].length}${g[n].length === selection.size && g[n].every((id) => selection.has(id)) ? '*' : ''},`;
    if (sig === this.groupSig) return;
    this.groupSig = sig;
    this.groups.innerHTML = sig
      .split(',')
      .filter(Boolean)
      .map((s) => {
        const [n, c] = s.split(':');
        return `<button data-group="${n}" tabindex="-1" class="${c.endsWith('*') ? 'on' : ''}" title="Group ${n}: press ${n} to select, twice to centre. Shift+${n} sets it."><kbd>${n}</kbd><b>${c.replace('*', '')}</b></button>`;
      })
      .join('');
  }

  private zoneLabels(): void {
    const { state } = this.ctx.session;
    for (const z of state.zones.values()) {
      let n = this.zones.get(z.id);
      if (!z.visible || !z.label) {
        if (n) n.hidden = true;
        continue;
      }
      if (!n) {
        n = el('span', 'h-zone', '<b></b><small></small>');
        setText(n.querySelector('b')!, z.label);
        this.zones.set(z.id, n);
        this.worldLayer.append(n);
      }
      const y = z.y - z.radius;
      const p = this.ctx.project(z.x, this.ctx.ground(z.x, y) + 0.4, y, this.tmp);
      const on = p.x > -80 && p.y > 30 && p.x < this.width + 80 && p.y < this.height - 60;
      if (n.hidden === on) n.hidden = !on;
      if (!on) continue;
      setStyle(n, 'transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`);
      setAttr(n, 'data-owner', z.capturable ? z.owner : 'goal');
      setText(n.querySelector('small')!, z.capturable ? this.standing(z) : '');
    }
  }

  /** Who holds a place, or is about to. */
  private standing(z: ZoneState): string {
    if (z.contested) return 'Contested';
    const pct = Math.round(Math.abs(z.control) * 100);
    if (pct > 0 && pct < 100) {
      const { rivals } = this.ctx.session.state;
      const theirs = isRival(z.owner) ? ARMIES[z.owner].name : rivals.length > 1 ? 'Enemy' : rivals.length ? ARMIES[rivals[0].id].name : 'Ants';
      return `${z.control > 0 ? 'Capturing' : theirs} ${pct}%`;
    }
    return z.owner === 'player' ? 'Held' : z.owner === 'ants' ? 'Held by ants' : isRival(z.owner) ? `Held by ${ARMIES[z.owner].name}` : 'Neutral';
  }

  dispose(): void {
    this.off();
    this.studio.dispose();
    this.root.remove();
  }
}
