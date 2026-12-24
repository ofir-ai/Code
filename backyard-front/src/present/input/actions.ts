import { BUILDING_DEFS, UNIT_DEFS } from '../../shared/catalog';
import type { Command, CommandResult } from '../../shared/commands';
import type { GameSession, UiEvent } from '../../shared/mission';
import type { EntityId, PlayerBuildingType, UnitState } from '../../shared/types';
import type { SoundName } from '../audio/audio';
import type { CardAction, CardPage } from './card';
import { contextOrders, lineTiles, snapFootprint, type MarkerKind, type Target } from './orders';
import { allCombatUnits, nextIdleWorker, type Selection } from './selection';

export type TargetOrder = 'move' | 'attackMove' | 'patrol';

export type Mode =
  | { kind: 'normal' }
  /** Waiting for a click to say where. */
  | { kind: 'target'; order: TargetOrder }
  /** `anchor` is set while dragging out a line of barricades. */
  | { kind: 'place'; building: PlayerBuildingType; anchor: { tx: number; ty: number } | null };

/** What the view does in response to player actions. */
export interface Feedback {
  marker(x: number, y: number, kind: MarkerKind | 'fail'): void;
  flash(id: EntityId): void;
  toast(message: string, tone?: 'error' | 'info'): void;
  sound(name: SoundName): void;
  ui(event: UiEvent): void;
  lookAt(x: number, y: number): void;
}

/**
 * Every player intention goes through here, whichever way it was expressed:
 * mouse, hotkey, command card or minimap.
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
    if (!r.ok) {
      this.fx.toast(r.message);
      this.fx.sound('error');
      if (at) this.fx.marker(at.x, at.y, 'fail');
    }
    return r;
  }

  private acknowledge(units: readonly UnitState[], attack: boolean): void {
    if (!units.length) return;
    this.fx.sound(units.some((u) => UNIT_DEFS[u.type].vehicle) ? 'ackVehicle' : attack ? 'ackAttack' : units.every((u) => u.type === 'worker') ? 'ackWorker' : 'ackMove');
  }

  /** A disabled button was pressed: say why. */
  refuse(reason: string | null): void {
    if (reason) this.fx.toast(reason);
    this.fx.sound('error');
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
    const { state } = this.session;
    const u = state.units.get(ids[0]);
    if (u?.faction === 'player') {
      this.fx.ui('unitSelected');
      this.fx.sound(UNIT_DEFS[u.type].vehicle ? 'selectVehicle' : u.type === 'worker' ? 'selectWorker' : 'selectUnit');
    } else if (state.buildings.has(ids[0])) this.fx.sound('selectBuilding');
    else this.fx.sound('click');
  }

  /** Right-click in the world or on the minimap. */
  context(target: Target, x: number, y: number, queue: boolean): void {
    const units = this.units;
    const b = this.selection.building(this.session.state);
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
      if (o.command.type === 'setRally') this.fx.sound('rally');
      else this.acknowledge(units, o.marker === 'attack');
    }
  }

  /** Left-click while a targeting order is armed. */
  target(order: TargetOrder, target: Target, x: number, y: number, queue: boolean): void {
    const units = this.units;
    const ids = units.map((u) => u.id);
    if (!queue) this.mode = { kind: 'normal' };
    if (!ids.length) return;
    if (order === 'attackMove' && target && 'faction' in target && target.faction === 'ants') {
      this.context(target, x, y, queue);
      return;
    }
    if (!this.issue({ type: order, units: ids, x, y, queue }, { x, y }).ok) return;
    this.fx.marker(x, y, order === 'attackMove' ? 'attack' : 'move');
    this.acknowledge(units, order === 'attackMove');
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
        this.mode = { kind: 'target', order: a.do };
        this.fx.sound('click');
        break;
      case 'stop':
      case 'hold':
        if (this.issue({ type: a.do, units: ids }).ok) this.fx.sound('click');
        break;
      case 'returnCargo': {
        const carrying = this.units.filter((u) => u.carrying && u.carrying.amount > 0).map((u) => u.id);
        if (this.issue({ type: 'returnCargo', units: carrying }).ok) this.fx.sound('ackWorker');
        break;
      }
      case 'openBuild':
        this.page = 'build';
        this.fx.sound('click');
        this.fx.ui('buildMenuOpened');
        break;
      case 'back':
        this.page = 'main';
        this.fx.sound('click');
        break;
      case 'build': {
        const block = this.session.sim.buildBlocker(a.building);
        if (block) {
          this.fx.toast(block.message);
          this.fx.sound('error');
          break;
        }
        this.mode = { kind: 'place', building: a.building, anchor: null };
        this.fx.sound('click');
        this.fx.ui('placementStarted');
        break;
      }
      case 'train':
        if (b && this.issue({ type: 'train', building: b.id, unit: a.unit }).ok) {
          this.fx.sound('queue');
          this.fx.ui('trainOrdered');
        }
        break;
      case 'demolish':
        if (!b) break;
        if (b.complete && this.demolishArmed !== b.id) {
          this.demolishArmed = b.id;
          this.fx.toast('Press again to dismantle this building.', 'info');
          this.fx.sound('click');
          break;
        }
        this.demolishArmed = 0;
        if (this.issue({ type: 'demolish', building: b.id }).ok) this.fx.sound('dismantle');
        break;
    }
  }

  cancelTrain(index: number): void {
    const b = this.selection.building(this.session.state);
    if (b && this.issue({ type: 'cancelTrain', building: b.id, index }).ok) this.fx.sound('click');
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
    const workers = this.units.filter((u) => u.type === 'worker').map((u) => u.id);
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
      this.fx.toast(problem ?? 'It cannot go there.');
      this.fx.sound('error');
      this.fx.marker(x, y, 'fail');
      return false;
    }
    this.fx.sound('place');
    this.fx.marker(x, y, 'build');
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
      this.fx.toast('No idle Haulers.', 'info');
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
    this.fx.sound('click');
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
