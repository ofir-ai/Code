import type { MissionDef } from '../shared/mission';
import type { ProgressStore } from '../shared/save';
import { h, svg } from './dom';
import { medalPips, partArt } from './parts';

const COLS = 5;
const ROWS = 5;
/** Sprue drawing space; the part cells sit between the runners. */
const W = 1000;
const H = 824;
const TOP = 12;
const PITCH_X = (W - 24) / COLS;
const PITCH_Y = (H - 24) / ROWS;
/** Height of the side gates, level with the middle of the part. */
const SIDE = 64;

type State = 'locked' | 'available' | 'completed';

/**
 * The kit frame. Locked parts are still moulded on it, the next one is marked
 * for clipping, and finished parts are painted with their gates cut.
 */
export function buildSprue(missions: readonly MissionDef[], progress: ProgressStore, on: { open(id: number): void; describe(id: number): void }): HTMLElement {
  const states = missions.map((m): State => (progress.data.missions[m.id]?.completed ? 'completed' : progress.isUnlocked(m.id) ? 'available' : 'locked'));
  const next = states.lastIndexOf('available');

  const cells = missions.map((m, i) => {
    const state = states[i];
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const status = state === 'completed' ? 'won' : state === 'available' ? 'ready to play' : `locked, win mission ${m.id - 1} first`;
    const cell = h(
      'button',
      {
        type: 'button',
        class: `part part-${state}${i === next ? ' part-next' : ''}`,
        'data-mission': m.id,
        'data-state': state,
        'aria-disabled': state === 'locked' ? 'true' : undefined,
        'aria-label': `Mission ${m.id}, ${m.title}: ${status}`,
        onclick: () => {
          if (progress.isUnlocked(m.id)) on.open(m.id);
          else on.describe(m.id);
        },
        onfocus: () => on.describe(m.id),
        onmouseenter: () => on.describe(m.id),
      },
      partArt(m.id, state === 'completed'),
      h('span.part-tab', null, m.id),
      h('span.part-title', null, m.title),
      state === 'completed' ? medalPips(progress.data.missions[m.id].medals) : null,
    );
    cell.style.left = `${((12 + col * PITCH_X) / W) * 100}%`;
    cell.style.top = `${((TOP + row * PITCH_Y) / H) * 100}%`;
    cell.style.width = `${(PITCH_X / W) * 100}%`;
    cell.style.height = `${(PITCH_Y / H) * 100}%`;
    return cell;
  });
  return h('div.sprue', { role: 'group', 'aria-label': 'Missions' }, svg(`0 0 ${W} ${H}`, frameMarkup(states), 'sprue-frame'), cells);
}

/** Frame, runners and the small gates that hold each part. */
function frameMarkup(states: readonly State[]): string {
  const runners: string[] = [];
  const gates: string[] = [];
  const cuts: string[] = [];
  for (let r = 1; r < ROWS; r++) runners.push(`M12 ${TOP + r * PITCH_Y}H${W - 12}`);
  for (let c = 1; c < COLS; c++) runners.push(`M${12 + c * PITCH_X} 12V${H - 12}`);
  states.forEach((state, i) => {
    const x0 = 12 + (i % COLS) * PITCH_X;
    const y0 = TOP + Math.floor(i / COLS) * PITCH_Y;
    const cx = x0 + PITCH_X / 2;
    const reach = state === 'completed' ? 12 : 34; // stubs remain after clipping
    gates.push(`M${cx} ${y0}V${y0 + reach}M${x0} ${y0 + SIDE}H${x0 + reach + 6}M${x0 + PITCH_X} ${y0 + SIDE}H${x0 + PITCH_X - reach - 6}`);
    if (state === 'available') cuts.push(`M${cx - 9} ${y0 + 15}h18M${x0 + 18} ${y0 + SIDE - 10}v20M${x0 + PITCH_X - 18} ${y0 + SIDE - 10}v20`);
  });
  const outline = `M34 12H${W - 34}Q${W - 12} 12 ${W - 12} 34V${H - 34}Q${W - 12} ${H - 12} ${W - 34} ${H - 12}H34Q12 ${H - 12} 12 ${H - 34}V34Q12 12 34 12Z`;
  const tube = (d: string, width: number) =>
    `<path d="${d}" stroke-width="${width}" class="tube-dark"/><path d="${d}" stroke-width="${width - 4}" class="tube"/><path d="${d}" stroke-width="${Math.max(1.5, width / 5)}" class="tube-shine" transform="translate(-1.5 -1.5)"/>`;
  return tube(gates.join(''), 9) + tube(runners.join(''), 14) + tube(outline, 20) + `<path d="${cuts.join('')}" class="cut"/>`;
}
