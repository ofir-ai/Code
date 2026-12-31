import { fieldOf } from '../campaign/battles';
import { millionBattle } from '../campaign/battles/million';
import { campaignOf, missionNumber } from '../shared/campaign';
import type { MissionDef } from '../shared/mission';
import { MAX_SAVES, type Play, type SaveInfo, type SaveStore } from '../shared/play';
import { COMMANDERS, DIFFICULTIES } from './content';
import { button, formatTime, h } from './dom';

export function playTitle(play: Play, missions: readonly MissionDef[]): string {
  if (play.kind === 'campaign') return `${campaignOf(play.mission)?.name}, mission ${missionNumber(play.mission)}: ${missions.find((m) => m.id === play.mission)?.title ?? ''}`;
  return play.kind === 'million' ? millionBattle.title : `Battle: ${fieldOf(play.setup).name}`;
}

function detail(s: SaveInfo): string {
  const level = s.play.kind === 'battle' ? `${COMMANDERS.find((c) => c.id === (s.play as { setup: { level: string } }).setup.level)?.name} commander` : DIFFICULTIES.find((d) => d.id === s.difficulty)?.name;
  const when = new Date(s.savedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${formatTime(s.time)} played, ${level}. ${when}`;
}

/**
 * The list of saved games. In 'save' mode a row is replaced by the running
 * game; in 'load' mode it is opened.
 */
export function gameList(mode: 'save' | 'load', saves: SaveStore, missions: readonly MissionDef[], on: { pick(id?: string): void; changed(): void }): { node: HTMLElement; count: number } {
  const all = saves.list().filter((s) => mode === 'load' || !s.auto);
  const manual = all.filter((s) => !s.auto).length;
  const rows = all.map((s) => {
    const title = playTitle(s.play, missions);
    let sure = false;
    const remove = h('button', { type: 'button', class: 'btn btn-quiet game-delete', 'data-action': 'delete-game', 'aria-label': `Delete ${title}`, onclick: () => {
      if (!sure) {
        sure = true;
        remove.firstElementChild!.textContent = 'Really delete?';
        return;
      }
      saves.remove(s.id);
      on.changed();
    } }, h('span.btn-label', null, 'Delete'));
    return h('li.game', { 'data-game': s.id },
      h('button', { type: 'button', class: 'game-open', 'data-action': mode === 'load' ? 'load' : 'overwrite', onclick: () => on.pick(s.id) },
        h('strong', null, title, s.auto ? h('em', null, 'Autosave') : null),
        h('span', null, detail(s))),
      remove);
  });
  const node = h('div.games', null,
    mode === 'save' && manual < MAX_SAVES ? button('save-new', 'Save as a new game', () => on.pick(), 'primary') : null,
    mode === 'save' && rows.length ? h('h3', null, manual < MAX_SAVES ? 'Or replace one of these' : 'All places are taken. Replace one of these') : null,
    rows.length ? h('ul.game-list', null, rows) : mode === 'load' ? h('p.lead', null, 'No saved games yet. Pause a mission or a battle and choose Save game. The game also saves by itself every two minutes, and when you quit.') : null);
  return { node, count: all.length };
}
