import { UNIT_DEFS } from '../shared/catalog';
import type { TriggerCondition } from '../shared/mission';
import { TICK_SECONDS } from '../shared/types';
import type { Ledger } from './ledger';

export type ConditionCheck = () => boolean;

/**
 * Compiles a trigger condition into a check that can be polled every tick.
 * Conditions that describe something happening ("a squad entered the zone")
 * stay true once met, so they combine in `all`. Conditions that describe a
 * standing fact ("the player owns the zone") are evaluated live.
 */
export function compileCondition(c: TriggerCondition, ledger: Ledger): ConditionCheck {
  switch (c.kind) {
    case 'time':
      return () => ledger.time >= c.at - TICK_SECONDS / 2;
    case 'objective':
      return () => {
        const at = ledger.objectiveDoneAt.get(c.id);
        return at !== undefined && ledger.time >= at + (c.delay ?? 0) - TICK_SECONDS / 2;
      };
    case 'zoneEntered': {
      const by = c.by ?? 'player';
      return latch(() => ledger.anyInZone(c.zone, (u) => u.faction === by && !UNIT_DEFS[u.type].air && (c.tag === undefined || u.tag === c.tag)));
    }
    case 'zoneOwner':
      return () => ledger.state.zones.get(c.zone)?.owner === c.owner;
    case 'destroyed':
      return latch(() => ledger.tagWipedOut(c.tag));
    case 'waveDefeated':
      return () => ledger.isWaveDefeated(c.wave);
    case 'rescued':
      return () => (ledger.rescued.get(c.tag)?.size ?? 0) > 0;
    case 'objectiveFailed':
      return () => ledger.objectiveFailed.has(c.id);
    case 'plasticDelivered':
      return () => ledger.state.economy.plasticDelivered >= c.amount;
    case 'awake':
      return () => ledger.awake.has(c.tag);
    case 'hazardAt':
      return () => (ledger.state.hazards.find((h) => h.id === c.hazard)?.progress ?? 0) >= c.progress - 1e-9;
    case 'all': {
      const parts = c.of.map((x) => compileCondition(x, ledger));
      // Evaluate every part each time, so latches are never skipped.
      return () => parts.map((p) => p()).every(Boolean);
    }
    case 'any': {
      const parts = c.of.map((x) => compileCondition(x, ledger));
      return () => parts.map((p) => p()).some(Boolean);
    }
  }
}

function latch(check: ConditionCheck): ConditionCheck {
  let met = false;
  return () => (met ||= check());
}
