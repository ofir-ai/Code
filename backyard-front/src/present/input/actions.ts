import { BUILDING_DEFS, SUPPORT_DEFS, UNIT_DEFS, type Cost } from '../../shared/catalog';
import type { Command, CommandResult, FailCode } from '../../shared/commands';
import type { GameSession, UiEvent } from '../../shared/mission';
import { say } from '../../shared/touch-text';
import type { EntityId, MineState, PlayerBuildingType, UnitState } from '../../shared/types';
import type { CardAction, CardPage } from './card';
import { contextOrders, isDirt, lineTiles, snapFootprint, type MarkerKind, type Target } from './orders';
import { allCombatUnits, isEnemy, isMine, nextIdleWorker, type Selection } from './selection';

/** Orders that wait for a click. Named like the button that arms them. 'rally' is for fingers only: a mouse has its right button. */
export type TargetOrder = 'move' | 'attackMove' | 'patrol' | 'clear' | 'placePad' | 'placeMine' | 'sweep' | 'support:flare' | 'rally';

export type Mode =
  | { kind: 'normal' }
  /** Waiting for a click to say where. */
  | { kind: 'target'; order: TargetOrder }
  /** `anchor` is set while dragging out a line of barricades. */
  | { kind: 'place'; building: PlayerBuildingType; anchor: { tx: number; ty: number } | null };

/** What the view does in response to player actions. */
export interface Feedback {
  selected?(id: EntityId): void;
  order?(type: Command['type'], id?: EntityId): void;
  refused?(code?: FailCode, cost?: Cost): void;
  marker(x: number, y: number, kind: MarkerKind | 'fail'): void;
  flash(id: EntityId): void;
  toast(message: string, tone?: 'error' | 'info'): void;
  /** Flash the resource totals that cannot cover this price. */
  short(cost: Cost): void;
  /** Pulse the rings of the units that just took an order. */
  acknowledge(ids: readonly EntityId[], kind: MarkerKind): void;
  ui(event: UiEvent): void;
  lookAt(x: number, y: number): void;
}

/**
 * Every player intention goes through here, whichever way it was expressed:
 * mouse, finger, hotkey, command card or minimap.
 */
export class Actions {
  mode: Mode = { kind: 'normal' };
  page: CardPage = 'main';
  /** Two presses are needed to dismantle a finished building. */
  demolishArmed = 0;

  constructor(readonly session: GameSession, readonly selection: Selection, private readonly fx: Feedback) {}

  private get units(): UnitState[] {
    return this.selection.commandable(this.session.state);
  }

  private issue(c: Command, at?: { x: number; y: number }): CommandResult {
    const r = this.session.issue(c);
    if (r.ok) this.fx.order?.(c.type, 'units' in c ? c.units[0] : undefined);
    if (!r.ok) {
      this.fx.refused?.(r.code);
      this.fx.toast(r.message);
      if (at) this.fx.marker(at.x, at.y, 'fail');
    }
    return r;
  }

  /** A disabled button was pressed: say why. */
  refuse(reason: string | null, cost: Cost | null = null): void {
    this.fx.refused?.(undefined, cost ?? undefined);
    if (reason) this.fx.toast(reason);
    if (cost) this.fx.short(cost);
  }

  /** The next tap or click says where. */
  arm(order: TargetOrder): void {
    this.mode = { kind: 'target', order };
  }

  cancelMode(): boolean {
    if (this.mode.kind !== 'normal') {
      this.mode = { kind: 'normal' };
      return true;
    }
    if (this.page !== 'main') {
      this.page = 'main';
      return true;
    }
    return false;
  }

  select(ids: readonly EntityId[], add = false): void {
    if (add) this.selection.add(this.session.state, ids);
    else this.selection.set(ids);
    this.page = 'main';
    this.mode = { kind: 'normal' };
    this.demolishArmed = 0;
    if (!ids.length) return;
    this.fx.selected?.(ids[0]);
    const { state } = this.session;
    const u = state.units.get(ids[0]);
    if (u?.faction === 'player') this.fx.ui('unitSelected');
  }

  /** A mine of the other army that is known and close to the cursor. */
  mineAt(x: number, y: number): MineState | null {
    for (const m of this.session.state.mines.values()) if (m.known && !isMine(m) && Math.hypot(m.x - x, m.y - y) < 0.9) return m;
    return null;
  }

