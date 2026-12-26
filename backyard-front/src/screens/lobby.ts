import { STOCKS, fieldOf } from '../campaign/battles';
import type { BattleStore, OpenGame } from '../shared/play';
import { button, h } from './dom';

const ants = { none: 'no ants', few: 'a few ants', many: 'many ants' };

/** The battles that wait for somebody, refreshed in place while the sheet stays open. */
export function openGames(games: readonly OpenGame[], note: string, join: (id: number) => void): HTMLElement {
  return h('div.open-games', { 'aria-live': 'polite' },
    note ? h('p.note-bad', null, note) : null,
    games.length
      ? h('ul', null, games.map((g) =>
          h('li', null,
            h('span', null, h('strong', null, g.name || 'Somebody'), h('br'), `${fieldOf(g.setup).name}, ${STOCKS[g.setup.stock].name.toLowerCase()} stock, ${ants[g.setup.ants]}`),
            button('join-battle', 'Join', () => join(g.id), 'primary'))))
      : h('p', null, 'Nobody is waiting yet. Open a battle yourself and let the other player join.'));
}

export function nameField(battles: BattleStore): HTMLElement {
  return h('label.name-field', null, h('span', null, 'Your name'),
    h('input', { type: 'text', maxlength: 16, value: battles.name, placeholder: 'Green side', autocomplete: 'off', spellcheck: 'false', 'data-field-name': 'name', oninput: (e) => battles.rename((e.target as HTMLInputElement).value) }));
}

/** How the other player gets here. */
export function invitation(addresses: readonly string[]): HTMLElement {
  if (!addresses.length)
    return h('p.fine', null, 'Only this device can get in right now, for example in a second window. To let others on your network in, stop the server and start it again with ', h('code', null, 'node serve.mjs --lan'), '.');
  return h('p.fine', null, 'On the same network, the other player opens ', ...addresses.slice(0, 3).flatMap((a, i) => [i ? ' or ' : null, h('code', null, a)]), ' and chooses Two players.');
}

/** What to do when the page was opened from a file. */
export function offlineHelp(): HTMLElement {
  const step = (n: number, ...text: (Node | string)[]) => h('li', null, h('span.step-no', { 'aria-hidden': 'true' }, n), h('span', null, ...text));
  return h('div.offline-help', null,
    h('p.lead', null, 'A battle for two needs the small server that comes with the game. Nothing leaves your own network.'),
    h('ol.steps', null,
      step(1, 'On a computer, in the folder of the game, run ', h('code', null, 'node serve.mjs --lan'), '.'),
      step(2, 'Open the address it prints in a browser on both devices. Phones and tablets can join too.'),
      step(3, 'Choose Two players on both. One opens a battle, the other joins.')));
}
