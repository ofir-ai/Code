import { missionNumber } from '../shared/campaign';
import type { MissionDef } from '../shared/mission';
import type { ProgressStore } from '../shared/save';
import { h, svg } from './dom';
import { medalPips, partArt } from './parts';

/** Sprue drawing space; the part cells sit between the runners. */
const W = 1000;
const H = 824;
const TOP = 12;

/** How the parts are spread over the frame, which is always the same size. */
interface Grid {
  cols: number;
  rows: number;
  dx: number;
  dy: number;
  /** Height of the side gates, level with the middle of the part. */
  side: number;
}
function gridFor(count: number): Grid {
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const dy = (H - 24) / rows;
  return { cols, rows, dx: (W - 24) / cols, dy, side: dy * (rows < 5 ? 0.46 : 0.4) };
}

type State = 'locked' | 'available' | 'completed';

/**
 * The kit frame. Locked parts are still moulded on it, the next one is marked
 * for clipping, and finished parts are painted with their gates cut.
 */
export function buildSprue(missions: readonly MissionDef[], progress: ProgressStore, on: { open(id: number): void; describe(id: number): void }): HTMLElement {
  const states = missions.map((m): State => (progress.data.missions[m.id]?.completed ? 'completed' : progress.isUnlocked(m.id) ? 'available' : 'locked'));
  const next = states.lastIndexOf('available');
  const grid = gridFor(missions.length);

  const cells = missions.map((m, i) => {
    const state = states[i];
    const col = i % grid.cols;
    const row = Math.floor(i / grid.cols);
    const no = missionNumber(m.id);
    const status = state === 'completed' ? 'won' : state === 'available' ? 'ready to play' : `locked, win mission ${no - 1} first`;
    const cell = h(
      'button',
      {
        type: 'button',
        class: `part part-${state}${i === next ? ' part-next' : ''}`,
        'data-mission': m.id,
        'data-state': state,
        'aria-disabled': state === 'locked' ? 'true' : undefined,
        'aria-label': `Mission ${no}, ${m.title}: ${status}`,
        onclick: () => {
          if (progress.isUnlocked(m.id)) on.open(m.id);
          else on.describe(m.id);
        },
        onfocus: () => on.describe(m.id),
        onmouseenter: () => on.describe(m.id),
      },
      partArt(m.id, state === 'completed'),
      h('span.part-tab', null, no),
      h('span.part-title', null, m.title),
      state === 'completed' ? medalPips(progress.data.missions[m.id].medals) : null,
    );
    cell.style.left = `${((12 + col * grid.dx) / W) * 100}%`;
    cell.style.top = `${((TOP + row * grid.dy) / H) * 100}%`;
    cell.style.width = `${(grid.dx / W) * 100}%`;
    cell.style.height = `${(grid.dy / H) * 100}%`;
    return cell;
  });
  return h('div', { class: `sprue${grid.rows < 5 ? ' roomy' : ''}`, role: 'group', 'aria-label': 'Missions' }, svg(`0 0 ${W} ${H}`, frameMarkup(states, grid), 'sprue-frame'), cells);
}

/** Frame, runners and the small gates that hold each part. */
function frameMarkup(states: readonly State[], { cols, rows, dx, dy, side }: Grid): string {
  const runners: string[] = [];
  const gates: string[] = [];
  const cuts: string[] = [];
  for (let r = 1; r < rows; r++) runners.push(`M12 ${TOP + r * dy}H${W - 12}`);
  for (let c = 1; c < cols; c++) runners.push(`M${12 + c * dx} 12V${H - 12}`);
  states.forEach((state, i) => {
    const x0 = 12 + (i % cols) * dx;
    const y0 = TOP + Math.floor(i / cols) * dy;
    const cx = x0 + dx / 2;
    const reach = state === 'completed' ? 12 : 34; // stubs remain after clipping
    gates.push(`M${cx} ${y0}V${y0 + reach}M${x0} ${y0 + side}H${x0 + reach + 6}M${x0 + dx} ${y0 + side}H${x0 + dx - reach - 6}`);
    if (state === 'available') cuts.push(`M${cx - 9} ${y0 + 15}h18M${x0 + 18} ${y0 + side - 10}v20M${x0 + dx - 18} ${y0 + side - 10}v20`);
  });
  const outline = `M34 12H${W - 34}Q${W - 12} 12 ${W - 12} 34V${H - 34}Q${W - 12} ${H - 12} ${W - 34} ${H - 12}H34Q12 ${H - 12} 12 ${H - 34}V34Q12 12 34 12Z`;
  const tube = (d: string, width: number) =>
    `<path d="${d}" stroke-width="${width}" class="tube-dark"/><path d="${d}" stroke-width="${width - 4}" class="tube"/><path d="${d}" stroke-width="${Math.max(1.5, width / 5)}" class="tube-shine" transform="translate(-1.5 -1.5)"/>`;
  return tube(gates.join(''), 9) + tube(runners.join(''), 14) + tube(outline, 20) + `<path d="${cuts.join('')}" class="cut"/>`;
}
