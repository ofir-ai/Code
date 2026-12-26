import { BUILDING_DEFS, MAX_QUEUE, PLAYER_BUILD_MENU, SUPPORTS, SUPPORT_DEFS, UNIT_DEFS, UPGRADES, UPGRADE_DEFS, type Cost } from '../../shared/catalog';
import type { GameSession } from '../../shared/mission';
import type { PlayerBuildingType, PlayerUnitType, SupportId, UpgradeId } from '../../shared/types';
import { say } from '../../shared/touch-text';
import type { Selection } from './selection';

export type CardAction =
  | { do: 'move' }
  | { do: 'attackMove' }
  | { do: 'patrol' }
  | { do: 'stop' }
  | { do: 'hold' }
  | { do: 'returnCargo' }
  | { do: 'clear' }
  | { do: 'placePad' }
  | { do: 'placeMine' }
  | { do: 'sweep' }
  | { do: 'burst' }
  | { do: 'openBuild' }
  | { do: 'back' }
  | { do: 'build'; building: PlayerBuildingType }
  | { do: 'train'; unit: PlayerUnitType }
  | { do: 'upgrade'; upgrade: UpgradeId }
  | { do: 'support'; support: SupportId }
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
  /** Small counter in the corner: pads left, seconds to wait. */
  badge?: string;
}

/**
 * Keyboard scheme. The camera owns W, A, S, D and the arrows at all times, so
 * no card ever uses those letters. Whatever card is open owns the rest.
 */
export const ORDER_KEYS = { move: 'M', attackMove: 'F', patrol: 'P', stop: 'X', hold: 'H', openBuild: 'B', returnCargo: 'G', clear: 'C', placePad: 'T', placeMine: 'Z', sweep: 'V', burst: 'R', demolish: 'Del' } as const;
export const CAMERA_KEYS = ['W', 'A', 'S', 'D'] as const;

type Order = Exclude<keyof typeof ORDER_KEYS, 'demolish'>;

const ORDER_TEXT: Record<Order, [string, string]> = {
  move: ['Move', 'Go to a spot without stopping to fight. Right-clicking the ground does the same.'],
  attackMove: ['Attack-move', 'Advance to a spot and engage everything met on the way.'],
  patrol: ['Patrol', 'Walk back and forth between here and a spot, engaging on sight.'],
  stop: ['Stop', 'Drop all orders and stand still.'],
  hold: ['Hold ground', 'Stay put and fire at enemies in range, but never give chase.'],
  openBuild: ['Build', 'Choose a structure to place. The selected Haulers and Toy Dozers put it up.'],
  returnCargo: ['Return cargo', 'Carry the current load to the nearest drop-off.'],
  clear: ['Clear dirt', 'Bulldoze a Dirt Mound or a Tunnel Exit. Right-clicking it does the same.'],
  placePad: ['Sticker pad', 'Lay a sticky pad on open ground. Ants on it crawl for a few seconds. New pads are printed over time.'],
  placeMine: ['Lay a mine', 'Bury a snap-cap mine. It goes off under the first enemy who steps on it, stays hidden from the other army and never hurts friends. New ones are assembled over time.'],
  sweep: ['Sweep for mines', 'Walk to a spot and take apart every enemy mine around it. Sweepers with nothing to do clean up around themselves on their own.'],
  burst: ['Foam burst', 'Pop the lid right here. Everything close by is hit, and the Pop-Up Bot is used up.'],
};

function orderButton(o: Order, enabled = true, reason: string | null = null): CardButton {
  const [label, description] = ORDER_TEXT[o];
  const cmd = o === 'openBuild' ? 'build' : o;
  return { cmd, action: { do: o }, label, icon: o, key: ORDER_KEYS[o], enabled, reason: enabled ? null : reason, cost: null, time: null, role: null, description: say(description) };
}

export type CardPage = 'main' | 'build';