  /** Right-click in the world or on the minimap. */
  context(target: Target, x: number, y: number, queue: boolean): void {
    const units = this.units;
    const b = this.selection.building(this.session.state);
    const mine = target ? null : this.mineAt(x, y);
    const sappers = mine ? units.filter((u) => UNIT_DEFS[u.type].mines).map((u) => u.id) : [];
    if (mine && sappers.length) {
      if (!this.issue({ type: 'sweep', units: sappers, x: mine.x, y: mine.y, queue }, { x, y }).ok) return;
      this.fx.marker(mine.x, mine.y, 'build');
      this.fx.acknowledge(sappers, 'build');
      return;
    }
    const orders = contextOrders(units, b, target, x, y, queue);
    let done = false;
    for (const o of orders) {
      const r = this.issue(o.command, { x, y });
      if (!r.ok) return;
      if (done) continue;
      done = true;
      const t = target && o.flash !== undefined ? target : null;
      this.fx.marker(t ? t.x : x, t ? t.y : y, o.marker);
      if (o.flash !== undefined) this.fx.flash(o.flash);
      if (o.ui) this.fx.ui(o.ui);
      this.fx.acknowledge(o.command.type === 'setRally' ? [o.command.building] : units.map((u) => u.id), o.marker);
    }
  }

  /** Left-click while a targeting order is armed. */
  target(order: TargetOrder, target: Target, x: number, y: number, queue: boolean): void {
    const units = this.units;
    const ids = units.map((u) => u.id);
    if (order === 'clear' && !isDirt(target)) {
      this.fx.refused?.();
      this.fx.toast(say('Click a Dirt Mound or a Tunnel Exit.'));
      this.fx.marker(x, y, 'fail');
      return;
    }
    if (!queue || order === 'support:flare' || order === 'rally') this.mode = { kind: 'normal' };
    if (order === 'rally') {
      this.context(target, x, y, false);
      return;
    }
    if (order === 'support:flare') {
      if (this.issue({ type: 'support', support: 'flare', x, y }, { x, y }).ok) this.fx.marker(x, y, 'gather');
      return;
    }
    if (!ids.length) return;
    if (order === 'clear' || order === 'placePad') {
      const crew = units.filter((u) => (order === 'clear' ? UNIT_DEFS[u.type].digSpeed : u.charges)).map((u) => u.id);
      const at = order === 'clear' ? target! : { x, y };
      if (!this.issue(order === 'clear' ? { type: 'clear', units: crew, target: target!.id, queue } : { type: 'placePad', units: crew, x, y, queue }, { x, y }).ok) return;
      this.fx.marker(at.x, at.y, 'build');
      if (order === 'clear') this.fx.flash(target!.id);
      this.fx.acknowledge(crew, 'build');
      return;
    }
    if (order === 'placeMine' || order === 'sweep') {
      const crew = units.filter((u) => UNIT_DEFS[u.type].mines).map((u) => u.id);
      if (!this.issue({ type: order, units: crew, x, y, queue }, { x, y }).ok) return;
      this.fx.marker(x, y, 'build');
      this.fx.acknowledge(crew, 'build');
      return;
    }
    if (order === 'attackMove' && target && 'faction' in target && isEnemy(target)) {
      this.context(target, x, y, queue);
      return;
    }
    if (!this.issue({ type: order, units: ids, x, y, queue }, { x, y }).ok) return;
    this.fx.marker(x, y, order === 'attackMove' ? 'attack' : 'move');
    this.fx.acknowledge(ids, order === 'attackMove' ? 'attack' : 'move');
    this.fx.ui(order === 'patrol' ? 'patrolOrdered' : order === 'attackMove' ? 'attackOrdered' : 'moveOrdered');
  }

  run(a: CardAction): void {
    const { state } = this.session;
    const ids = this.units.map((u) => u.id);
    const b = this.selection.building(state);
    if (a.do !== 'demolish') this.demolishArmed = 0;
    switch (a.do) {
      case 'move':
      case 'attackMove':
      case 'patrol':
      case 'clear':
      case 'placePad':
      case 'placeMine':
      case 'sweep':
        this.mode = { kind: 'target', order: a.do };
        break;
      case 'burst':
        this.issue({ type: 'burst', units: this.units.filter((u) => UNIT_DEFS[u.type].weapon?.selfDestruct).map((u) => u.id) });
        break;
      case 'stop':
      case 'hold':
        if (this.issue({ type: a.do, units: ids }).ok) this.fx.acknowledge(ids, a.do === 'hold' ? 'build' : 'move');
        break;
      case 'returnCargo': {
        const carrying = this.units.filter((u) => u.carrying && u.carrying.amount > 0).map((u) => u.id);
        if (this.issue({ type: 'returnCargo', units: carrying }).ok) this.fx.acknowledge(carrying, 'gather');
        break;
      }
      case 'openBuild':
        this.page = 'build';
        this.fx.ui('buildMenuOpened');
        break;
      case 'back':
        this.cancelMode();
        break;
      case 'build': {
        const block = this.session.sim.buildBlocker(a.building);
        if (block) {
          this.refuse(block.message, BUILDING_DEFS[a.building].cost);
          break;
        }
        this.mode = { kind: 'place', building: a.building, anchor: null };
        this.fx.ui('placementStarted');
        break;
      }
      case 'train':
        if (b && this.issue({ type: 'train', building: b.id, unit: a.unit }).ok) {
          this.fx.ui('trainOrdered');
        }
        break;
      case 'upgrade':
        if (b && this.issue({ type: 'upgrade', building: b.id, upgrade: a.upgrade }).ok) this.fx.acknowledge([b.id], 'build');
        break;
      case 'support': {
        const block = this.session.sim.supportBlocker(a.support);
        if (block) this.refuse(block.message, SUPPORT_DEFS[a.support].cost);
        else if (a.support === 'flare') this.mode = { kind: 'target', order: 'support:flare' };
        else this.issue({ type: 'support', support: a.support, x: 0, y: 0 });
        break;
      }
      case 'demolish':
        if (!b) break;
        if (b.complete && this.demolishArmed !== b.id) {
          this.demolishArmed = b.id;
          this.fx.toast(say('Press again to dismantle this building.'), 'info');
          break;
        }
        this.demolishArmed = 0;
        this.issue({ type: 'demolish', building: b.id });
        break;
    }
  }

