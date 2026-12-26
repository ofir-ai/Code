import type { Command, CommandResult } from '../shared/commands';
import type { GameEvent } from '../shared/events';
import type { RecordedSession } from '../shared/play';
import type { SideId } from '../shared/types';
import { hashState } from '../sim';

/** Orders are exchanged once per turn. Two ticks are a tenth of a second. */
export const TURN_TICKS = 2;
/** Turns between giving an order and carrying it out, on both computers. */
const MIN_DELAY = 2;
const MAX_DELAY = 10;
/** Turns without a hitch before the delay is shortened again. */
const CALM_TURNS = 200;
/** Turns between two comparisons of the two worlds. */
const CHECK_EVERY = 40;

/** Orders for a run of turns, starting with `from`. */
export interface TurnMessage {
  t: 'turn';
  from: number;
  orders: Command[][];
  /** How often the sender had to wait since its last message. */
  late?: number;
  /** Fingerprint of the sender's world at the start of a turn. */
  check?: [turn: number, hash: string];
}

export interface LockstepOptions {
  /** Which corner of the map this computer plays. The host is 'player'. */
  seat: SideId;
  send(message: TurnMessage): void;
  /** The two worlds have drifted apart. */
  onSplit(): void;
  /** An order that looked fine when it was given has failed by now. */
  onRefused(result: Extract<CommandResult, { ok: false }>): void;
}

/**
 * Keeps two computers in step: both run the same rules, and only orders travel.
 * A turn is played once the orders of both sides for it are known, so both
 * worlds are the same at every turn. In each world the army at the keyboard is
 * the green one, which is why the other side's orders are given as 'tan'.
 */
export class Lockstep {
  private turn = 0;
  private inTurn = 0;
  private sent = -1;
  private delay = MIN_DELAY;
  private calm = 0;
  private late = 0;
  private stalled = false;
  private free = false;
  private given: Command[] = [];
  private readonly mine = new Map<number, Command[]>();
  private readonly theirs = new Map<number, Command[]>();
  private readonly checks = new Map<number, string>();
  private check: [number, string] | null = null;

  constructor(
    private readonly session: RecordedSession,
    private readonly options: LockstepOptions,
  ) {}

  /** Tells the other side that this one is ready. Nothing moves before both are. */
  start(): void {
    this.flush(this.delay - 1);
  }

  /** Queues an order. The answer is a forecast: it is carried out a moment later. */
  issue(command: Command): CommandResult {
    const r = this.forecast(command);
    // A copy: both computers must carry out the same order, whatever the caller does with it later.
    if (r.ok) this.given.push(structuredClone(command));
    return r;
  }

  /** Whether the next tick may be played already. */
  ready(): boolean {
    return this.inTurn > 0 || this.free || this.theirs.has(this.turn);
  }

  /** The battle is decided or the other side is gone: play on alone. */
  release(): void {
    this.free = true;
  }

  /** To be called when time is due but `ready` says no. */
  wait(): void {
    if (!this.stalled) this.late++;
    this.stalled = true;
  }

  /** Orders in stock, for tests and the waiting sign. */
  get lead(): number {
    return this.delay;
  }

  tick(): GameEvent[] {
    if (this.inTurn === 0) this.begin();
    const events = this.session.tick();
    if (++this.inTurn === TURN_TICKS) {
      this.inTurn = 0;
      this.turn++;
    }
    return events;
  }

  receive(m: TurnMessage): void {
    if (!Array.isArray(m.orders)) return;
    m.orders.forEach((orders, i) => this.theirs.set(m.from + i, Array.isArray(orders) ? orders : []));
    if (m.late) {
      // They had to wait for us, so send orders further ahead.
      this.delay = Math.min(MAX_DELAY, this.delay + 1);
      this.calm = 0;
    }
    if (m.check) this.compare(m.check[0], m.check[1]);
  }

  private begin(): void {
    const { session, options } = this;
    this.stalled = false;
    if (this.turn % CHECK_EVERY === 0 && !this.free) {
      this.check = [this.turn, hashState(session.sim, options.seat)];
      this.compare(...this.check);
    }
    // The host's orders come first in both worlds.
    const own = () => {
      for (const c of this.mine.get(this.turn) ?? []) {
        const r = session.issue(c);
        if (!r.ok) options.onRefused(r);
      }
    };
    const other = () => {
      for (const c of this.theirs.get(this.turn) ?? []) if (c && typeof c === 'object') session.sim.issue(c, 'tan');
    };
    if (options.seat === 'player') (own(), other());
    else (other(), own());
    this.mine.delete(this.turn);
    this.theirs.delete(this.turn);
    if (++this.calm > CALM_TURNS && this.delay > MIN_DELAY) {
      this.delay--;
      this.calm = 0;
    }
    if (!this.free) this.flush(this.turn + this.delay);
  }

  /** Sends everything up to turn `to`. New orders go into the last of them. */
  private flush(to: number): void {
    if (to <= this.sent) return; // the delay was just shortened
    const from = this.sent + 1;
    const orders: Command[][] = [];
    for (let t = from; t <= to; t++) {
      const list = t === to ? this.given : [];
      orders.push(list);
      this.mine.set(t, list);
    }
    this.given = [];
    this.sent = to;
    const m: TurnMessage = { t: 'turn', from, orders };
    if (this.late) m.late = this.late;
    if (this.check) m.check = this.check;
    this.late = 0;
    this.check = null;
    this.options.send(m);
  }

  private compare(turn: number, hash: string): void {
    const known = this.checks.get(turn);
    if (known === undefined) {
      this.checks.set(turn, hash);
      return;
    }
    this.checks.delete(turn);
    if (known !== hash && !this.free) this.options.onSplit();
  }

  /** The same answer the rules will most likely give in a moment. */
  private forecast(c: Command): CommandResult {
    const { sim } = this.session;
    const no = (p: { message: string } | null): CommandResult => (p ? { ok: false, code: 'notAllowed', message: p.message } : { ok: true });
    switch (c.type) {
      case 'train':
        return no(sim.trainBlocker(c.building, c.unit));
      case 'upgrade':
        return no(sim.upgradeBlocker(c.building, c.upgrade));
      case 'support':
        return no(sim.supportBlocker(c.support));
      case 'build': {
        const blocked = no(sim.buildBlocker(c.building));
        if (!blocked.ok) return blocked;
        const place = sim.checkPlacement(c.building, c.tx, c.ty);
        return place.ok ? { ok: true } : { ok: false, code: place.code ?? 'blockedByTerrain', message: place.message ?? 'It cannot go there.' };
      }
      default:
        return { ok: true };
    }
  }
}