/** The command card for the current selection. Also defines the hotkeys. */
export function commandCard(session: GameSession, selection: Selection, page: CardPage): CardButton[] {
  const { state, sim, mission } = session;
  const units = selection.commandable(state);
  const builders = units.some((u) => UNIT_DEFS[u.type].buildSpeed);
  const gatherers = units.some((u) => UNIT_DEFS[u.type].gatherPerSecond);

  if (units.length && builders && page === 'build') {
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
    const carrying = units.some((u) => u.carrying && u.carrying.amount > 0);
    const out: CardButton[] = [
      orderButton('move'),
      orderButton('attackMove', armed, 'These units carry no weapon.'),
      orderButton('patrol'),
      orderButton('stop'),
      orderButton('hold'),
    ];
    if (builders && mission.rules.buildings.length) out.push(orderButton('openBuild'));
    if (gatherers) out.push(orderButton('returnCargo', carrying, 'These Haulers carry nothing.'));
    if (units.some((u) => UNIT_DEFS[u.type].digSpeed)) out.push(orderButton('clear'));
    const layers = units.filter((u) => UNIT_DEFS[u.type].pads);
    if (layers.length) {
      const left = layers.reduce((n, u) => n + u.charges!.left, 0);
      out.push({ ...orderButton('placePad', left > 0, 'Out of sticker pads. New ones are printed over time.'), badge: `${left}` });
    }
    const miners = units.filter((u) => UNIT_DEFS[u.type].mines);
    if (miners.length) {
      const left = miners.reduce((n, u) => n + u.charges!.left, 0);
      out.push({ ...orderButton('placeMine', left > 0, 'Out of mines. New ones are assembled over time.'), badge: `${left}` }, orderButton('sweep'));
    }
    if (units.some((u) => UNIT_DEFS[u.type].weapon?.selfDestruct)) out.push(orderButton('burst'));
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
    if (b.complete && !b.upgrading)
      for (const id of UPGRADES) {
        const ud = UPGRADE_DEFS[id];
        if (ud.building !== b.type || !mission.rules.upgrades?.includes(id) || b.upgrades.includes(id)) continue;
        if (ud.excludes?.some((x) => b.upgrades.includes(x))) continue;
        // The second Command Post upgrade appears once the first stands on this one.
        if (ud.requiresUpgrade && UPGRADE_DEFS[ud.requiresUpgrade].building === b.type && mission.rules.upgrades.includes(ud.requiresUpgrade) && !b.upgrades.includes(ud.requiresUpgrade)) continue;
        const block = sim.upgradeBlocker(b.id, id);
        out.push({
          cmd: `upgrade:${id}`, action: { do: 'upgrade', upgrade: id }, label: ud.name, icon: `g:${id}`, key: ud.hotkey, enabled: !block, reason: block?.message ?? null,
          cost: ud.cost, time: ud.time, role: ud.role, description: ud.description,
        });
      }
    if (b.complete && b.type === 'hq')
      for (const id of SUPPORTS) {
        if (!mission.rules.support?.includes(id)) continue;
        const sd = SUPPORT_DEFS[id];
        const block = sim.supportBlocker(id);
        const wait = Math.ceil(state.support[id]);
        out.push({
          cmd: `support:${id}`, action: { do: 'support', support: id }, label: sd.name, icon: `s:${id}`, key: sd.hotkey, enabled: !block, reason: block?.message ?? null,
          cost: sd.cost, time: null, role: sd.role, description: sd.description, ...(wait > 0 && { badge: `${wait}` }),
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

/** What a phone shows of the orders, best first. */
const FIRST: readonly CardAction['do'][] = ['openBuild', 'clear', 'placePad', 'placeMine', 'sweep', 'burst', 'attackMove', 'stop'];

/**
 * The few buttons a phone shows at once: three orders, or four things to make.
 * The others wait behind "More". A tap already moves units, so Move does, too.
 */
export function atHand(card: readonly CardButton[]): CardButton[] {
  if (card.length < 2) return [...card];
  const wares = card.filter((b) => b.action.do === 'train' || b.action.do === 'upgrade' || b.action.do === 'support');
  if (wares.length) return wares.slice(0, 4);
  const rank = (b: CardButton) => FIRST.indexOf(b.action.do);
  // Attack-move is for soldiers: not for units without a weapon, and Haulers have better things to do.
  const fights = !card.some((b) => b.action.do === 'returnCargo');
  return card.filter((b) => rank(b) >= 0 && (b.action.do !== 'attackMove' || (b.enabled && fights))).sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

/** Finds the button for a pressed key, or null. */
export function buttonForKey(card: readonly CardButton[], code: string): CardButton | null {
  const key = code.startsWith('Key') ? code.slice(3) : code === 'Delete' || code === 'Backspace' ? 'Del' : '';
  if (!key) return null;
  return card.find((c) => c.key === key) ?? null;
}
