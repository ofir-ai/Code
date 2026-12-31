import type { TipDef, TipView, UiEvent } from '../shared/mission';
import { compileCondition, type ConditionCheck } from './conditions';
import type { Ledger } from './ledger';

/** Pause between two tips, so a finished one visibly goes away. */
const GAP_SECONDS = 0.8;

interface Tip {
  def: TipDef;
  view: TipView;
  ready: ConditionCheck;
  finished: () => boolean;
  shownAt: number;
}

/**
 * Shows one tutorial tip at a time, in the order the mission lists them. A tip
 * whose lesson the player has already performed is skipped.
 */
export class TipQueue {
  private readonly pending: Tip[];
  private current: Tip | null = null;
  private readonly seenUi = new Set<UiEvent>();
  private quietUntil = 0;

  constructor(
    defs: readonly TipDef[],
    private readonly ledger: Ledger,
  ) {
    this.pending = defs.map((def) => {
      const tip: Tip = {
        def,
        view: { id: def.id, text: def.text, keys: def.keys ?? [] },
        ready: def.when ? compileCondition(def.when, ledger) : () => true,
        finished: () => false,
        shownAt: 0,
      };
      const u = def.until;
      if (u.kind === 'uiEvent') tip.finished = () => this.seenUi.has(u.event);
      else if (u.kind === 'seconds') tip.finished = () => tip === this.current && ledger.time - tip.shownAt >= u.seconds;
      else tip.finished = compileCondition(u, ledger);
      return tip;
    });
  }

  get view(): TipView | null {
    return this.current?.view ?? null;
  }

  uiEvent(e: UiEvent): void {
    this.seenUi.add(e);
  }

  dismiss(): void {
    this.current = null;
    this.quietUntil = this.ledger.time + GAP_SECONDS;
  }

  update(): void {
    if (this.current) {
      if (!this.current.finished()) return;
      this.dismiss();
    }
    if (this.ledger.time < this.quietUntil) return;
    for (let i = 0; i < this.pending.length; i++) {
      const tip = this.pending[i];
      if (!tip.ready()) continue;
      this.pending.splice(i, 1);
      if (tip.finished()) {
        i--;
        continue;
      }
      tip.shownAt = this.ledger.time;
      this.current = tip;
      return;
    }
  }
}