  cancelTrain(index: number): void {
    const b = this.selection.building(this.session.state);
    if (b) this.issue({ type: 'cancelTrain', building: b.id, index });
  }

  cancelUpgrade(): void {
    const b = this.selection.building(this.session.state);
    if (b) this.issue({ type: 'cancelUpgrade', building: b.id });
  }

  /** Tiles the ghost covers right now: one footprint, or a barricade line. */
  ghostSpots(x: number, y: number): { tx: number; ty: number }[] {
    if (this.mode.kind !== 'place') return [];
    const s = snapFootprint(x, y, BUILDING_DEFS[this.mode.building].size);
    const a = this.mode.anchor;
    return a ? lineTiles(a.tx, a.ty, s.tx, s.ty) : [s];
  }

  /** Confirms placement. `keep` (Shift) stays in placement mode. */
  place(x: number, y: number, keep: boolean): boolean {
    if (this.mode.kind !== 'place') return false;
    const { building } = this.mode;
    const { sim } = this.session;
    const workers = this.units.filter((u) => UNIT_DEFS[u.type].buildSpeed).map((u) => u.id);
    const spots = this.ghostSpots(x, y);
    this.mode.anchor = null;
    let placed = 0;
    let problem: string | null = null;
    for (const s of spots) {
      const check = sim.checkPlacement(building, s.tx, s.ty);
      if (!check.ok) {
        problem ??= check.message ?? 'It cannot go there.';
        continue;
      }
      const r = this.session.issue({ type: 'build', units: workers, building, tx: s.tx, ty: s.ty, queue: keep || placed > 0 });
      if (!r.ok) {
        problem ??= r.message;
        break;
      }
      placed++;
    }
    if (!placed) {
      this.fx.refused?.(undefined, BUILDING_DEFS[building].cost);
      this.fx.toast(problem ?? 'It cannot go there.');
      this.fx.marker(x, y, 'fail');
      return false;
    }
    this.fx.marker(x, y, 'build');
    this.fx.order?.('build', workers[0]);
    this.fx.acknowledge(workers, 'build');
    if (!keep || sim.buildBlocker(building)) {
      this.mode = { kind: 'normal' };
      this.page = 'main';
    }
    return true;
  }

  selectIdleWorker(): void {
    const cur = this.selection.size === 1 ? this.selection.ids[0] : null;
    const u = nextIdleWorker(this.session.state, cur);
    if (!u) {
      this.fx.toast('No idle Haulers or work vehicles.', 'info');
      return;
    }
    this.select([u.id]);
    this.fx.lookAt(u.x, u.y);
  }

  selectAllCombat(): void {
    const ids = allCombatUnits(this.session.state);
    if (ids.length) this.select(ids);
    else this.fx.toast('No combat units yet.', 'info');
  }

  assignGroup(n: number): void {
    if (!this.selection.assign(n)) return;
    this.fx.toast(`Group ${n} set.`, 'info');
    this.fx.ui('groupAssigned');
  }

  /** Returns the group's centre when recalled. */
  recallGroup(n: number, centre: boolean): void {
    if (!this.selection.groups[n].length) return;
    this.select(this.selection.groups[n]);
    this.fx.ui('groupRecalled');
    if (!centre) return;
    const { state } = this.session;
    let x = 0;
    let y = 0;
    let c = 0;
    for (const id of this.selection.ids) {
      const e = state.units.get(id) ?? state.buildings.get(id);
      if (!e) continue;
      x += e.x;
      y += e.y;
      c++;
    }
    if (c) this.fx.lookAt(x / c, y / c);
  }
}
