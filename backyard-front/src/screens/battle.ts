import { FIELDS, STOCKS, battleMission, fieldOf } from '../campaign/battles';
import type { BattleSetup, BattleStock, BattleStore, WildAnts } from '../shared/play';
import { COMMANDERS } from './content';
import { drawDiagram } from './diagram';
import { formatTime, h } from './dom';

const ANTS: [WildAnts, string, string][] = [
  ['none', 'None', 'Just the two armies.'],
  ['few', 'A few', 'One small nest near each base. It minds its own business until somebody steps on it.'],
  ['many', 'Many', 'The nests raid whoever they find first, you or the others.'],
];

export const legend = (kind: string, text: string) => h('li', null, h('span', { class: `key key-${kind}`, 'aria-hidden': 'true' }), text);

export function segments<T extends string>(label: string, options: readonly (readonly [T, string])[], value: T, pick: (v: T) => void, name = label.toLowerCase()): HTMLElement {
  const buttons = options.map(([id, text]) =>
    h('button', { type: 'button', class: 'seg', 'data-choice': `${name}-${id}`, 'aria-pressed': String(id === value), onclick: () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === id)));
      pick(id);
    } }, text));
  return h('span.segments', { role: 'group', 'aria-label': label }, buttons);
}

/**
 * Battlefield, opponent and rules, side by side with a plan of the field. Used
 * against the computer and, without a commander, for a game between two people.
 */
export function battleForm(battles: BattleStore, options: { commander: boolean; first?: Node }): { node: HTMLElement; setup: () => BattleSetup; draw(): void } {
  let setup = battles.last;
  const canvas = h('canvas.plan', { role: 'img' });
  const frame = h('div.plan-frame', null, canvas);
  const about = h('p');
  const stockText = h('p.fine');
  const antText = h('p.fine');

  const fields = FIELDS.map((f) => {
    const won = COMMANDERS.filter((c) => battles.best(f.id, c.id) !== null);
    return h('button', { type: 'button', class: 'field', 'data-field': f.id, onclick: () => choose({ field: f.id }) },
      h('strong', null, f.name),
      h('span', null, `${f.place}, ${f.map.width} × ${f.map.height}`),
      options.commander && won.length ? h('span.field-won', null, `Won: ${won.map((c) => c.name).join(', ')}`) : null);
  });
  const commanders = COMMANDERS.map((c) =>
    h('button', { type: 'button', class: 'difficulty', 'data-commander': c.id, onclick: () => choose({ level: c.id }) }, h('strong', null, c.name), h('span', null, c.text)));

  function draw(): void {
    if (!canvas.isConnected) return;
    canvas.style.width = canvas.style.height = '0';
    drawDiagram(canvas, battleMission(setup), frame.clientWidth, frame.clientHeight);
  }

  function refresh(): void {
    const f = fieldOf(setup);
    fields.forEach((b, i) => b.setAttribute('aria-pressed', String(FIELDS[i].id === setup.field)));
    commanders.forEach((b, i) => b.setAttribute('aria-pressed', String(COMMANDERS[i].id === setup.level)));
    canvas.setAttribute('aria-label', `Map of ${f.name}`);
    const best = options.commander ? battles.best(f.id, setup.level) : null;
    about.textContent = best === null ? f.text : `${f.text} Your best win here: ${formatTime(best)}.`;
    stockText.textContent = `${STOCKS[setup.stock].text} and ${STOCKS[setup.stock].haulers} Haulers for each side.`;
    antText.textContent = ANTS.find((a) => a[0] === setup.ants)![2];
    draw();
  }

  function choose(patch: Partial<BattleSetup>): void {
    setup = { ...setup, ...patch };
    battles.remember(setup);
    refresh();
  }

  const node = h('div.battle-body', null,
    h('div.fields', { role: 'group', 'aria-label': 'Battlefield' }, fields),
    h('div.battle-map', null, frame, h('ul.legend', null, legend('base', 'You'), legend('tan', options.commander ? 'Tan army' : 'The other player'), legend('goal', 'Supply point'), legend('plastic', 'Plastic'), legend('battery', 'Batteries')), about),
    h('div.battle-rules', null,
      options.commander ? h('section', null, h('h3', null, 'Tan commander'), h('div.commanders', { role: 'group', 'aria-label': 'Tan commander' }, commanders)) : null,
      options.first ?? null,
      h('section', null, h('h3', null, 'Starting stock'), segments<BattleStock>('Stock', (Object.keys(STOCKS) as BattleStock[]).map((s) => [s, STOCKS[s].name] as const), setup.stock, (stock) => choose({ stock })), stockText),
      h('section', null, h('h3', null, 'Wild ants'), segments<WildAnts>('Ants', ANTS.map((a) => [a[0], a[1]] as const), setup.ants, (ants) => choose({ ants })), antText)));
  refresh();
  return { node, setup: () => setup, draw };
}
