import { BUILDING_DEFS, MAX_QUEUE, PLAYER_BUILD_MENU, UNIT_DEFS, type Cost } from '../../shared/catalog';
import type { GameSession } from '../../shared/mission';
import type { PlayerBuildingType, PlayerUnitType } from '../../shared/types';
import type { Selection } from './selection';

export type CardAction =
  | { do: 'move' }
  | { do: 'attackMove' }
  | { do: 'patrol' }
  | { do: 'stop' }
  | { do: 'hold' }
  | { do: 'returnCargo' }
  | { do: 'openBuild' }
  | { do: 'back' }
  | { do: 'build'; building: PlayerBuildingType }
  | { do: 'train'; unit: PlayerUnitType }
  | { do: 'demolish' };

export interface CardButton {
  /** Value of the data-cmd hook. */
  cmd: string;
  action: CardAction;
  label: string;
  /** Icon name understood by the HUD. */
  icon: string;
  /** Letter shown on the button; matched against KeyboardEvent.code. */
  key: string;
  enabled: boolean;
  /** Why it is disabled, as a player-facing sentence. */
  reason: string | null;
  cost: Cost | null;
  time: number | null;
  role: string | null;
  description: string;
}

/**
 * Keyboard scheme. The camera owns W, A, S, D and the arrows at all times, so
 * no card ever uses those letters. Whatever card is open owns the rest.
 */
export const ORDER_KEYS = { move: 'M', attackMove: 'F', patrol: 'P', stop: 'X', hold: 'H', openBuild: 'B', returnCargo: 'G', demolish: 'Del' } as const;
export const CAMERA_KEYS = ['W', 'A', 'S', 'D'] as const;

type Order = Exclude<keyof typeof ORDER_KEYS, 'demolish'>;

const ORDER_TEXT: Record<Order, [string, string]> = {
  move: ['Move', 'Go to a spot without stopping to fight. Right-clicking the ground does the same.'],
  attackMove: ['Attack-move', 'Advance to a spot and engage everything met on the way.'],
  patrol: ['Patrol', 'Walk back and forth between here and a spot, engaging on sight.'],
  stop: ['Stop', 'Drop all orders and stand still.'],
  hold: ['Hold ground', 'Stay put and fire at enemies in range, but never give chase.'],
  openBuild: ['Build', 'Choose a structure to place. The selected Haulers put it up.'],
  returnCargo: ['Return cargo', 'Carry the current load to the nearest drop-off.'],
};

function orderButton(o: Order, enabled = true, reason: string | null = null): CardButton {
  const [label, description] = ORDER_TEXT[o];
  const cmd = o === 'openBuild' ? 'build' : o;
  return { cmd, action: { do: o }, label, icon: o, key: ORDER_KEYS[o], enabled, reason: enabled ? null : reason, cost: null, time: null, role: null, description };
}

export type CardPage = 'main' | 'build';

/** The command card for the current selection. Also defines the hotkeys. */
export function commandCard(session: GameSession, selection: Selection, page: CardPage): CardButton[] {
  const { state, sim, mission } = session;
  const units = selection.commandable(state);
  const workers = units.some((u) => u.type === 'worker');

  if (units.length && workers && page === 'build') {
    const out: CardButton[] = [];
    for (const b of PLAYER_BUILD_MENU) {
      if (!mission.rules.buildings.includes(b)) continue;
      const def = BUILDING_DEFS[b];
      const block = sim.buildBlocker(b);
      out.push({
        cmd: `build:${b}`, action: { do: 'build', building: b }, label: def.name, icon: `b:${b}`, key: def.hotkey ?? '', enabled: !block, reason: block?.message ?? null,
        cost: def.cost, time: def.buildTime, role: def.role, description: def.description,
      });
    }
    out.push({ cmd: 'cancel', action: { do: 'back' }, label: 'Back', icon: 'back', key: 'Esc', enabled: true, reason: null, cost: null, time: null, role: null, description: 'Return to orders.' });
    return out;
  }

  if (units.length) {
    const armed = units.some((u) => UNIT_DEFS[u.type].weapon);
    const carrying = units.some((u) => u.type === 'worker' && u.carrying && u.carrying.amount > 0);
    const out: CardButton[] = [
      orderButton('move'),
      orderButton('attackMove', armed, 'These units carry no weapon.'),
      orderButton('patrol'),
      orderButton('stop'),
      orderButton('hold'),
    ];
    if (workers) {
      if (mission.rules.buildings.length) out.push(orderButton('openBuild'));
      out.push(orderButton('returnCargo', carrying, 'These Haulers carry nothing.'));
    }
    return out;
  }

  const b = selection.building(state);
  if (b && b.faction === 'player') {
    const def = BUILDING_DEFS[b.type];
    const out: CardButton[] = [];
    if (b.complete)
      for (const u of def.trains) {
        if (!mission.rules.units.includes(u)) continue;
        const ud = UNIT_DEFS[u];
        const full = b.queue.length >= MAX_QUEUE ? { message: 'The training queue is full.' } : null;
        const block = full ?? sim.trainBlocker(b.id, u);
        out.push({
          cmd: `train:${u}`, action: { do: 'train', unit: u }, label: ud.name, icon: `u:${u}`, key: ud.hotkey ?? '', enabled: !block, reason: block?.message ?? null,
          cost: ud.cost, time: ud.buildTime, role: ud.role, description: ud.description,
        });
      }
    const refund = b.complete ? 0.5 : 1;
    out.push({
      cmd: 'demolish', action: { do: 'demolish' }, label: b.complete ? 'Dismantle' : 'Cancel build', icon: 'demolish', key: ORDER_KEYS.demolish, enabled: true, reason: null, cost: null, time: null, role: null,
      description: b.complete
        ? `Take it apart and recover ${Math.floor(def.cost.plastic * refund)} plastic. Press twice to confirm.`
        : 'Stop construction and get the full cost back.',
    });
    return out;
  }
  return [];
}

/** Finds the button for a pressed key, or null. */
export function buttonForKey(card: readonly CardButton[], code: string): CardButton | null {
  const key = code.startsWith('Key') ? code.slice(3) : code === 'Delete' || code === 'Backspace' ? 'Del' : '';
  if (!key) return null;
  return card.find((c) => c.key === key) ?? null;
}
